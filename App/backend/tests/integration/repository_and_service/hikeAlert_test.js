import { after, afterEach, before, beforeEach, describe, it, mock } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

import pool from "../../../src/database/connection.js";
import hikeAlertRepository from "../../../src/database/hikeAlert.repository.js";
import emailSender from "../../../src/emails/emailSender.js";
import hikeAlertService from "../../../src/services/hikeAlert.service.js";
import { visibleText } from "../../helpers/emailText.js";
import {
  completeHike,
  insertHike,
  insertUser,
  lockAlertTests,
  passTime,
  purgeAlertTestUsers,
  storedAlerts,
} from "../../helpers/hikeAlertData.js";

const TEST_EMAIL_PATTERN = "hike-alert-integration-%";
const HOUR = 60;
const hutTimeFormat = new Intl.DateTimeFormat("en-GB", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Europe/Rome",
});
let unlockAlertTests;
let wardens;
let hikerCount = 0;
let sent;
let failing;

const testEmail = () => `hike-alert-integration-${randomUUID()}@example.com`;

async function createHiker({ phone = "3331234567" } = {}) {
  hikerCount += 1;
  return insertUser({ email: testEmail(), firstName: "Anna", lastName: `Neri${hikerCount}`, phone });
}

const nameOf = (hiker) => `${hiker.firstName} ${hiker.lastName}`;
const isAbout = (hiker) => (message) =>
  message.subject === `Hiker returned – ${nameOf(hiker)}` || message.subject.startsWith(`Missing hiker – ${nameOf(hiker)},`);
const emailsAbout = (hiker) => sent.filter(isAbout(hiker));
const subjectsAbout = (hiker) => emailsAbout(hiker).map((message) => message.subject);

async function runJob() {
  const result = await hikeAlertService.runAlertJob();
  assert.notEqual(result, null, "the alert job was skipped");
  return result;
}

const kindsAndHours = (alerts) => alerts.map(({ kind, hours_late }) => [kind, hours_late]);

async function storedHike(hikeId) {
  const { rows: [hike] } = await pool.query("SELECT * FROM hike WHERE id = $1", [hikeId]);
  return hike;
}

before(async () => {
  unlockAlertTests = await lockAlertTests();
  await purgeAlertTestUsers(TEST_EMAIL_PATTERN);
  wardens = [
    await insertUser({ email: testEmail(), firstName: "Marco", lastName: "Rossi", role: "warden" }),
    await insertUser({ email: testEmail(), firstName: "Lucia", lastName: "Verdi", role: "warden" }),
  ];
});

beforeEach(() => {
  sent = [];
  failing = () => false;
  mock.method(emailSender, "send", async (message) => {
    if (failing(message)) throw new Error("SMTP down");
    sent.push(message);
  });
  mock.method(console, "error", () => {});
});

afterEach(() => {
  mock.reset();
});

after(async () => {
  try {
    await purgeAlertTestUsers(TEST_EMAIL_PATTERN);
    await unlockAlertTests();
  } finally {
    await pool.end();
  }
});

