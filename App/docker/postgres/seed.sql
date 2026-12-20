SET TIME ZONE 'Europe/Rome';

-- Empty every table and restart the IDs from 1.
TRUNCATE hike_alert, hike_party_member, predefined_hike, hike, password_reset_token, reservation_requirement, reservation_seat, reservation, slot_table, slot, app_user
RESTART IDENTITY CASCADE;

-- Users: one warden, three employees, ten hikers who can sign in and three temporary hikers
-- (no email, cannot sign in). Passwords: Warden123!, Employee123!, Hiker123!; users 8, 9 and 14
-- still have the temporary password Fake123!.
INSERT INTO app_user (
    id, email, password_hash, salt, first_name, last_name, phone,
    emergency_contact_name, emergency_contact_phone, notes,
    must_change_password, is_temporary, role, created_at
) VALUES
 (1, 'mountainhut.09+warden@gmail.com', 'd5982775c2f7693fa35ba0ec8d61de39a816c29042ac62cbce4bf27d71692f49', '9595c847c5e23439c154cbd9bc4b7287', 'Marco',  'Rossi',   '3331112222', NULL,         NULL,         NULL,                                       false, false, 'warden', date_trunc('week', current_date) - interval '28 days'),
 (2, 'giulia@rifugio.it',              '0cf3200742a7bda3b7690b5491cedfb8c3ee937a7c1193d3db6efb9aec9bbfd2', 'c27ee90ec7203621f15140fb0fccac32', 'Giulia', 'Bianchi', '3332223333', NULL,         NULL,         NULL,                                       false, false, 'employee', date_trunc('week', current_date) - interval '28 days'),
 (3, 'luca@rifugio.it',                'bc671a234586fb37928cd2998f607fa3b8117f39f73113e20219d7141eaaf110', 'adf7accd7b576ca244fbc42a4b8cdf9e', 'Luca',   'Verdi',   '3333334444', NULL,         NULL,         NULL,                                       false, false, 'employee', date_trunc('week', current_date) - interval '28 days'),
 (4, 'mountainhut.09+anna@gmail.com',  'e38689fd629ff3872191353eff327bf625ded9ac5abbf0a83b89bf82f6738bf6', '495154581e7d6e23f63869c44be19d22', 'Anna',   'Neri',    '3471234567', 'Paola Neri', '3334445566', 'Peanut allergy; vegetarian meals preferred.', false, false, 'hiker', date_trunc('week', current_date) - interval '28 days'),
 (5, 'mountainhut.09+paolo@gmail.com', '2415de689ba8e819c9d8e8c6ab098d458646371529c7ae49b5266b7e71fd6f93', 'c9ae1724595112532ae26451c04eefa9', 'Paolo',  'Gallo',   '3487654321', NULL,         NULL,         NULL,                                       false, false, 'hiker', date_trunc('week', current_date) - interval '28 days'),
 (6, 'mountainhut.09+sara@gmail.com',  'd2c601e99c7303e047fe81308fb6a8824c782c2057bc9455fc866dae7558ef81', 'eca2427991e2fc01564b0013cba2dfdb', 'Sara',   'Conti',   '3201112233', 'Mario Conti','3391112222', NULL,                                       false, false, 'hiker', date_trunc('week', current_date) - interval '28 days'),
 (7, 'mountainhut.09+tom@gmail.com',   '6638926aa42c8143eec0fb8f0082fd7505859084d4fd3bd45e8cd1b76fccc30b', '023f1c6b1903672e9dc2f8070d7b4906', 'Tom',    'Smith',   NULL,         NULL,         NULL,         NULL,                                       false, false, 'hiker', date_trunc('week', current_date) - interval '28 days'),
 (8, 'alessandro@rifugio.it',          'c614d6e8fc22ae1a95490c8c19fabf17ffdc87f0c1b597ec1aa8376e1eba8757', '8f6866ce2cb7fd1ae95ddd8d56588277', 'Alessandro',  'Serra',   '3335556677', NULL,         NULL,         NULL,                                  true,  false, 'employee', date_trunc('week', current_date) - interval '28 days'),
 (9, 'mountainhut.09+elena@gmail.com', '37ec0baa8b633720797f2d81a1b535eeee814da728160c6120fd122f22d6a501', 'e12f8d438550654dfb00854c8fdc9ddc', 'Elena',  'Fontana', '3491234567', 'Elena Fontana', '3395556677', 'Vegetarian meals preferred.',           true,  false, 'hiker', date_trunc('week', current_date) - interval '28 days'),
 (10, NULL, NULL, NULL, 'Giovanni', 'Riva', '3401234567', NULL, NULL, NULL, false, true, 'hiker', date_trunc('week', current_date) - interval '28 days'),
 (11, 'mountainhut.09+nicolo@gmail.com', '1c2959bef164df37b8d6749846f66574e2d76504ae9cc26991608528b8330197', 'd1b68236e05f0907802f7730a4cdec7c', 'Nicolò', 'D''Amico', '017594321', NULL, NULL, 'Type 1 diabetic: carries insulin and needs meals at regular times. Coeliac: strictly gluten-free food.', false, false, 'hiker', date_trunc('week', current_date) - interval '28 days'),
 (12, 'mountainhut.09+chiara@gmail.com', '3e2c911c9f6049f8918aadcf6d64a2ed419f0d76b4e5edda491f96c3eba92ebe', '6cf51f512b6067259c9f274a947ad8df', 'Chiara', 'Ferrari', NULL, 'Luca Ferrari', '3389876543', NULL, false, false, 'hiker', date_trunc('week', current_date) - interval '28 days'),
 (13, 'mountainhut.09+matteo@gmail.com', '5467fdba570626b6cc823c24259f3fd2b8798cded7b48250054ed423b69f7c3d', 'b5e925e161adddc442e941ea0daa22b6', 'Matteo', 'Ricci', NULL, NULL, NULL, 'Lactose intolerant.', false, false, 'hiker', date_trunc('week', current_date) - interval '28 days'),
 (14, 'mountainhut.09+laura@gmail.com', 'f9e56a7a8a7e2d825797e67e956e941612fc6924dfe7dbee13bab98861e5cf13', '9bbb79e0a79f43cb50139a222140c6b5', 'Laura', 'Bassi', NULL, NULL, NULL, NULL, true, false, 'hiker', now() - interval '3 hours'),
 (15, 'mountainhut.09+mariachiara@gmail.com', 'ec34760951fafb3ed48733348e2e9f0859f2ff6ad9dfa566d1e48a7a5d834fd5', '728d585240e38049d29b2a6f1221b7c2', 'Maria Chiara', 'De Luca', '0123456789', 'Giuseppe De Luca', '3471112233', 'Travelling with a small dog.', false, false, 'hiker', date_trunc('week', current_date) - interval '28 days'),
 (16, NULL, NULL, NULL, 'Rosa', 'Bruno', NULL, NULL, NULL, NULL, false, true, 'hiker', date_trunc('week', current_date) - interval '28 days'),
 (17, NULL, NULL, NULL, 'Paolo', 'Gallo', '3289998877', NULL, NULL, NULL, false, true, 'hiker', date_trunc('week', current_date) - interval '28 days');

