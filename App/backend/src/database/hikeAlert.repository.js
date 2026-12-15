import pool from "./connection.js";
import { MISSING_AFTER_HOURS } from "../utils/hikeRules.js";

// MH-24: the last missing alert is sent this many hours after the expected return
export const LAST_ALERT_HOURS = 6;

// Only one run of the alert job at a time, also across server processes
const TRY_JOB_LOCK_QUERY = "SELECT pg_try_advisory_lock(hashtext('hike-alert-job')) AS locked";
const JOB_UNLOCK_QUERY = "SELECT pg_advisory_unlock(hashtext('hike-alert-job'))";

// The alert due now for each hike still out at least 2 hours after its expected return
// (DB clock). Only the current hours_late is inserted, so after a downtime a hike gets one
// alert, not all the ones it missed. The unique index makes each alert happen once.
const CREATE_MISSING_ALERTS_QUERY = `
  INSERT INTO hike_alert (hike_id, kind, hours_late)
  SELECT h.id,
         'missing',
         LEAST(floor(extract(epoch FROM now() - h.expected_return_at) / 3600)::int, $2::int)
  FROM hike h
  WHERE h.completed_at IS NULL
    AND h.expected_return_at + make_interval(hours => $1::int) <= now()
  ON CONFLICT DO NOTHING
`;

// One returned alert for each completed hike that had a missing alert
const CREATE_RETURNED_ALERTS_QUERY = `
  INSERT INTO hike_alert (hike_id, kind)
  SELECT DISTINCT a.hike_id, 'returned'
  FROM hike_alert a
  JOIN hike h ON h.id = a.hike_id
  WHERE a.kind = 'missing'
    AND h.completed_at IS NOT NULL
  ON CONFLICT DO NOTHING
`;

const ALERT_COLUMNS = `
  a.id,
  a.kind,
  a.hours_late,
  a.created_at,
  a.email_sent_at,
  h.id AS hike_id,
  h.destination,
  h.route,
  h.passage_points,
  h.departure_at,
  h.expected_return_at,
  h.completed_at,
  h.party_size,
  u.id AS hiker_id,
  u.first_name,
  u.last_name,
  u.phone
`;

// The latest missing alert of each hike that is still missing
const LATEST_MISSING_ALERTS = `
  SELECT DISTINCT ON (a.hike_id) ${ALERT_COLUMNS}
  FROM hike_alert a
  JOIN hike h ON h.id = a.hike_id
  JOIN app_user u ON u.id = h.hiker_id
  WHERE a.kind = 'missing'
    AND h.completed_at IS NULL
  ORDER BY a.hike_id, a.hours_late DESC
`;

// Emails to send: the latest missing alert of each hike still missing and every returned
// alert, when not sent yet. An older missing alert whose email failed is not sent any more.
// For a returned alert, missing_alert_emailed says whether the wardens got any missing alert
// of that hike by email.
const FIND_UNSENT_ALERTS_QUERY = `
  SELECT *
  FROM (
    SELECT *, NULL::boolean AS missing_alert_emailed FROM (${LATEST_MISSING_ALERTS}) latest
    WHERE latest.email_sent_at IS NULL
    UNION ALL
    SELECT ${ALERT_COLUMNS},
           EXISTS (
             SELECT 1
             FROM hike_alert m
             WHERE m.hike_id = a.hike_id
               AND m.kind = 'missing'
               AND m.email_sent_at IS NOT NULL
           ) AS missing_alert_emailed
    FROM hike_alert a
    JOIN hike h ON h.id = a.hike_id
    JOIN app_user u ON u.id = h.hiker_id
    WHERE a.kind = 'returned'
      AND a.email_sent_at IS NULL
  ) unsent
  ORDER BY unsent.kind, unsent.expected_return_at, unsent.id
`;

const MARK_EMAIL_SENT_QUERY = `
  UPDATE hike_alert
  SET email_sent_at = now()
  WHERE id = $1 AND email_sent_at IS NULL
`;

const FIND_WARDEN_EMAILS_QUERY = `
  SELECT email
  FROM app_user
  WHERE role = 'warden' AND email IS NOT NULL
  ORDER BY id
`;