void describe("hike alert job: missing alerts (MH-24)", () => {
  // Uses PostgreSQL to verify a hike 1 minute short of 2 hours late gets no alert and no email.
  void it("creates no alert 1 minute before the hike is 2 hours late", async () => {
    const anna = await createHiker();
    const hikeId = await insertHike(anna.id, { minutesLate: 2 * HOUR - 1 });

    await runJob();

    assert.deepEqual(await storedAlerts(hikeId), []);
    assert.deepEqual(emailsAbout(anna), []);
  });

  // Uses PostgreSQL to verify a hike 2 hours late gets its first alert, emailed once to all the wardens together and marked as sent.
  void it("creates the first alert 2 hours late and emails it once to all the wardens", async () => {
    const anna = await createHiker();
    const hikeId = await insertHike(anna.id, { minutesLate: 2 * HOUR });

    await runJob();
    const alerts = await storedAlerts(hikeId);
    const emails = emailsAbout(anna);

    assert.deepEqual(kindsAndHours(alerts), [["missing", 2]]);
    assert.ok(alerts[0].email_sent_at instanceof Date);
    assert.equal(emails.length, 1);
    assert.equal(emails[0].subject, `Missing hiker – ${nameOf(anna)}, 2 h late`);
    for (const warden of wardens) assert.ok(emails[0].to.includes(warden.email));
    assert.ok(!emails[0].to.includes(anna.email));
  });

  // Uses PostgreSQL to verify hoursLate counts the whole hours passed since the expected return.
  void it("counts only the whole hours passed since the expected return", async () => {
    const anna = await createHiker();
    const hikeId = await insertHike(anna.id, { minutesLate: 4 * HOUR - 1 });

    await runJob();

    assert.deepEqual(kindsAndHours(await storedAlerts(hikeId)), [["missing", 3]]);
    assert.deepEqual(subjectsAbout(anna), [`Missing hiker – ${nameOf(anna)}, 3 h late`]);
  });

  // Uses PostgreSQL to verify hikes that are not late enough, completed or cancelled never get an alert.
  void it("creates no alert for future, in-progress, recently overdue, completed or cancelled hikes", async () => {
    const anna = await createHiker();
    const hikeIds = [
      await insertHike(anna.id, { minutesLate: -30 * HOUR }),
      await insertHike(anna.id, { minutesLate: -HOUR }),
      await insertHike(anna.id, { minutesLate: 30 }),
      await insertHike(anna.id, { minutesLate: 3 * HOUR, completedMinutesAgo: 10 }),
      await insertHike(anna.id, { minutesLate: 3 * HOUR, hoursOut: 8, completedMinutesAgo: 12 * HOUR }),
    ];

    await runJob();

    for (const hikeId of hikeIds) assert.deepEqual(await storedAlerts(hikeId), []);
    assert.deepEqual(emailsAbout(anna), []);
  });

  // Uses PostgreSQL to verify a new alert is created and emailed every hour from 2 to 6 hours late, each once, and none after.
  void it("sends a new alert every hour until 6 hours late, each once, then stops", async () => {
    const anna = await createHiker();
    const hikeId = await insertHike(anna.id, { minutesLate: 2 * HOUR + 5 });

    await runJob();
    await runJob();
    for (let hour = 3; hour <= 7; hour += 1) {
      await passTime(hikeId, HOUR);
      await runJob();
      await runJob();
    }
    const alerts = await storedAlerts(hikeId);

    assert.deepEqual(kindsAndHours(alerts), [2, 3, 4, 5, 6].map((hours) => ["missing", hours]));
    assert.ok(alerts.every((alert) => alert.email_sent_at instanceof Date));
    assert.deepEqual(subjectsAbout(anna), [
      `Missing hiker – ${nameOf(anna)}, 2 h late`,
      `Missing hiker – ${nameOf(anna)}, 3 h late`,
      `Missing hiker – ${nameOf(anna)}, 4 h late`,
      `Missing hiker – ${nameOf(anna)}, 5 h late`,
      `Missing hiker – ${nameOf(anna)}, at least 6 h late`,
    ]);
  });

  // Uses PostgreSQL to verify that after a downtime only the alert due now is created and sent, as the professor allowed in #52.
  void it("creates and sends only the alert due now after a downtime", async () => {
    const anna = await createHiker();
    const hikeId = await insertHike(anna.id, { minutesLate: 4 * HOUR + 30 });

    await runJob();

    assert.deepEqual(kindsAndHours(await storedAlerts(hikeId)), [["missing", 4]]);
    assert.deepEqual(subjectsAbout(anna), [`Missing hiker – ${nameOf(anna)}, 4 h late`]);
  });

  // Uses PostgreSQL to verify a hike far past 6 hours gets the last alert only, which says at least 6 h late.
  void it("gives an old hike only the last alert, at least 6 h late", async () => {
    const anna = await createHiker();
    const hikeId = await insertHike(anna.id, { minutesLate: 30 * HOUR });

    await runJob();

    assert.deepEqual(kindsAndHours(await storedAlerts(hikeId)), [["missing", 6]]);
    assert.deepEqual(subjectsAbout(anna), [`Missing hiker – ${nameOf(anna)}, at least 6 h late`]);
  });

  // Uses PostgreSQL to verify the email carries the hiker, phone, party, hike and times read from the database, in hut local time.
  void it("emails the details of the hike read from the database, in hut local time", async () => {
    const anna = await createHiker();
    const hikeId = await insertHike(anna.id, {
      minutesLate: 3 * HOUR,
      partySize: 3,
      destination: "Rifugio Quintino Sella",
      route: "Via the Viso lakes",
      passagePoints: ["Chiaretto lake", "Viso Mozzo"],
    });
    const hike = await storedHike(hikeId);

    await runJob();
    const [email] = emailsAbout(anna);
    const text = visibleText(email.html);

    assert.match(text, new RegExp(`Hiker ${nameOf(anna)} · Phone 3331234567 `));
    assert.match(text, /Party 3 people /);
    assert.match(text, /Destination Rifugio Quintino Sella /);
    assert.match(text, /Route Via the Viso lakes /);
    assert.match(text, /Passage points Chiaretto lake → Viso Mozzo /);
    assert.ok(text.includes(`Departure ${hutTimeFormat.format(hike.departure_at)} `));
    assert.ok(text.includes(`Expected return ${hutTimeFormat.format(hike.expected_return_at)} `));
    assert.ok(email.text.includes(hutTimeFormat.format(hike.expected_return_at)));
  });

  // Uses PostgreSQL to verify a hiker without phone and a hike without party size still get their email.
  void it("emails a hike without party size of a hiker without phone", async () => {
    const anna = await createHiker({ phone: null });
    await insertHike(anna.id, { minutesLate: 2 * HOUR + 10 });

    await runJob();
    const text = visibleText(emailsAbout(anna)[0].html);

    assert.match(text, /Phone not given/);
    assert.match(text, /Party size not given/);
    assert.match(text, /No passage points/);
  });
});