-- Meal slots for last week, this week and next week (Monday to Sunday, 2 or 3 per day), each
-- with its own copy of the tables of a layout. The WITH parts prepare the data step by step;
-- one statement inserts both the slots and their tables.

-- menu: each menu text once, named by a key; slots with the same key get the same text.
WITH menu (key, markdown) AS (VALUES
 ('breakfast',      E'**Breakfast**\n- Bread, butter and jam\n- Yogurt with muesli\n- Coffee, tea or hot chocolate'),
 ('lunch_polenta',  E'**Lunch**\n- Polenta with mushrooms\n- Mountain cheese platter\n- Apple strudel'),
 ('lunch_sunny',    E'**Sunny Lunch**\n- Barley soup\n- Polenta with stew\n  - *vegetarian option available*\n- Blueberry tart'),
 ('dinner_venison', E'**Dinner**\n- Vegetable broth\n- Venison stew\n  - *with polenta*\n- Chocolate cake'),
 ('dinner_fondue',  E'**Fondue night**\n- Cheese fondue with potatoes\n- Mixed salad\n- Panna cotta with berries\n\n*Gluten-free bread on request.*')
),
-- table_layout: the possible table layouts, as (layout, table number, seats).
table_layout (layout, table_number, seats) AS (VALUES
 ('breakfast', 1, 4), ('breakfast', 2, 4), ('breakfast', 3, 2),
 ('standard',  1, 4), ('standard',  2, 4), ('standard',  3, 6), ('standard', 4, 6), ('standard', 5, 2), ('standard', 6, 2),
 ('rainy',     1, 4), ('rainy',     2, 4), ('rainy',     3, 2), ('rainy',    4, 4),
 ('large',     1, 8), ('large',     2, 6), ('large',     3, 4), ('large',    4, 2)
),
-- slot_list: one row per slot. week: -1 last, 0 this, 1 next; dow: 1 Monday ... 7 Sunday;
-- seq: position of the slot in its day; menu_key NULL means no menu.
slot_list (id, week, dow, seq, start_time, end_time, created_by, layout, menu_key) AS (VALUES
 ( 1, -1, 1, 1, time '07:30', time '09:00', 2, 'breakfast', 'breakfast'),
 ( 2, -1, 1, 2, time '12:00', time '13:30', 2, 'standard',  'lunch_polenta'),
 ( 3, -1, 1, 3, time '19:00', time '20:30', 1, 'standard',  'dinner_venison'),
 ( 4, -1, 2, 1, time '12:30', time '14:00', 3, 'rainy',     'lunch_polenta'),
 ( 5, -1, 2, 2, time '19:30', time '21:00', 3, 'large',     NULL),
 ( 6, -1, 3, 1, time '07:30', time '09:00', 2, 'breakfast', 'breakfast'),
 ( 7, -1, 3, 2, time '12:00', time '13:30', 2, 'standard',  'lunch_sunny'),
 ( 8, -1, 3, 3, time '19:00', time '20:30', 1, 'large',     'dinner_fondue'),
 ( 9, -1, 4, 1, time '12:30', time '14:00', 1, 'standard',  NULL),
 (10, -1, 4, 2, time '19:30', time '21:00', 1, 'standard',  'dinner_venison'),
 (11, -1, 5, 1, time '07:30', time '09:00', 3, 'breakfast', NULL),
 (12, -1, 5, 2, time '12:00', time '13:30', 3, 'rainy',     'lunch_sunny'),
 (13, -1, 5, 3, time '19:00', time '20:30', 2, 'standard',  'dinner_venison'),
 (14, -1, 6, 1, time '07:30', time '09:00', 2, 'breakfast', 'breakfast'),
 (15, -1, 6, 2, time '12:00', time '13:30', 2, 'standard',  'lunch_polenta'),
 (16, -1, 6, 3, time '19:00', time '20:30', 1, 'large',     'dinner_fondue'),
 (17, -1, 7, 1, time '12:30', time '14:00', 1, 'standard',  'lunch_sunny'),
 (18, -1, 7, 2, time '19:30', time '21:00', 1, 'standard',  NULL),
 (19,  0, 1, 1, time '07:30', time '09:00', 1, 'breakfast', 'breakfast'),
 (20,  0, 1, 2, time '12:00', time '13:30', 1, 'standard',  'lunch_sunny'),
 (21,  0, 1, 3, time '19:00', time '20:30', 3, 'standard',  'dinner_fondue'),
 (22,  0, 2, 1, time '12:30', time '14:00', 2, 'standard',  'lunch_polenta'),
 (23,  0, 2, 2, time '19:30', time '21:00', 2, 'large',     'dinner_venison'),
 (24,  0, 3, 1, time '07:30', time '09:00', 3, 'breakfast', NULL),
 (25,  0, 3, 2, time '12:00', time '13:30', 3, 'rainy',     'lunch_sunny'),
 (26,  0, 3, 3, time '19:00', time '20:30', 3, 'standard',  'dinner_venison'),
 (27,  0, 4, 1, time '12:30', time '14:00', 2, 'standard',  'lunch_polenta'),
 (28,  0, 4, 2, time '19:30', time '21:00', 2, 'standard',  NULL),
 (29,  0, 5, 1, time '07:30', time '09:00', 1, 'breakfast', 'breakfast'),
 (30,  0, 5, 2, time '12:00', time '13:30', 1, 'standard',  'lunch_sunny'),
 (31,  0, 5, 3, time '19:00', time '20:30', 1, 'large',     'dinner_venison'),
 (32,  0, 6, 1, time '07:30', time '09:00', 2, 'breakfast', NULL),
 (33,  0, 6, 2, time '12:00', time '13:30', 2, 'standard',  NULL),
 (34,  0, 6, 3, time '19:00', time '20:30', 2, 'standard',  'dinner_fondue'),
 (35,  0, 7, 1, time '12:30', time '14:00', 3, 'rainy',     NULL),
 (36,  0, 7, 2, time '19:30', time '21:00', 3, 'standard',  'dinner_venison'),
 (37,  1, 1, 1, time '07:30', time '09:00', 1, 'breakfast', NULL),
 (38,  1, 1, 2, time '12:00', time '13:30', 1, 'standard',  'lunch_polenta'),
 (39,  1, 1, 3, time '19:00', time '20:30', 1, 'standard',  NULL),
 (40,  1, 2, 1, time '12:30', time '14:00', 3, 'standard',  NULL),
 (41,  1, 2, 2, time '19:30', time '21:00', 3, 'large',     NULL),
 (42,  1, 3, 1, time '07:30', time '09:00', 2, 'breakfast', 'breakfast'),
 (43,  1, 3, 2, time '12:00', time '13:30', 2, 'standard',  NULL),
 (44,  1, 3, 3, time '19:00', time '20:30', 2, 'standard',  'dinner_venison'),
 (45,  1, 4, 1, time '12:30', time '14:00', 2, 'rainy',     NULL),
 (46,  1, 4, 2, time '19:30', time '21:00', 2, 'standard',  NULL),
 (47,  1, 5, 1, time '07:30', time '09:00', 3, 'breakfast', NULL),
 (48,  1, 5, 2, time '12:00', time '13:30', 3, 'standard',  NULL),
 (49,  1, 5, 3, time '19:00', time '20:30', 1, 'large',     'dinner_fondue'),
 (50,  1, 6, 1, time '07:30', time '09:00', 1, 'breakfast', NULL),
 (51,  1, 6, 2, time '12:00', time '13:30', 1, 'standard',  NULL),
 (52,  1, 6, 3, time '19:00', time '20:30', 1, 'standard',  NULL),
 (53,  1, 7, 1, time '12:30', time '14:00', 2, 'standard',  NULL),
 (54,  1, 7, 2, time '19:30', time '21:00', 2, 'standard',  NULL)
),
-- placed: turns week, dow and time into real timestamps, counting from the Monday of this week.
placed AS (
    SELECT sl.id, sl.created_by, sl.layout, sl.menu_key,
           d.day + sl.start_time AS start_at,
           d.day + sl.end_time   AS end_at
    FROM slot_list sl
    CROSS JOIN LATERAL (SELECT date_trunc('week', current_date)::date + 7 * sl.week + sl.dow - 1 AS day) AS d
),
-- new_slot: inserts the slots with their menu text.
new_slot AS (
    INSERT INTO slot (id, start_at, end_at, created_by, created_at, menu)
    SELECT p.id, p.start_at, p.end_at, p.created_by, date_trunc('week', current_date) - interval '21 days', m.markdown
    FROM placed p
    LEFT JOIN menu m ON m.key = p.menu_key
)
-- Finally, give every slot a copy of the tables of its layout.
INSERT INTO slot_table (slot_id, table_number, seats)
SELECT p.id, tl.table_number, tl.seats
FROM placed p
JOIN table_layout tl ON tl.layout = p.layout
ORDER BY p.id, tl.table_number;

