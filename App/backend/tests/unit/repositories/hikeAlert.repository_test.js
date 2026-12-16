import { afterEach, describe, it, mock } from "node:test";
import assert from "node:assert/strict";

import pool from "../../../src/database/connection.js";
import hikeAlertRepository, { LAST_ALERT_HOURS } from "../../../src/database/hikeAlert.repository.js";

afterEach(() => {
  mock.reset();
});

// Mocks a pooled client whose queries are answered by `answer`, and returns it.
function mockClient(answer = async () => ({ rows: [], rowCount: 0 })) {
  const client = { query: mock.fn(answer), release: mock.fn() };
  mock.method(pool, "connect", async () => client);
  return client;
}

const sqlOf = (client) => client.query.mock.calls.map((call) => call.arguments[0].trim().replace(/\s+/g, " "));

function lockAnswer({ locked = true, lockFailure, unlockFailure } = {}) {
  return async (sql) => {
    if (sql.includes("pg_try_advisory_lock")) {
      if (lockFailure) throw lockFailure;
      return { rows: [{ locked }] };
    }
    if (sql.includes("pg_advisory_unlock")) {
      if (unlockFailure) throw unlockFailure;
      return { rows: [{ pg_advisory_unlock: true }] };
    }
    return { rows: [] };
  };
}

const alertRow = (overrides = {}) => ({
  id: 73,
  kind: "missing",
  hours_late: 3,
  created_at: new Date("2099-11-01T19:00:20.000Z"),
  email_sent_at: null,
  hike_id: 18,
  destination: "Monviso summit",
  route: "Via the Chiaretto lake",
  passage_points: ["Chiaretto lake", "Viso Mozzo"],
  departure_at: new Date("2099-11-01T06:00:00.000Z"),
  expected_return_at: new Date("2099-11-01T16:00:00.000Z"),
  completed_at: null,
  party_size: 3,
  hiker_id: 4,
  first_name: "Anna",
  last_name: "Neri",
  phone: "3331234567",
  ...overrides,
});

const returnedRow = (overrides = {}) =>
  alertRow({
    id: 75,
    kind: "returned",
    hours_late: null,
    created_at: new Date("2099-11-01T19:31:05.000Z"),
    completed_at: new Date("2099-11-01T19:30:40.000Z"),
    ...overrides,
  });

const mappedMissing = {
  id: 73,
  kind: "missing",
  hoursLate: 3,
  createdAt: "2099-11-01T19:00:20.000Z",
  hike: {
    id: 18,
    destination: "Monviso summit",
    route: "Via the Chiaretto lake",
    passagePoints: ["Chiaretto lake", "Viso Mozzo"],
    departureAt: "2099-11-01T06:00:00.000Z",
    expectedReturnAt: "2099-11-01T16:00:00.000Z",
    partySize: 3,
    hiker: { id: 4, firstName: "Anna", lastName: "Neri", phone: "3331234567" },
  },
};

const mappedReturned = {
  id: 75,
  kind: "returned",
  hoursLate: null,
  createdAt: "2099-11-01T19:31:05.000Z",
  hike: {
    ...mappedMissing.hike,
    completedAt: "2099-11-01T19:30:40.000Z",
  },
};

void describe("LAST_ALERT_HOURS_unit (MH-24)", () => {
  // Verifies the last missing alert is the one 6 hours after the expected return.
  void it("is 6 hours", () => {
    assert.equal(LAST_ALERT_HOURS, 6);
  });
});