void describe("hike alert job: email failures (MH-24)", () => {
  // Uses PostgreSQL to verify a failed email leaves email_sent_at empty and is sent at the next run, without a new alert.
  void it("retries a failed email at the next run", async () => {
    const anna = await createHiker();
    const hikeId = await insertHike(anna.id, { minutesLate: 2 * HOUR + 10 });
    failing = isAbout(anna);

    await runJob();
    const [afterFailure] = await storedAlerts(hikeId);
    failing = () => false;
    await runJob();
    const alerts = await storedAlerts(hikeId);

    assert.equal(afterFailure.email_sent_at, null);
    assert.equal(alerts.length, 1);
    assert.ok(alerts[0].email_sent_at instanceof Date);
    assert.deepEqual(subjectsAbout(anna), [`Missing hiker – ${nameOf(anna)}, 2 h late`]);
  });

  // Uses PostgreSQL to verify an older alert whose email failed is not sent once a newer alert of the hike exists.
  void it("sends only the newest missing alert when an older email failed", async () => {
    const anna = await createHiker();
    const hikeId = await insertHike(anna.id, { minutesLate: 2 * HOUR + 10 });
    failing = isAbout(anna);
    await runJob();
    failing = () => false;

    await passTime(hikeId, HOUR);
    await runJob();
    await runJob();
    const [second, third] = await storedAlerts(hikeId);

    assert.deepEqual(subjectsAbout(anna), [`Missing hiker – ${nameOf(anna)}, 3 h late`]);
    assert.equal(second.hours_late, 2);
    assert.equal(second.email_sent_at, null);
    assert.ok(third.email_sent_at instanceof Date);
  });

  // Uses PostgreSQL to verify alerts stay unsent while no warden can receive them and are sent once there is one.
  void it("keeps the alert unsent without wardens and sends it when there are", async () => {
    const anna = await createHiker();
    const hikeId = await insertHike(anna.id, { minutesLate: 2 * HOUR + 10 });
    const noWardens = mock.method(hikeAlertRepository, "findWardenEmails", async () => []);

    const result = await runJob();
    const [unsent] = await storedAlerts(hikeId);
    noWardens.mock.restore();
    await runJob();
    const [alert] = await storedAlerts(hikeId);

    assert.ok(result.emailsToSend >= 1);
    assert.equal(result.emailsSent, 0);
    assert.equal(unsent.email_sent_at, null);
    assert.ok(alert.email_sent_at instanceof Date);
    assert.deepEqual(subjectsAbout(anna), [`Missing hiker – ${nameOf(anna)}, 2 h late`]);
  });
});