-- Reservations on every day of the three weeks: confirmed and cancelled, changed, entered by
-- staff, for temporary hikers, with and without confirmation email. Slot 51 is full and slot 31
-- (Friday dinner of this week) is almost full, 18 of 20 seats.
-- Times are given as intervals before the slot start (created_before, updated_before,
-- cancelled_before; negative means after the start) and are never later than now.
INSERT INTO reservation (
    id, hiker_id, slot_id, party_size, status, created_at, confirmation_sent_at,
    updated_at, created_by, cancelled_at, cancelled_by
)
SELECT v.id, v.hiker_id, v.slot_id, v.party_size, v.status,
       c.created_at,
       CASE WHEN v.email_sent THEN c.created_at + interval '1 minute' END,
       CASE WHEN v.updated_before IS NOT NULL THEN LEAST(now() - interval '2 hours', s.start_at - v.updated_before) END,
       v.created_by,
       CASE WHEN v.status = 'cancelled' THEN LEAST(now() - interval '1 hour', s.start_at - v.cancelled_before) END,
       CASE WHEN v.status = 'cancelled' THEN v.hiker_id END
FROM (VALUES
 ( 1,  4,  1,  2, 'confirmed', interval '3 days',  true,  NULL,              NULL, NULL),
 ( 2,  5,  2,  6, 'confirmed', interval '5 days',  true,  NULL,              NULL, NULL),
 ( 3,  6,  2,  3, 'cancelled', interval '4 days',  true,  NULL,              NULL, interval '2 days'),
 ( 4,  7,  2,  4, 'confirmed', interval '1 day',   true,  NULL,              NULL, NULL),
 ( 5, 10,  3,  2, 'confirmed', interval '1 day',   false, NULL,              2,    NULL),
 ( 6,  4,  4,  5, 'confirmed', interval '6 days',  true,  interval '3 days', NULL, NULL),
 ( 7, 11,  5,  1, 'confirmed', interval '2 days',  true,  NULL,              NULL, NULL),
 ( 8, 16,  6,  3, 'confirmed', interval '1 day',   false, NULL,              1,    NULL),
 ( 9,  9,  7,  4, 'confirmed', interval '8 days',  true,  NULL,              1,    NULL),
 (10, 13,  8,  2, 'confirmed', interval '10 days', true,  NULL,              3,    NULL),
 (11,  5,  8,  3, 'cancelled', interval '2 days',  true,  NULL,              NULL, interval '-20 minutes'),
 (12,  6,  9,  4, 'confirmed', interval '3 days',  true,  NULL,              NULL, NULL),
 (13, 15, 10, 12, 'confirmed', interval '7 days',  true,  NULL,              NULL, NULL),
 (14,  4, 11,  2, 'confirmed', interval '2 days',  true,  NULL,              NULL, NULL),
 (15,  6, 12,  4, 'confirmed', interval '3 days',  true,  NULL,              NULL, NULL),
 (16,  7, 12,  2, 'cancelled', interval '3 days',  true,  NULL,              NULL, interval '1 day'),
 (17,  4, 13,  3, 'confirmed', interval '2 days',  true,  NULL,              NULL, NULL),
 (18, 10, 14,  4, 'confirmed', interval '2 days',  false, NULL,              3,    NULL),
 (19,  5, 15,  2, 'cancelled', interval '4 days',  true,  NULL,              NULL, interval '3 days'),
 (20, 11, 15,  3, 'cancelled', interval '2 days',  true,  NULL,              NULL, interval '1 day'),
 (21, 17, 16,  2, 'confirmed', interval '1 day',   false, NULL,              2,    NULL),
 (22,  7, 17,  2, 'confirmed', interval '2 days',  true,  NULL,              NULL, NULL),
 (23,  6, 17,  2, 'confirmed', interval '1 day',   true,  NULL,              NULL, NULL),
 (24, 13, 18,  2, 'confirmed', interval '3 days',  true,  NULL,              NULL, NULL),
 (25,  5, 19,  4, 'confirmed', interval '2 days',  true,  NULL,              NULL, NULL),
 (26, 13, 19,  2, 'confirmed', interval '1 day',   true,  NULL,              NULL, NULL),
 (27,  6, 20,  3, 'confirmed', interval '1 day',   true,  NULL,              NULL, NULL),
 (28, 11, 20,  2, 'confirmed', interval '1 day',   false, NULL,              NULL, NULL),
 (29,  7, 21,  2, 'confirmed', interval '2 days',  true,  NULL,              NULL, NULL),
 (30,  4, 22,  6, 'confirmed', interval '3 days',  true,  NULL,              NULL, NULL),
 (31, 16, 22,  2, 'confirmed', interval '1 day',   false, NULL,              1,    NULL),
 (32,  5, 23,  4, 'confirmed', interval '2 days',  true,  NULL,              NULL, NULL),
 (33,  6, 23,  3, 'cancelled', interval '4 days',  true,  NULL,              NULL, interval '2 days'),
 (34,  7, 24,  1, 'confirmed', interval '1 day',   true,  NULL,              NULL, NULL),
 (35, 10, 24,  3, 'confirmed', interval '2 days',  false, NULL,              2,    NULL),
 (36, 15, 25,  6, 'confirmed', interval '4 days',  true,  interval '3 days', NULL, NULL),
 (37,  9, 26,  4, 'confirmed', interval '5 days',  true,  NULL,              2,    NULL),
 (38,  4, 27,  4, 'confirmed', interval '3 days',  true,  NULL,              NULL, NULL),
 (39, 13, 27,  2, 'confirmed', interval '2 days',  true,  NULL,              NULL, NULL),
 (40, 11, 28,  2, 'confirmed', interval '2 days',  true,  NULL,              NULL, NULL),
 (41, 17, 28,  3, 'confirmed', interval '1 day',   false, NULL,              1,    NULL),
 (42,  6, 29,  2, 'confirmed', interval '1 day',   true,  NULL,              NULL, NULL),
 (43,  5, 30,  6, 'confirmed', interval '4 days',  true,  NULL,              NULL, NULL),
 (44,  7, 30,  3, 'confirmed', interval '2 days',  true,  NULL,              NULL, NULL),
 (45,  4, 31,  8, 'confirmed', interval '5 days',  true,  NULL,              NULL, NULL),
 (46, 11, 32,  4, 'confirmed', interval '2 days',  true,  NULL,              NULL, NULL),
 (47, 13, 33,  3, 'confirmed', interval '2 days',  true,  NULL,              NULL, NULL),
 (48, 16, 33,  2, 'confirmed', interval '1 day',   false, NULL,              3,    NULL),
 (49, 15, 34,  5, 'confirmed', interval '3 days',  true,  NULL,              NULL, NULL),
 (50,  5, 35,  2, 'cancelled', interval '6 days',  true,  NULL,              NULL, interval '5 days'),
 (51,  5, 35,  4, 'confirmed', interval '4 days',  true,  NULL,              NULL, NULL),
 (52,  7, 35,  2, 'confirmed', interval '1 day',   true,  NULL,              NULL, NULL),
 (53,  4, 36,  4, 'confirmed', interval '1 day',   false, NULL,              NULL, NULL),
 (54, 10, 36,  2, 'confirmed', interval '1 day',   false, NULL,              3,    NULL),
 (55, 17, 38,  3, 'confirmed', interval '1 day',   false, NULL,              1,    NULL),
 (56,  6, 38,  5, 'confirmed', interval '4 days',  true,  NULL,              NULL, NULL),
 (57, 10, 40,  2, 'confirmed', interval '2 days',  false, NULL,              2,    NULL),
 (58, 14, 41,  4, 'confirmed', interval '1 hour',  true,  NULL,              1,    NULL),
 (59,  4, 43,  6, 'confirmed', interval '8 days',  true,  interval '4 days', NULL, NULL),
 (60,  9, 43,  4, 'confirmed', interval '3 days',  true,  NULL,              2,    NULL),
 (61, 13, 43,  2, 'confirmed', interval '2 days',  true,  NULL,              NULL, NULL),
 (62,  7, 44,  3, 'cancelled', interval '5 days',  true,  NULL,              NULL, interval '2 days'),
 (63, 16, 45,  2, 'confirmed', interval '1 day',   false, NULL,              3,    NULL),
 (64, 11, 45,  4, 'confirmed', interval '2 days',  true,  NULL,              NULL, NULL),
 (65,  7, 47,  1, 'confirmed', interval '1 day',   true,  NULL,              NULL, NULL),
 (66, 15, 48,  8, 'confirmed', interval '3 days',  true,  NULL,              NULL, NULL),
 (67,  6, 49,  3, 'cancelled', interval '5 days',  true,  NULL,              NULL, interval '2 days'),
 (68,  4, 51,  6, 'confirmed', interval '5 days',  true,  NULL,              NULL, NULL),
 (69,  5, 51,  6, 'confirmed', interval '4 days',  true,  NULL,              NULL, NULL),
 (70,  6, 51,  4, 'confirmed', interval '3 days',  true,  NULL,              NULL, NULL),
 (71,  7, 51,  4, 'confirmed', interval '3 days',  true,  NULL,              NULL, NULL),
 (72, 15, 51,  2, 'confirmed', interval '2 days',  true,  NULL,              NULL, NULL),
 (73, 11, 51,  2, 'confirmed', interval '1 day',   true,  NULL,              NULL, NULL),
 (74, 13, 51,  2, 'cancelled', interval '4 days',  true,  NULL,              NULL, interval '2 days'),
 (75, 17, 52,  3, 'confirmed', interval '1 day',   false, NULL,              1,    NULL),
 (76, 13, 53,  3, 'confirmed', interval '2 days',  true,  NULL,              NULL, NULL),
 (77,  4, 54,  4, 'confirmed', interval '1 day',   true,  NULL,              NULL, NULL),
 (78, 12, 31,  6, 'confirmed', interval '2 days',  true,  NULL,              NULL, NULL),
 (79,  5, 31,  4, 'confirmed', interval '1 day',   true,  NULL,              NULL, NULL)
) AS v(id, hiker_id, slot_id, party_size, status, created_before, email_sent, updated_before, created_by, cancelled_before)
JOIN slot s ON s.id = v.slot_id
CROSS JOIN LATERAL (SELECT LEAST(now() - interval '3 hours', s.start_at - v.created_before) AS created_at) AS c;