void describe("withJobLock_unit (MH-24)", () => {
  // Verifies the work runs on the locked client, then the lock is released and the client returned to the pool.
  void it("runs the work on the locked client, unlocks and releases the client", async () => {
    const client = mockClient(lockAnswer());
    const work = mock.fn(async () => {});

    assert.equal(await hikeAlertRepository.withJobLock(work), true);
    assert.deepEqual(work.mock.calls[0].arguments, [client]);
    assert.deepEqual(sqlOf(client), [
      "SELECT pg_try_advisory_lock(hashtext('hike-alert-job')) AS locked",
      "SELECT pg_advisory_unlock(hashtext('hike-alert-job'))",
    ]);
    assert.equal(client.release.mock.callCount(), 1);
    assert.equal(client.release.mock.calls[0].arguments[0], undefined);
  });

  // Verifies the work is skipped when another run holds the lock, and nothing is unlocked.
  void it("skips the work and does not unlock when the lock is taken", async () => {
    const client = mockClient(lockAnswer({ locked: false }));
    const work = mock.fn(async () => {});

    assert.equal(await hikeAlertRepository.withJobLock(work), false);
    assert.equal(work.mock.callCount(), 0);
    assert.equal(sqlOf(client).length, 1);
    assert.equal(client.release.mock.callCount(), 1);
    assert.equal(client.release.mock.calls[0].arguments[0], undefined);
  });

  // Verifies the lock is released and the client returned when the work fails, and the error reaches the caller.
  void it("unlocks and releases the client when the work fails", async () => {
    const failure = new Error("work failed");
    const client = mockClient(lockAnswer());

    await assert.rejects(hikeAlertRepository.withJobLock(async () => {
      throw failure;
    }), failure);
    assert.match(sqlOf(client)[1], /pg_advisory_unlock/);
    assert.equal(client.release.mock.callCount(), 1);
    assert.equal(client.release.mock.calls[0].arguments[0], undefined);
  });

  // Verifies a failed unlock closes the connection instead of reusing it, which releases the lock.
  void it("closes the connection when the unlock fails", async () => {
    const unlockFailure = new Error("connection lost");
    const client = mockClient(lockAnswer({ unlockFailure }));

    assert.equal(await hikeAlertRepository.withJobLock(async () => {}), true);
    assert.equal(client.release.mock.callCount(), 1);
    assert.equal(client.release.mock.calls[0].arguments[0], unlockFailure);
  });

  // Verifies a failed unlock does not hide the error of the work.
  void it("rejects with the work error also when the unlock fails", async () => {
    const failure = new Error("work failed");
    const unlockFailure = new Error("connection lost");
    const client = mockClient(lockAnswer({ unlockFailure }));

    await assert.rejects(hikeAlertRepository.withJobLock(async () => {
      throw failure;
    }), failure);
    assert.equal(client.release.mock.calls[0].arguments[0], unlockFailure);
  });

  // Verifies a failure while taking the lock releases the client without unlocking.
  void it("releases the client without unlocking when the lock cannot be taken", async () => {
    const lockFailure = new Error("database down");
    const client = mockClient(lockAnswer({ lockFailure }));
    const work = mock.fn(async () => {});

    await assert.rejects(hikeAlertRepository.withJobLock(work), lockFailure);
    assert.equal(work.mock.callCount(), 0);
    assert.equal(sqlOf(client).length, 1);
    assert.equal(client.release.mock.callCount(), 1);
    assert.equal(client.release.mock.calls[0].arguments[0], undefined);
  });
});

void describe("createDueAlerts_unit (MH-24)", () => {
  // Verifies the missing and returned alerts are inserted in one transaction, with 2 and 6 hours, and counted.
  void it("inserts the missing and returned alerts in one transaction and returns how many", async () => {
    const client = {
      release: mock.fn(),
      query: mock.fn(async (sql) => {
        if (sql.includes("'missing',")) return { rows: [], rowCount: 2 };
        if (sql.includes("'returned'")) return { rows: [], rowCount: 1 };
        return { rows: [], rowCount: null };
      }),
    };

    assert.deepEqual(await hikeAlertRepository.createDueAlerts(client), { missing: 2, returned: 1 });
    const statements = sqlOf(client);
    assert.equal(statements.length, 4);
    assert.equal(statements[0], "BEGIN");
    assert.match(statements[1], /^INSERT INTO hike_alert \(hike_id, kind, hours_late\)/);
    assert.match(statements[1], /ON CONFLICT DO NOTHING$/);
    assert.deepEqual(client.query.mock.calls[1].arguments[1], [2, 6]);
    assert.match(statements[2], /^INSERT INTO hike_alert \(hike_id, kind\)/);
    assert.match(statements[2], /ON CONFLICT DO NOTHING$/);
    assert.equal(statements[3], "COMMIT");
    assert.equal(client.release.mock.callCount(), 0);
  });

  // Verifies a failed insert rolls the transaction back and reaches the caller.
  void it("rolls back and rejects when an insert fails", async () => {
    const failure = new Error("insert failed");
    const client = {
      release: mock.fn(),
      query: mock.fn(async (sql) => {
        if (sql.includes("'returned'")) throw failure;
        return { rows: [], rowCount: 0 };
      }),
    };

    await assert.rejects(hikeAlertRepository.createDueAlerts(client), failure);
    const statements = sqlOf(client);
    assert.equal(statements.at(-1), "ROLLBACK");
    assert.ok(!statements.includes("COMMIT"));
  });
});