void describe("hike alert job: return alerts (MH-24)", () => {
  // Uses PostgreSQL to verify a missing hiker who completes the hike gets one return alert, emailed once, as the professor asked in #69.
  void it("creates and emails one return alert when a missing hiker completes the hike", async () => {
    const anna = await createHiker();
    const hikeId = await insertHike(anna.id, { minutesLate: 2 * HOUR + 30 });
    await runJob();

    await completeHike(hikeId);
    await runJob();
    await runJob();
    const alerts = await storedAlerts(hikeId);
    const hike = await storedHike(hikeId);
    const [, returnEmail] = emailsAbout(anna);
    const text = visibleText(returnEmail.html);

    assert.deepEqual(kindsAndHours(alerts), [["missing", 2], ["returned", null]]);
    assert.ok(alerts[1].email_sent_at instanceof Date);
    assert.deepEqual(subjectsAbout(anna), [
      `Missing hiker – ${nameOf(anna)}, 2 h late`,
      `Hiker returned – ${nameOf(anna)}`,
    ]);
    for (const warden of wardens) assert.ok(returnEmail.to.includes(warden.email));
    assert.match(text, new RegExp(`${nameOf(anna)} is back: no follow-up action is required`));
    assert.ok(text.includes(`Expected return ${hutTimeFormat.format(hike.expected_return_at)} `));
    assert.ok(text.includes(`Completed at ${hutTimeFormat.format(hike.completed_at)} `));
    assert.doesNotMatch(text, /may not have reached you/);
  });

  // Uses PostgreSQL to verify a completed hike's unsent missing alert is dropped and the return email warns that it never arrived.
  void it("drops the unsent missing alert of a completed hike and warns in the return email", async () => {
    const anna = await createHiker();
    const hikeId = await insertHike(anna.id, { minutesLate: 3 * HOUR });
    failing = isAbout(anna);
    await runJob();
    failing = () => false;

    await completeHike(hikeId);
    await runJob();
    const [missing, returned] = await storedAlerts(hikeId);
    const emails = emailsAbout(anna);

    assert.deepEqual(emails.map((email) => email.subject), [`Hiker returned – ${nameOf(anna)}`]);
    assert.match(visibleText(emails[0].html), /Earlier alerts about this hike may not have reached you by email: check the app\./);
    assert.equal(missing.email_sent_at, null);
    assert.ok(returned.email_sent_at instanceof Date);
  });

  // Uses PostgreSQL to verify a hike completed before it was missing gets neither a missing nor a return alert.
  void it("creates no return alert for a hike completed before it was missing", async () => {
    const anna = await createHiker();
    const hikeId = await insertHike(anna.id, { minutesLate: HOUR });
    await runJob();

    await completeHike(hikeId);
    await passTime(hikeId, 3 * HOUR);
    await runJob();

    assert.deepEqual(await storedAlerts(hikeId), []);
    assert.deepEqual(emailsAbout(anna), []);
  });

  // Uses PostgreSQL to verify a failed return email is retried at the next run and sent once.
  void it("retries a failed return email at the next run", async () => {
    const anna = await createHiker();
    const hikeId = await insertHike(anna.id, { minutesLate: 2 * HOUR + 30 });
    await runJob();
    await completeHike(hikeId);
    failing = (message) => message.subject === `Hiker returned – ${nameOf(anna)}`;

    await runJob();
    const [, failed] = await storedAlerts(hikeId);
    failing = () => false;
    await runJob();
    await runJob();
    const [, returned] = await storedAlerts(hikeId);

    assert.equal(failed.email_sent_at, null);
    assert.ok(returned.email_sent_at instanceof Date);
    assert.deepEqual(subjectsAbout(anna).filter((subject) => subject.startsWith("Hiker returned")), [`Hiker returned – ${nameOf(anna)}`]);
  });
});

