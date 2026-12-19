-- Mountain Hut database schema.

-- app_user: registered users (hiker, employee, warden) and temporary hikers (is_temporary = true)
CREATE TABLE IF NOT EXISTS app_user (
    id SERIAL PRIMARY KEY,
    email VARCHAR(255) CONSTRAINT app_user_email_key UNIQUE,
    password_hash VARCHAR(64),
    salt VARCHAR(32),
    first_name VARCHAR(100) NOT NULL,
    last_name VARCHAR(100) NOT NULL,
    phone VARCHAR(10),
    emergency_contact_name VARCHAR(100),
    emergency_contact_phone VARCHAR(10),
    notes VARCHAR(1000),
    must_change_password BOOLEAN NOT NULL DEFAULT false,
    is_temporary BOOLEAN NOT NULL DEFAULT false,
    role VARCHAR(20) NOT NULL DEFAULT 'hiker' CHECK (role IN ('hiker', 'employee', 'warden')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    -- Regular users require credentials; temporary hikers must be hikers with no credentials or password change flag.
    CHECK (
        (is_temporary = false AND email IS NOT NULL AND password_hash IS NOT NULL AND salt IS NOT NULL)
        OR
        (is_temporary = true AND role = 'hiker' AND email IS NULL AND password_hash IS NULL
         AND salt IS NULL AND must_change_password = false)
    ),
    -- Emergency contact name and phone must be either both set or both NULL.
    CHECK ((emergency_contact_name IS NULL) = (emergency_contact_phone IS NULL))
);

-- slot: meal service time slots.
CREATE TABLE IF NOT EXISTS slot (
    id SERIAL PRIMARY KEY,
    start_at TIMESTAMPTZ NOT NULL,
    end_at TIMESTAMPTZ NOT NULL CHECK (end_at > start_at),
    created_by INTEGER REFERENCES app_user(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    menu VARCHAR(5000)
);

-- slot_table: table layout per slot (each slot owns its own rows)
CREATE TABLE IF NOT EXISTS slot_table (
    id SERIAL PRIMARY KEY,
    slot_id INTEGER NOT NULL REFERENCES slot(id) ON DELETE CASCADE,
    table_number INTEGER NOT NULL,
    seats INTEGER NOT NULL CHECK (seats > 0),
    CONSTRAINT slot_table_slot_id_table_number_key UNIQUE (slot_id, table_number),
    -- Target of the composite foreign key from reservation_seat.
    CONSTRAINT slot_table_slot_unique UNIQUE (id, slot_id)
);

-- reservation: hiker bookings for a slot.
CREATE TABLE IF NOT EXISTS reservation (
    id SERIAL PRIMARY KEY,
    hiker_id INTEGER NOT NULL REFERENCES app_user(id),
    slot_id INTEGER NOT NULL REFERENCES slot(id),
    party_size INTEGER NOT NULL CHECK (party_size > 0),
    status VARCHAR(20) NOT NULL DEFAULT 'confirmed' CHECK (status IN ('confirmed', 'cancelled')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    confirmation_sent_at TIMESTAMPTZ,
    updated_at TIMESTAMPTZ,
    created_by INTEGER REFERENCES app_user(id),
    cancelled_at TIMESTAMPTZ,
    cancelled_by INTEGER REFERENCES app_user(id),
    -- Cancelled bookings always have both cancelled_at and cancelled_by; confirmed bookings have neither.
    CHECK ((status = 'cancelled') = (cancelled_at IS NOT NULL)),
    CHECK ((status = 'cancelled') = (cancelled_by IS NOT NULL)),
    -- Target of the composite foreign key from reservation_seat.
    CONSTRAINT reservation_slot_unique UNIQUE (id, slot_id)
);

-- reservation_seat: seat allocations per table for a reservation.
CREATE TABLE IF NOT EXISTS reservation_seat (
    reservation_id INTEGER NOT NULL,
    slot_table_id INTEGER NOT NULL,
    slot_id INTEGER NOT NULL,
    seats INTEGER NOT NULL CHECK (seats > 0),
    PRIMARY KEY (reservation_id, slot_table_id),
    FOREIGN KEY (reservation_id) REFERENCES reservation(id) ON DELETE CASCADE,
    FOREIGN KEY (slot_table_id) REFERENCES slot_table(id),
    FOREIGN KEY (reservation_id, slot_id) REFERENCES reservation(id, slot_id),
    FOREIGN KEY (slot_table_id, slot_id) REFERENCES slot_table(id, slot_id)
);

-- reservation_requirement: dietary restrictions and allergies for a subset of the party.
CREATE TABLE IF NOT EXISTS reservation_requirement (
    id SERIAL PRIMARY KEY,
    reservation_id INTEGER NOT NULL REFERENCES reservation(id) ON DELETE CASCADE,
    people_count INTEGER NOT NULL CHECK (people_count > 0),
    has_allergies BOOLEAN NOT NULL DEFAULT false,
    description VARCHAR(500) NOT NULL CHECK (length(trim(description)) > 0)
);

-- password_reset_token: single-use email recovery tokens.
CREATE TABLE IF NOT EXISTS password_reset_token (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
    token_hash VARCHAR(64) NOT NULL CONSTRAINT password_reset_token_token_hash_key UNIQUE,
    expires_at TIMESTAMPTZ NOT NULL,
    used_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- hike: hikes registered by hikers before departure.
CREATE TABLE IF NOT EXISTS hike (
    id SERIAL PRIMARY KEY,
    hiker_id INTEGER NOT NULL REFERENCES app_user(id),
    destination VARCHAR(200) NOT NULL CHECK (length(trim(destination)) > 0),
    route VARCHAR(1000) NOT NULL CHECK (length(trim(route)) > 0),
    passage_points TEXT[] NOT NULL DEFAULT '{}',
    departure_at TIMESTAMPTZ NOT NULL,
    expected_return_at TIMESTAMPTZ NOT NULL CHECK (expected_return_at > departure_at),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    completed_at TIMESTAMPTZ,
    party_size INTEGER CHECK (party_size > 0)
);

-- hike_party_member: other known members of a hike's party (the registering hiker excluded).
CREATE TABLE IF NOT EXISTS hike_party_member (
    id SERIAL PRIMARY KEY,
    hike_id INTEGER NOT NULL REFERENCES hike(id) ON DELETE CASCADE,
    first_name VARCHAR(100) NOT NULL CHECK (length(trim(first_name)) > 0),
    last_name VARCHAR(100) NOT NULL CHECK (length(trim(last_name)) > 0),
    phone VARCHAR(10)
);

-- hike_alert: missing-hiker alerts (2 to 6 hours late) and the returned alert after a missing hike is completed.
CREATE TABLE IF NOT EXISTS hike_alert (
    id SERIAL PRIMARY KEY,
    hike_id INTEGER NOT NULL REFERENCES hike(id) ON DELETE CASCADE,
    kind VARCHAR(10) NOT NULL CHECK (kind IN ('missing', 'returned')),
    hours_late INTEGER,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    email_sent_at TIMESTAMPTZ,
    CHECK ((kind = 'missing' AND hours_late BETWEEN 2 AND 6) OR (kind = 'returned' AND hours_late IS NULL))
);

-- At most one missing alert per hike and hours_late, and at most one returned alert per hike.
CREATE UNIQUE INDEX IF NOT EXISTS hike_alert_missing_unique ON hike_alert (hike_id, hours_late) WHERE kind = 'missing';
CREATE UNIQUE INDEX IF NOT EXISTS hike_alert_returned_unique ON hike_alert (hike_id) WHERE kind = 'returned';

-- predefined_hike: preset hike templates hikers can copy into a new hike.
CREATE TABLE IF NOT EXISTS predefined_hike (
    id SERIAL PRIMARY KEY,
    destination VARCHAR(200) NOT NULL CHECK (length(trim(destination)) > 0),
    route VARCHAR(1000) NOT NULL CHECK (length(trim(route)) > 0),
    passage_points TEXT[] NOT NULL DEFAULT '{}'
);

-- View slot_table_free: computes remaining free seats per table, counting only confirmed reservations.
CREATE OR REPLACE VIEW slot_table_free AS
SELECT 
    st.slot_id,
    st.id AS slot_table_id,
    st.table_number,
    st.seats,
    (st.seats - COALESCE(SUM(rs.seats), 0)) AS free_seats
FROM 
    slot_table st
LEFT JOIN 
    reservation r ON r.slot_id = st.slot_id AND r.status = 'confirmed'
LEFT JOIN 
    reservation_seat rs ON st.id = rs.slot_table_id AND rs.reservation_id = r.id
GROUP BY 
    st.slot_id, st.id, st.table_number, st.seats;