-- Seats of each reservation, by table number within the slot of the reservation; the join finds
-- the ID of that table.
INSERT INTO reservation_seat (reservation_id, slot_table_id, slot_id, seats)
SELECT v.reservation_id, st.id, st.slot_id, v.seats
FROM (VALUES
 ( 1, 1, 2),
 ( 2, 3, 6),
 ( 3, 1, 3),
 ( 4, 1, 4),
 ( 5, 5, 2),
 ( 6, 1, 4), ( 6, 3, 1),
 ( 7, 4, 1),
 ( 8, 1, 3),
 ( 9, 1, 4),
 (10, 4, 2),
 (11, 3, 3),
 (12, 1, 4),
 (13, 3, 6), (13, 4, 6),
 (14, 1, 2),
 (15, 1, 4),
 (16, 3, 2),
 (17, 1, 3),
 (18, 1, 4),
 (19, 1, 2),
 (20, 2, 3),
 (21, 4, 2),
 (22, 3, 2),
 (23, 3, 2),
 (24, 1, 2),
 (25, 1, 4),
 (26, 2, 2),
 (27, 1, 3),
 (28, 5, 2),
 (29, 5, 2),
 (30, 3, 6),
 (31, 5, 2),
 (32, 1, 4),
 (33, 3, 3),
 (34, 3, 1),
 (35, 1, 3),
 (36, 1, 4), (36, 2, 2),
 (37, 1, 4),
 (38, 1, 4),
 (39, 2, 2),
 (40, 5, 2),
 (41, 1, 3),
 (42, 3, 2),
 (43, 4, 6),
 (44, 1, 3),
 (45, 1, 8),
 (46, 1, 4),
 (47, 1, 3),
 (48, 5, 2),
 (49, 5, 2), (49, 1, 3),
 (50, 1, 2),
 (51, 1, 4),
 (52, 3, 2),
 (53, 1, 4),
 (54, 5, 2),
 (55, 1, 3),
 (56, 3, 5),
 (57, 1, 2),
 (58, 1, 4),
 (59, 6, 2), (59, 1, 3), (59, 2, 1),
 (60, 3, 4),
 (61, 2, 2),
 (62, 1, 3),
 (63, 1, 2),
 (64, 2, 4),
 (65, 3, 1),
 (66, 3, 6), (66, 5, 2),
 (67, 1, 3),
 (68, 3, 6),
 (69, 4, 6),
 (70, 1, 4),
 (71, 2, 4),
 (72, 5, 2),
 (73, 6, 2),
 (74, 5, 2),
 (75, 1, 3),
 (76, 1, 3),
 (77, 1, 4),
 (78, 2, 6),
 (79, 3, 4)
) AS v(reservation_id, table_number, seats)
JOIN reservation r ON r.id = v.reservation_id
JOIN slot_table st ON st.slot_id = r.slot_id AND st.table_number = v.table_number;

