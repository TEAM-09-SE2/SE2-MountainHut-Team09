// Shared helpers for the MH-24 tests that run the alert job on PostgreSQL.
import pool from "../../src/database/connection.js";
import { hashPassword } from "../../src/utils/cryptoUtils.js";

import { purgeTestUsers } from "./testData.js";

// The alert job reads every hike of the database, so two test files that run it at the same
// time would create and send each other's alerts. Each file holds this lock while it runs.
export async function lockAlertTests() {
  const client = await pool.connect();
  await client.query("SELECT pg_advisory_lock(hashtext('hike-alert-tests'))");
  return async () => {
    try {
      await client.query("SELECT pg_advisory_unlock(hashtext('hike-alert-tests'))");
    } finally {
      client.release();
    }
  };
}

export async function insertUser({ email, password = "password123", firstName, lastName, role = "hiker", phone = null, mustChangePassword = false }) {
  const { salt, hash } = hashPassword(password);
  const { rows: [user] } = await pool.query(
    `INSERT INTO app_user (email, password_hash, salt, first_name, last_name, role, phone, must_change_password)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id`,
    [email, hash, salt, firstName, lastName, role, phone, mustChangePassword],
  );
  return { id: user.id, email, firstName, lastName, role, phone };
}

// Inserts a hike whose expected return was `minutesLate` minutes ago by the database clock
// (negative for a future return), and returns its id.
export async function insertHike(hikerId, { minutesLate, hoursOut = 8, partySize = null, destination = "Monviso summit", route = "Via the Chiaretto lake", passagePoints = [], completedMinutesAgo = null }) {
  const { rows: [hike] } = await pool.query(
    `INSERT INTO hike (hiker_id, destination, route, passage_points, departure_at, expected_return_at, party_size, completed_at)
     SELECT $1, $2, $3, $4, t.expected - make_interval(hours => $6), t.expected, $7,
            CASE WHEN $8::int IS NULL THEN NULL ELSE now() - make_interval(mins => $8::int) END
     FROM (SELECT now() - make_interval(mins => $5) AS expected) t
     RETURNING id`,
    [hikerId, destination, route, passagePoints, minutesLate, hoursOut, partySize, completedMinutesAgo],
  );
  return hike.id;
}

// Moves the hike earlier by the given minutes, as if that time had passed.
export async function passTime(hikeId, minutes) {
  await pool.query(
    `UPDATE hike
     SET departure_at = departure_at - make_interval(mins => $2),
         expected_return_at = expected_return_at - make_interval(mins => $2)
     WHERE id = $1`,
    [hikeId, minutes],
  );
}

export async function completeHike(hikeId) {
  await pool.query("UPDATE hike SET completed_at = now() WHERE id = $1", [hikeId]);
}

export async function storedAlerts(hikeId) {
  const { rows } = await pool.query(
    "SELECT id, kind, hours_late, created_at, email_sent_at FROM hike_alert WHERE hike_id = $1 ORDER BY id",
    [hikeId],
  );
  return rows;
}

export async function purgeAlertTestUsers(emailPattern) {
  await pool.query("DELETE FROM hike WHERE hiker_id IN (SELECT id FROM app_user WHERE email LIKE $1)", [emailPattern]);
  await purgeTestUsers(emailPattern);
}