void describe("findUnsentAlerts_unit (MH-24)", () => {
  // Verifies the rows are read on the given client and mapped like the API alerts.
  void it("maps the unsent alerts read on the given client", async () => {
    const client = {
      query: mock.fn(async () => ({
        rows: [
          { ...alertRow(), missing_alert_emailed: null },
          { ...returnedRow(), missing_alert_emailed: false },
        ],
      })),
    };
    const poolQuery = mock.method(pool, "query", async () => ({ rows: [] }));

    const alerts = await hikeAlertRepository.findUnsentAlerts(client);

    assert.equal(poolQuery.mock.callCount(), 0);
    assert.deepEqual(alerts, [mappedMissing, { ...mappedReturned, missingAlertEmailed: false }]);
    assert.match(client.query.mock.calls[0].arguments[0], /email_sent_at IS NULL/);
  });

  // Verifies only a returned alert carries missingAlertEmailed, and a missing alert has no completedAt.
  void it("adds missingAlertEmailed only to returned alerts", async () => {
    mock.method(pool, "query", async () => ({
      rows: [
        { ...alertRow(), missing_alert_emailed: null },
        { ...returnedRow(), missing_alert_emailed: true },
      ],
    }));

    const [missing, returned] = await hikeAlertRepository.findUnsentAlerts();

    assert.ok(!("missingAlertEmailed" in missing));
    assert.ok(!("completedAt" in missing.hike));
    assert.equal(returned.missingAlertEmailed, true);
    assert.equal(returned.hike.completedAt, "2099-11-01T19:30:40.000Z");
  });

  // Verifies empty passage points, party size and phone become an empty list and nulls.
  void it("maps missing passage points, party size and phone to an empty list and nulls", async () => {
    mock.method(pool, "query", async () => ({
      rows: [{ ...alertRow({ passage_points: null, party_size: null, phone: null }), missing_alert_emailed: null }],
    }));

    const [alert] = await hikeAlertRepository.findUnsentAlerts();

    assert.deepEqual(alert.hike.passagePoints, []);
    assert.equal(alert.hike.partySize, null);
    assert.equal(alert.hike.hiker.phone, null);
  });

  // Verifies a date that is not set is mapped to null instead of an invalid date.
  void it("maps a date that is not set to null", async () => {
    mock.method(pool, "query", async () => ({
      rows: [{ ...returnedRow({ completed_at: null }), missing_alert_emailed: true }],
    }));

    const [alert] = await hikeAlertRepository.findUnsentAlerts();

    assert.equal(alert.hike.completedAt, null);
  });
});

void describe("markEmailSent_unit (MH-24)", () => {
  // Verifies email_sent_at is set for the alert, only if it was not set yet, on the given client.
  void it("sets email_sent_at of the alert on the given client", async () => {
    const client = { query: mock.fn(async () => ({ rows: [], rowCount: 1 })) };

    await hikeAlertRepository.markEmailSent(73, client);

    const [sql, params] = client.query.mock.calls[0].arguments;
    assert.match(sql, /UPDATE hike_alert\s+SET email_sent_at = now\(\)\s+WHERE id = \$1 AND email_sent_at IS NULL/);
    assert.deepEqual(params, [73]);
  });

  // Verifies the pool is used when no client is given.
  void it("uses the pool when no client is given", async () => {
    const queryMock = mock.method(pool, "query", async () => ({ rows: [], rowCount: 1 }));

    await hikeAlertRepository.markEmailSent(73);

    assert.deepEqual(queryMock.mock.calls[0].arguments[1], [73]);
  });
});

void describe("findWardenEmails_unit (MH-24)", () => {
  // Verifies the emails of the wardens are returned as a list of addresses.
  void it("returns the email addresses of the wardens", async () => {
    const client = { query: mock.fn(async () => ({ rows: [{ email: "one@example.com" }, { email: "two@example.com" }] })) };

    assert.deepEqual(await hikeAlertRepository.findWardenEmails(client), ["one@example.com", "two@example.com"]);
    assert.match(client.query.mock.calls[0].arguments[0], /role = 'warden' AND email IS NOT NULL/);
  });

  // Verifies an empty list is returned when there is no warden, using the pool by default.
  void it("returns an empty list when there is no warden", async () => {
    mock.method(pool, "query", async () => ({ rows: [] }));

    assert.deepEqual(await hikeAlertRepository.findWardenEmails(), []);
  });
});

void describe("findCurrentAlerts_unit (MH-24)", () => {
  // Verifies the pop-up alerts are mapped to the api.md shape, without the email fields.
  void it("maps the current alerts to the api.md shape", async () => {
    const queryMock = mock.method(pool, "query", async () => ({
      rows: [
        { ...alertRow({ email_sent_at: new Date() }), section: 0 },
        { ...returnedRow(), section: 1 },
      ],
    }));

    assert.deepEqual(await hikeAlertRepository.findCurrentAlerts(), [mappedMissing, mappedReturned]);
    assert.match(queryMock.mock.calls[0].arguments[0], /interval '24 hours'/);
  });

  // Verifies an empty list is returned when there are no alerts.
  void it("returns an empty list when there are no alerts", async () => {
    mock.method(pool, "query", async () => ({ rows: [] }));

    assert.deepEqual(await hikeAlertRepository.findCurrentAlerts(), []);
  });
});