-- Dietary requirements of some reservations, with and without allergies.
INSERT INTO reservation_requirement (reservation_id, people_count, has_allergies, description) VALUES
 ( 2, 2, false, 'Vegetarian'),
 ( 2, 1, true,  'Nut allergy'),
 ( 3, 1, true,  'Peanut allergy'),
 ( 6, 5, false, 'Vegetarian'),
 ( 7, 1, true,  'Coeliac, strictly gluten-free'),
 ( 8, 1, true,  'Egg allergy'),
 ( 9, 1, true,  'Lactose allergy'),
 ( 9, 1, false, 'Vegan'),
 (10, 1, false, 'Lactose-free'),
 (13, 2, true,  'Shellfish allergy'),
 (13, 3, false, 'Vegetarian'),
 (13, 1, false, 'No pork'),
 (30, 1, true,  'Peanut allergy'),
 (37, 1, true,  'Lactose allergy'),
 (40, 1, true,  'Coeliac, strictly gluten-free'),
 (45, 2, false, 'Vegetarian'),
 (46, 1, true,  'Coeliac, strictly gluten-free'),
 (46, 1, false, 'Vegetarian'),
 (58, 1, false, 'Vegetarian'),
 (59, 1, true,  'Vegan, peanut allergy'),
 (59, 1, true,  'Shellfish allergy'),
 (59, 2, false, 'Vegetarian'),
 (60, 1, true,  'Lactose allergy'),
 (66, 3, false, 'Vegetarian'),
 (66, 3, false, 'Vegan'),
 (66, 2, true,  'Peanut allergy'),
 (73, 1, true,  'Coeliac, strictly gluten-free');

-- Password reset tokens: one valid, one used, one expired.
INSERT INTO password_reset_token (id, user_id, token_hash, expires_at, used_at, created_at) VALUES
 (1, 4, '012bd7a8cf7ad0c949f161750a2094783ec3d4a9ad42ba2a438f16680ba1d468', now() + interval '23 hours', NULL, now() - interval '1 hour'),
 (2, 5, '59a70199e9d06a60d04f065935e181a444525061d3078190377b00f60501b46f', now() + interval '22 hours', now() - interval '30 minutes', now() - interval '2 hours'),
 (3, 6, 'fe4ddfdf32cdcaed77553f67b2dd94c6cb8d34638f3ac948a1efc3a5a9c4bd4b', now() - interval '1 day', NULL, now() - interval '2 days');