void describe("hike alert job: one run at a time (MH-24)", () => {
  // Uses PostgreSQL to verify a run is skipped while another run holds the job lock, and runs once it is free.
  void it("skips the run while another run holds the lock", async () => {
    const anna = await createHiker();
    const hikeId = await insertHike(anna.id, { minutesLate: 2 * HOUR + 30 });
    const other = await pool.connect();
    try {
      const { rows: [{ locked }] } = await other.query("SELECT pg_try_advisory_lock(hashtext('hike-alert-job')) AS locked");
      assert.equal(locked, true);

      assert.equal(await hikeAlertService.runAlertJob(), null);
      assert.deepEqual(await storedAlerts(hikeId), []);
    } finally {
      await other.query("SELECT pg_advisory_unlock(hashtext('hike-alert-job'))");
      other.release();
    }

    await runJob();
    assert.deepEqual(kindsAndHours(await storedAlerts(hikeId)), [["missing", 2]]);
  });

  // Uses PostgreSQL to verify a run started while another is sending its emails is skipped, so each email is sent once.
  void it("sends each email once when two runs overlap", async () => {
    const anna = await createHiker();
    const hikeId = await insertHike(anna.id, { minutesLate: 2 * HOUR + 30 });
    let releaseEmail;
    let emailStarted;
    const started = new Promise((resolve) => {
      emailStarted = resolve;
    });
    mock.method(emailSender, "send", async (message) => {
      if (isAbout(anna)(message)) {
        emailStarted();
        await new Promise((resolve) => {
          releaseEmail = resolve;
        });
      }
      sent.push(message);
    });

    const firstRun = hikeAlertService.runAlertJob();
    await Promise.race([started, firstRun]);
    const secondRun = await hikeAlertService.runAlertJob();
    releaseEmail?.();
    const first = await firstRun;

    assert.equal(secondRun, null);
    assert.notEqual(first, null);
    assert.equal(emailsAbout(anna).length, 1);
    assert.equal((await storedAlerts(hikeId)).length, 1);
  });

  // Uses PostgreSQL to verify a failing run commits its alerts, releases the lock, and the next run sends them.
  void it("releases the lock when a run fails, and the next run sends the alerts", async () => {
    const anna = await createHiker();
    const hikeId = await insertHike(anna.id, { minutesLate: 2 * HOUR + 30 });
    const failure = new Error("read failed");
    const findUnsent = mock.method(hikeAlertRepository, "findUnsentAlerts", async () => {
      throw failure;
    });

    await assert.rejects(hikeAlertService.runAlertJob(), failure);
    const [committed] = await storedAlerts(hikeId);
    findUnsent.mock.restore();
    await runJob();
    const [alert] = await storedAlerts(hikeId);

    assert.equal(committed.email_sent_at, null);
    assert.ok(alert.email_sent_at instanceof Date);
    assert.deepEqual(subjectsAbout(anna), [`Missing hiker – ${nameOf(anna)}, 2 h late`]);
  });
});