// For the pop-ups: missing alerts first, earliest expected return first; then the return
// alerts of the last 24 hours, newest first
const FIND_CURRENT_ALERTS_QUERY = `
  SELECT *
  FROM (
    SELECT *, 0 AS section FROM (${LATEST_MISSING_ALERTS}) latest
    UNION ALL
    SELECT ${ALERT_COLUMNS}, 1 AS section
    FROM hike_alert a
    JOIN hike h ON h.id = a.hike_id
    JOIN app_user u ON u.id = h.hiker_id
    WHERE a.kind = 'returned'
      AND a.created_at > now() - interval '24 hours'
  ) alerts
  ORDER BY alerts.section,
           CASE WHEN alerts.section = 0 THEN alerts.expected_return_at END ASC,
           CASE WHEN alerts.section = 1 THEN alerts.created_at END DESC,
           alerts.id
`;

const toIso = (value) => (value === null ? null : new Date(value).toISOString());

function mapAlert(row) {
  const hike = {
    id: row.hike_id,
    destination: row.destination,
    route: row.route,
    passagePoints: row.passage_points ?? [],
    departureAt: toIso(row.departure_at),
    expectedReturnAt: toIso(row.expected_return_at),
    ...(row.kind === "returned" ? { completedAt: toIso(row.completed_at) } : {}),
    partySize: row.party_size ?? null,
    hiker: {
      id: row.hiker_id,
      firstName: row.first_name,
      lastName: row.last_name,
      phone: row.phone ?? null,
    },
  };
  return {
    id: row.id,
    kind: row.kind,
    hoursLate: row.hours_late === null ? null : parseInt(row.hours_late, 10),
    createdAt: toIso(row.created_at),
    hike,
  };
}

/**
 * MH-24: runs `work` only if no other run of the alert job holds the lock, and returns
 * whether it ran. The lock belongs to the session, so it is held on one connection until
 * `work` ends, emails included; it is also released if that connection is lost.
 */
async function withJobLock(work) {
  const client = await pool.connect();
  let locked = false;
  try {
    ({ rows: [{ locked }] } = await client.query(TRY_JOB_LOCK_QUERY));
    if (!locked) return false;
    await work(client);
    return true;
  } finally {
    let unlockError;
    if (locked) {
      try {
        await client.query(JOB_UNLOCK_QUERY);
      } catch (error) {
        unlockError = error;
      }
    }
    // With an error the connection is closed instead of reused, and that releases the lock
    client.release(unlockError);
  }
}

// MH-24: creates the missing and returned alerts that are due, in one transaction
async function createDueAlerts(client) {
  try {
    await client.query("BEGIN");
    const missing = await client.query(CREATE_MISSING_ALERTS_QUERY, [
      MISSING_AFTER_HOURS,
      LAST_ALERT_HOURS,
    ]);
    const returned = await client.query(CREATE_RETURNED_ALERTS_QUERY);
    await client.query("COMMIT");
    return { missing: missing.rowCount, returned: returned.rowCount };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  }
}

// MH-24: the alerts whose email to the wardens must be sent (or sent again)
async function findUnsentAlerts(client = pool) {
  const { rows } = await client.query(FIND_UNSENT_ALERTS_QUERY);
  return rows.map((row) => ({
    ...mapAlert(row),
    ...(row.kind === "returned" ? { missingAlertEmailed: row.missing_alert_emailed } : {}),
  }));
}

async function markEmailSent(alertId, client = pool) {
  await client.query(MARK_EMAIL_SENT_QUERY, [alertId]);
}

async function findWardenEmails(client = pool) {
  const { rows } = await client.query(FIND_WARDEN_EMAILS_QUERY);
  return rows.map((row) => row.email);
}

// MH-24: the alerts staff see as pop-ups
async function findCurrentAlerts() {
  const { rows } = await pool.query(FIND_CURRENT_ALERTS_QUERY);
  return rows.map(mapAlert);
}

export default {
  withJobLock,
  createDueAlerts,
  findUnsentAlerts,
  markEmailSent,
  findWardenEmails,
  findCurrentAlerts,
};