-- Predefined hikes that hikers can start from.
INSERT INTO predefined_hike (id, destination, route, passage_points) VALUES
 (1, 'Monviso summit', 'Via the Chiaretto lake and the Quintino Sella hut', ARRAY['Chiaretto lake', 'Viso Mozzo']),
 (2, 'Colle delle Traversette', 'From Pian del Re along the Po valley trail to the Buco di Viso tunnel', ARRAY['Pian del Re', 'Pian Mait', 'Buco di Viso']),
 (3, 'Giro di Viso', 'Circular loop around Monviso through the Vallanta and Giacoletti huts', ARRAY['Passo di San Chiaffredo', 'Rifugio Vallanta', 'Rifugio Giacoletti']),
 (4, 'Viso Mozzo', 'Panoramic ascent from Pian del Re past the Chiaretto and Fiorenza lakes', ARRAY['Lago Fiorenza', 'Chiaretto lake', 'Colle di Viso']),
 (5, 'Pian del Re', 'Direct descent along the main valley trail', '{}');

-- Registered hikes: 5 for each hiker who can sign in, over the three weeks: completed, cancelled,
-- planned, in progress, overdue, and two with a missing hiker (hike 19 now, hike 36 last Monday).
-- date_trunc('week', current_date)::date is the Monday of this week; a hike completed before
-- its departure was cancelled.
INSERT INTO hike (id, hiker_id, destination, route, passage_points, departure_at, expected_return_at, created_at, completed_at, party_size) VALUES
 ( 1,  4, 'Monviso summit', 'Via the Chiaretto lake and the Quintino Sella hut', ARRAY['Chiaretto lake', 'Viso Mozzo'],
   date_trunc('week', current_date)::date - 7 + time '06:00', date_trunc('week', current_date)::date - 7 + time '16:00',
   date_trunc('week', current_date)::date - 9 + time '20:00', date_trunc('week', current_date)::date - 7 + time '15:10', NULL),
 ( 2,  4, 'Giro di Viso', 'Two-day loop around Monviso through the Vallanta and Giacoletti huts', ARRAY['Passo di San Chiaffredo', 'Rifugio Vallanta', 'Rifugio Giacoletti'],
   date_trunc('week', current_date)::date - 4 + time '07:00', date_trunc('week', current_date)::date - 3 + time '17:00',
   date_trunc('week', current_date)::date - 6 + time '18:00', date_trunc('week', current_date)::date - 3 + time '16:30', 3),
 ( 3,  4, 'Colle di Viso', 'From Pian del Re past the Fiorenza lake', ARRAY['Lago Fiorenza'],
   date_trunc('week', current_date)::date - 2 + time '08:00', date_trunc('week', current_date)::date - 2 + time '14:00',
   date_trunc('week', current_date)::date - 5 + time '21:00', date_trunc('week', current_date)::date - 3 + time '19:00', 2),
 ( 4,  4, 'Rifugio Quintino Sella', 'Two days on the normal route, night at the hut', ARRAY['Chiaretto lake'],
   now() - interval '3 hours', now() + interval '1 day 5 hours',
   now() - interval '1 day', NULL, 2),
 ( 5,  4, 'Viso Mozzo', 'Panoramic ascent from Pian del Re past the Chiaretto and Fiorenza lakes', ARRAY['Lago Fiorenza', 'Chiaretto lake'],
   date_trunc('week', current_date)::date + 9 + time '06:30', date_trunc('week', current_date)::date + 9 + time '15:30',
   now() - interval '2 hours', NULL, 4),
 ( 6,  5, 'Colle delle Traversette', 'From Pian del Re along the Po valley trail to the Buco di Viso tunnel', ARRAY['Pian del Re', 'Pian Mait', 'Buco di Viso'],
   date_trunc('week', current_date)::date - 6 + time '07:00', date_trunc('week', current_date)::date - 6 + time '13:00',
   date_trunc('week', current_date)::date - 8 + time '19:00', date_trunc('week', current_date)::date - 6 + time '14:00', 1),
 ( 7,  5, 'Pian del Re', 'Short walk along the valley trail', '{}',
   date_trunc('week', current_date)::date - 2 + time '09:00', date_trunc('week', current_date)::date - 2 + time '12:00',
   date_trunc('week', current_date)::date - 3 + time '20:00', date_trunc('week', current_date)::date - 2 + time '11:40', NULL),
 ( 8,  5, 'Lago Fiorenza', 'Easy loop from Pian del Re', '{}',
   now() - interval '30 hours', now() - interval '24 hours',
   now() - interval '2 days', now() - interval '24 hours 20 minutes', 2),
 ( 9,  5, 'Giro di Viso', 'Circular loop around Monviso through the Vallanta and Giacoletti huts', ARRAY['Passo di San Chiaffredo', 'Rifugio Vallanta', 'Rifugio Giacoletti'],
   date_trunc('week', current_date)::date + 8 + time '07:00', date_trunc('week', current_date)::date + 8 + time '17:00',
   now() - interval '1 day', NULL, 3),
 (10,  5, 'Monviso summit', 'Via the Chiaretto lake and the Quintino Sella hut', ARRAY['Chiaretto lake', 'Viso Mozzo'],
   date_trunc('week', current_date)::date + 12 + time '07:00', date_trunc('week', current_date)::date + 12 + time '15:00',
   now() - interval '2 days', now() - interval '1 day', NULL),
 (11,  6, 'Pian del Re', 'Direct descent along the main valley trail', '{}',
   date_trunc('week', current_date)::date - 7 + time '08:00', date_trunc('week', current_date)::date - 7 + time '12:00',
   date_trunc('week', current_date)::date - 10 + time '18:00', date_trunc('week', current_date)::date - 8 + time '18:00', NULL),
 (12,  6, 'Monviso summit', 'Normal route from the Quintino Sella hut', ARRAY['Quintino Sella hut'],
   date_trunc('week', current_date)::date - 5 + time '06:00', date_trunc('week', current_date)::date - 5 + time '18:00',
   date_trunc('week', current_date)::date - 7 + time '20:00', date_trunc('week', current_date)::date - 5 + time '17:15', 4),
 (13,  6, 'Viso Mozzo', 'Panoramic ascent from Pian del Re', ARRAY['Lago Fiorenza'],
   date_trunc('week', current_date)::date - 3 + time '07:30', date_trunc('week', current_date)::date - 3 + time '13:30',
   date_trunc('week', current_date)::date - 4 + time '21:00', date_trunc('week', current_date)::date - 3 + time '14:00', 1),
 (14,  6, 'Colle di Viso', 'From Pian del Re past the Fiorenza lake', ARRAY['Lago Fiorenza'],
   now() - interval '6 hours', now() - interval '30 minutes',
   now() - interval '7 hours', NULL, NULL),
 (15,  6, 'Giro di Viso', 'Two-day loop with a night at Rifugio Vallanta', ARRAY['Rifugio Vallanta'],
   date_trunc('week', current_date)::date + 11 + time '08:00', date_trunc('week', current_date)::date + 12 + time '16:00',
   now() - interval '5 hours', NULL, 2),
 (16,  7, 'Lago Chiaretto', 'From Pian del Re along the lake trail', '{}',
   date_trunc('week', current_date)::date - 6 + time '09:00', date_trunc('week', current_date)::date - 6 + time '14:00',
   date_trunc('week', current_date)::date - 7 + time '18:00', date_trunc('week', current_date)::date - 6 + time '13:20', 1),
 (17,  7, 'Colle delle Traversette', 'Along the Po valley trail', ARRAY['Pian Mait'],
   date_trunc('week', current_date)::date - 4 + time '07:00', date_trunc('week', current_date)::date - 4 + time '15:00',
   date_trunc('week', current_date)::date - 6 + time '19:00', date_trunc('week', current_date)::date - 4 + time '06:30', NULL),
 (18,  7, 'Pian del Re', 'Short walk along the valley trail', '{}',
   date_trunc('week', current_date)::date - 2 + time '10:00', date_trunc('week', current_date)::date - 2 + time '15:00',
   date_trunc('week', current_date)::date - 3 + time '17:00', date_trunc('week', current_date)::date - 2 + time '14:50', 2),
 (19,  7, 'Monviso summit', 'Normal route from the Quintino Sella hut', ARRAY['Quintino Sella hut'],
   now() - interval '15 hours', now() - interval '8 hours',
   now() - interval '16 hours', NULL, 4),
 (20,  7, 'Viso Mozzo', 'Panoramic ascent from Pian del Re', ARRAY['Lago Fiorenza', 'Chiaretto lake'],
   date_trunc('week', current_date)::date + 7 + time '07:00', date_trunc('week', current_date)::date + 7 + time '14:00',
   now() - interval '20 hours', NULL, NULL),
 (21, 11, 'Colle di Viso', 'From Pian del Re past the Fiorenza lake', ARRAY['Lago Fiorenza'],
   date_trunc('week', current_date)::date - 7 + time '07:00', date_trunc('week', current_date)::date - 7 + time '13:00',
   date_trunc('week', current_date)::date - 8 + time '20:00', date_trunc('week', current_date)::date - 7 + time '12:30', 1),
 (22, 11, 'Monviso summit', 'Via the Chiaretto lake and the Quintino Sella hut', ARRAY['Chiaretto lake', 'Viso Mozzo'],
   date_trunc('week', current_date)::date - 5 + time '05:30', date_trunc('week', current_date)::date - 5 + time '15:30',
   date_trunc('week', current_date)::date - 6 + time '21:00', date_trunc('week', current_date)::date - 5 + time '17:00', NULL),
 (23, 11, 'Pian del Re', 'Short walk along the valley trail', '{}',
   date_trunc('week', current_date)::date - 1 + time '09:00', date_trunc('week', current_date)::date - 1 + time '12:00',
   date_trunc('week', current_date)::date - 3 + time '18:00', date_trunc('week', current_date)::date - 2 + time '22:00', 1),
 (24, 11, 'Lago Fiorenza', 'Easy loop from Pian del Re', '{}',
   now() - interval '2 days', now() - interval '2 days' + interval '8 hours',
   now() - interval '3 days', now() - interval '2 days' + interval '6 hours', 2),
 (25, 11, 'Giro di Viso', 'Circular loop around Monviso through the Vallanta and Giacoletti huts', ARRAY['Passo di San Chiaffredo', 'Rifugio Vallanta', 'Rifugio Giacoletti'],
   date_trunc('week', current_date)::date + 10 + time '06:00', date_trunc('week', current_date)::date + 10 + time '18:00',
   now() - interval '1 day', NULL, 5),
 (26, 12, 'Viso Mozzo', 'Panoramic ascent from Pian del Re', ARRAY['Lago Fiorenza'],
   date_trunc('week', current_date)::date - 6 + time '08:00', date_trunc('week', current_date)::date - 6 + time '16:00',
   date_trunc('week', current_date)::date - 8 + time '19:00', date_trunc('week', current_date)::date - 6 + time '15:30', 2),
 (27, 12, 'Rifugio Vallanta', 'Two days from Castello, night at the hut', ARRAY['Grange del Rio'],
   date_trunc('week', current_date)::date - 3 + time '07:00', date_trunc('week', current_date)::date - 2 + time '15:00',
   date_trunc('week', current_date)::date - 5 + time '20:00', date_trunc('week', current_date)::date - 2 + time '14:00', NULL),
 (28, 12, 'Pian del Re', 'Direct descent along the main valley trail', '{}',
   date_trunc('week', current_date)::date - 1 + time '10:00', date_trunc('week', current_date)::date - 1 + time '13:00',
   date_trunc('week', current_date)::date - 2 + time '20:00', date_trunc('week', current_date)::date - 1 + time '08:00', 1),
 (29, 12, 'Colle delle Traversette', 'From Pian del Re to the Buco di Viso tunnel', ARRAY['Pian Mait', 'Buco di Viso'],
   now() - interval '2 hours', now() + interval '10 hours',
   now() - interval '1 day', NULL, 3),
 (30, 12, 'Lago Chiaretto', 'From Pian del Re along the lake trail', '{}',
   date_trunc('week', current_date)::date + 13 + time '09:00', date_trunc('week', current_date)::date + 13 + time '14:00',
   now() - interval '3 hours', NULL, 1),
 (31, 13, 'Lago Fiorenza', 'Easy loop from Pian del Re', '{}',
   date_trunc('week', current_date)::date - 7 + time '10:00', date_trunc('week', current_date)::date - 7 + time '13:00',
   date_trunc('week', current_date)::date - 9 + time '18:00', date_trunc('week', current_date)::date - 7 + time '12:45', NULL),
 (32, 13, 'Monviso summit', 'Via the Chiaretto lake and the Quintino Sella hut', ARRAY['Chiaretto lake', 'Viso Mozzo'],
   date_trunc('week', current_date)::date - 6 + time '05:00', date_trunc('week', current_date)::date - 6 + time '17:00',
   date_trunc('week', current_date)::date - 8 + time '20:00', date_trunc('week', current_date)::date - 6 + time '16:00', 2),
 (33, 13, 'Colle di Viso', 'From Pian del Re past the Fiorenza lake', ARRAY['Lago Fiorenza'],
   now() - interval '3 days', now() - interval '3 days' + interval '5 hours',
   now() - interval '4 days', now() - interval '3 days' + interval '4 hours 45 minutes', 1),
 (34, 13, 'Monviso summit', 'Via the Chiaretto lake and the Quintino Sella hut', ARRAY['Chiaretto lake', 'Viso Mozzo'],
   date_trunc('week', current_date)::date + 10 + time '06:00', date_trunc('week', current_date)::date + 10 + time '18:00',
   now() - interval '1 day', now() - interval '2 hours', NULL),
 (35, 13, 'Giro di Viso', 'Circular loop around Monviso', ARRAY['Rifugio Vallanta'],
   date_trunc('week', current_date)::date + 12 + time '07:00', date_trunc('week', current_date)::date + 12 + time '17:00',
   now() - interval '6 hours', NULL, 2),
 (36, 15, 'Giro di Viso', 'Circular loop around Monviso through the Vallanta and Giacoletti huts', ARRAY['Passo di San Chiaffredo', 'Rifugio Vallanta', 'Rifugio Giacoletti'],
   date_trunc('week', current_date)::date - 7 + time '07:00', date_trunc('week', current_date)::date - 7 + time '17:00',
   date_trunc('week', current_date)::date - 9 + time '19:00', date_trunc('week', current_date)::date - 7 + time '21:30', 5),
 (37, 15, 'Viso Mozzo', 'Panoramic ascent from Pian del Re', ARRAY['Lago Fiorenza'],
   date_trunc('week', current_date)::date - 4 + time '08:00', date_trunc('week', current_date)::date - 4 + time '15:00',
   date_trunc('week', current_date)::date - 6 + time '20:00', date_trunc('week', current_date)::date - 4 + time '14:30', 3),
 (38, 15, 'Pian del Re', 'Short walk along the valley trail', '{}',
   date_trunc('week', current_date)::date - 2 + time '10:00', date_trunc('week', current_date)::date - 2 + time '13:00',
   date_trunc('week', current_date)::date - 4 + time '18:00', date_trunc('week', current_date)::date - 3 + time '20:00', 2),
 (39, 15, 'Lago Chiaretto', 'From Pian del Re along the lake trail', '{}',
   now() - interval '28 hours', now() - interval '20 hours',
   now() - interval '2 days', now() - interval '21 hours', NULL),
 (40, 15, 'Rifugio Quintino Sella', 'Two days on the normal route, night at the hut', ARRAY['Chiaretto lake', 'Quintino Sella hut'],
   date_trunc('week', current_date)::date + 7 + time '08:00', date_trunc('week', current_date)::date + 8 + time '17:00',
   now() - interval '4 hours', NULL, 6);