void describe("current alerts for the staff pop-ups (MH-24)", () => {
  // Uses PostgreSQL to verify only the latest missing alert of a hike is returned, in the api.md shape.
  void it("returns the latest missing alert of each missing hike in the api.md shape", async () => {
    const anna = await createHiker();
    const hikeId = await insertHike(anna.id, {
      minutesLate: 2 * HOUR + 30,
      partySize: 3,
      passagePoints: ["Chiaretto lake", "Viso Mozzo"],
    });
    await runJob();
    await passTime(hikeId, HOUR);
    await runJob();
    const [, latest] = await storedAlerts(hikeId);
    const hike = await storedHike(hikeId);

    const alerts = (await hikeAlertService.getCurrentAlerts()).filter((alert) => alert.hike.id === hikeId);

    assert.deepEqual(alerts, [{
      id: latest.id,
      kind: "missing",
      hoursLate: 3,
      createdAt: latest.created_at.toISOString(),
      hike: {
        id: hikeId,
        destination: "Monviso summit",
        route: "Via the Chiaretto lake",
        passagePoints: ["Chiaretto lake", "Viso Mozzo"],
        departureAt: hike.departure_at.toISOString(),
        expectedReturnAt: hike.expected_return_at.toISOString(),
        partySize: 3,
        hiker: { id: anna.id, firstName: "Anna", lastName: anna.lastName, phone: "3331234567" },
      },
    }]);
  });

  // Uses PostgreSQL to verify a return alert has completedAt and a null hoursLate, replaces the missing one, and is kept for 24 hours.
  void it("returns the return alerts of the last 24 hours instead of the missing ones", async () => {
    const anna = await createHiker();
    const recentId = await insertHike(anna.id, { minutesLate: 3 * HOUR, partySize: 1 });
    const oldId = await insertHike(anna.id, { minutesLate: 40 * HOUR });
    await runJob();
    await completeHike(recentId);
    await completeHike(oldId);
    await runJob();
    await pool.query("UPDATE hike_alert SET created_at = now() - interval '25 hours' WHERE hike_id = $1 AND kind = 'returned'", [oldId]);
    const [, returned] = await storedAlerts(recentId);
    const hike = await storedHike(recentId);

    const alerts = (await hikeAlertService.getCurrentAlerts()).filter((alert) => [recentId, oldId].includes(alert.hike.id));

    assert.deepEqual(alerts, [{
      id: returned.id,
      kind: "returned",
      hoursLate: null,
      createdAt: returned.created_at.toISOString(),
      hike: {
        id: recentId,
        destination: "Monviso summit",
        route: "Via the Chiaretto lake",
        passagePoints: [],
        departureAt: hike.departure_at.toISOString(),
        expectedReturnAt: hike.expected_return_at.toISOString(),
        completedAt: hike.completed_at.toISOString(),
        partySize: 1,
        hiker: { id: anna.id, firstName: "Anna", lastName: anna.lastName, phone: "3331234567" },
      },
    }]);
  });

  // Uses PostgreSQL to verify missing alerts come first by expected return then id, and return alerts follow, newest first.
  void it("orders missing alerts by expected return and id, then return alerts newest first", async () => {
    const anna = await createHiker();
    const earliest = await insertHike(anna.id, { minutesLate: 5 * HOUR });
    const tiedA = await insertHike(anna.id, { minutesLate: 4 * HOUR });
    const tiedB = await insertHike(anna.id, { minutesLate: 4 * HOUR });
    const latest = await insertHike(anna.id, { minutesLate: 3 * HOUR });
    await pool.query("UPDATE hike SET expected_return_at = (SELECT expected_return_at FROM hike WHERE id = $1) WHERE id = $2", [tiedA, tiedB]);
    const olderReturn = await insertHike(anna.id, { minutesLate: 6 * HOUR });
    const newerReturn = await insertHike(anna.id, { minutesLate: 7 * HOUR });
    await runJob();
    await completeHike(olderReturn);
    await completeHike(newerReturn);
    await runJob();
    await pool.query("UPDATE hike_alert SET created_at = now() - interval '2 hours' WHERE hike_id = $1 AND kind = 'returned'", [olderReturn]);
    await pool.query("UPDATE hike_alert SET created_at = now() - interval '1 hour' WHERE hike_id = $1 AND kind = 'returned'", [newerReturn]);
    const tiedOrder = [
      { hikeId: tiedA, alertId: (await storedAlerts(tiedA))[0].id },
      { hikeId: tiedB, alertId: (await storedAlerts(tiedB))[0].id },
    ].sort((a, b) => a.alertId - b.alertId).map((tied) => tied.hikeId);
    const mine = [earliest, tiedA, tiedB, latest, olderReturn, newerReturn];

    const alerts = (await hikeAlertService.getCurrentAlerts()).filter((alert) => mine.includes(alert.hike.id));

    assert.deepEqual(alerts.map((alert) => [alert.kind, alert.hike.id]), [
      ["missing", earliest],
      ["missing", tiedOrder[0]],
      ["missing", tiedOrder[1]],
      ["missing", latest],
      ["returned", newerReturn],
      ["returned", olderReturn],
    ]);
  });
});