-- Known members of some hike parties.
INSERT INTO hike_party_member (hike_id, first_name, last_name, phone) VALUES
 ( 2, 'Paola', 'Neri', '3334445566'),
 ( 2, 'Luca', 'Neri', NULL),
 ( 3, 'Paola', 'Neri', '3334445566'),
 ( 5, 'Marta', 'Rinaldi', '3405556677'),
 ( 8, 'Marco', 'Gallo', '3478889900'),
 ( 9, 'Marco', 'Gallo', '3478889900'),
 ( 9, 'Lucia', 'Gallo', NULL),
 (12, 'Mario', 'Conti', '3391112222'),
 (12, 'Giulia', 'Conti', NULL),
 (12, 'Pietro', 'Esposito', '3456667788'),
 (18, 'Jack', 'O''Brien', NULL),
 (19, 'Peter', 'Smith', '3401112233'),
 (19, 'Zoë', 'Smith', '3402223344'),
 (19, 'Jack', 'O''Brien', NULL),
 (25, 'Niccolò', 'Ferraro', '3471239876'),
 (25, 'Chloé', 'Dubois', NULL),
 (25, 'José', 'García', '3209876543'),
 (25, 'Ana', 'Lopes', NULL),
 (26, 'Luca', 'Ferrari', '3389876543'),
 (29, 'Luca', 'Ferrari', '3389876543'),
 (32, 'Sofia', 'Ricci', NULL),
 (36, 'Giuseppe', 'De Luca', '3471112233'),
 (36, 'Anna Maria', 'Rossi', NULL),
 (37, 'Giuseppe', 'De Luca', '3471112233'),
 (37, 'Anna Maria', 'Rossi', NULL),
 (40, 'Giuseppe', 'De Luca', '3471112233'),
 (40, 'Anna Maria', 'Rossi', NULL),
 (40, 'Francesco', 'Bianco', '3491112233'),
 (40, 'Elisa', 'Moretti', NULL),
 (40, 'Davide', 'Colombo', '3285554433');

-- Alerts of the two missing hikers, as the alert job would have created them. Their times come
-- from the hike: a missing alert hours_late hours after the expected return, the returned alert
-- 1 minute after completion. email_sent false means the email failed.
INSERT INTO hike_alert (hike_id, kind, hours_late, created_at, email_sent_at)
SELECT v.hike_id, v.kind, v.hours_late, a.created_at,
       CASE WHEN v.email_sent THEN a.created_at + interval '30 seconds' END
FROM (VALUES
 (19, 'missing',  2,    true),
 (19, 'missing',  3,    true),
 (19, 'missing',  6,    false),
 (36, 'missing',  2,    true),
 (36, 'missing',  3,    true),
 (36, 'missing',  4,    true),
 (36, 'returned', NULL, true)
) AS v(hike_id, kind, hours_late, email_sent)
JOIN hike h ON h.id = v.hike_id
CROSS JOIN LATERAL (
    SELECT CASE WHEN v.kind = 'missing' THEN h.expected_return_at + v.hours_late * interval '1 hour'
                ELSE h.completed_at + interval '1 minute' END AS created_at
) AS a;

-- Move the ID counters past the IDs inserted above.
SELECT setval('app_user_id_seq', (SELECT max(id) FROM app_user));
SELECT setval('slot_id_seq', (SELECT max(id) FROM slot));
SELECT setval('slot_table_id_seq', (SELECT max(id) FROM slot_table));
SELECT setval('reservation_id_seq', (SELECT max(id) FROM reservation));
SELECT setval('reservation_requirement_id_seq', (SELECT max(id) FROM reservation_requirement));
SELECT setval('password_reset_token_id_seq', (SELECT max(id) FROM password_reset_token));
SELECT setval('hike_id_seq', (SELECT max(id) FROM hike));
SELECT setval('predefined_hike_id_seq', (SELECT max(id) FROM predefined_hike));
