import { after, afterEach, before, beforeEach, describe, it, mock } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import net from "node:net";

import app from "../../src/app.js";
import pool from "../../src/database/connection.js";
import hikeAlertService from "../../src/services/hikeAlert.service.js";

import { visibleText } from "../helpers/emailText.js";
import { createSmtpCapture } from "../helpers/smtpCapture.js";
import { apiBaseUrl, closeHttpServer, listen, loginCookie, restoreEnv, saveEnv } from "../helpers/e2eServer.js";
import { completeHike, insertUser, lockAlertTests, purgeAlertTestUsers, storedAlerts } from "../helpers/hikeAlertData.js";

const TEST_EMAIL_PATTERN = "hike-alert-e2e-%";
const PASSWORD = "password123";
const MAIL_FROM = "Mountain Hut <noreply@mountainhut.local>";
const JWT_SECRET = "hike-alert-e2e-test-secret";
const HOUR = 60;
const DAY_MS = 24 * 60 * 60 * 1000;
const originalEnv = saveEnv();
const server = app.listen(0, "127.0.0.1");
const { server: smtpServer, inbox } = createSmtpCapture();
const hutTimeFormat = new Intl.DateTimeFormat("en-GB", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Europe/Rome",
});
let baseUrl;
let smtpPort;
let unlockAlertTests;
let wardens;
let giulia;
let hikerCount = 0;
let nextStartDay = 30;

const testEmail = () => `hike-alert-e2e-${randomUUID()}@example.com`;

async function createUser(role, firstName, lastName, extra = {}) {
  const user = await insertUser({ email: testEmail(), password: PASSWORD, firstName, lastName, role, ...extra });
  return { ...user, cookie: await loginCookie(baseUrl, user.email, PASSWORD) };
}

async function createHiker() {
  hikerCount += 1;
  return createUser("hiker", "Paolo", `Conti${hikerCount}`, { phone: "3401234567" });
}

async function request(method, path, user, body) {
  const headers = {};
  if (user) headers.cookie = user.cookie;
  if (body !== undefined) headers["content-type"] = "application/json";
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  assert.match(response.headers.get("content-type"), /^application\/json/);
  return { status: response.status, body: await response.json() };
}

const getAlerts = (user) => request("GET", "/staff/hike-alerts", user);
const alertsOfHike = async (user, hikeId) => (await getAlerts(user)).body.filter((alert) => alert.hike.id === hikeId);

// The hiker registers the hike through the API, then it is moved back in time so that its
// expected return was `minutesLate` minutes ago (an hour cannot be waited for in a test).
async function registerLateHike(hiker, minutesLate, { partySize = null } = {}) {
  const departure = Date.now() + nextStartDay * DAY_MS;
  nextStartDay += 1;
  const registered = await request("POST", "/hikes", hiker, {
    destination: "Monviso summit",
    route: "Via the Chiaretto lake",
    passagePoints: ["Chiaretto lake", "Viso Mozzo"],
    departureAt: new Date(departure).toISOString(),
    expectedReturnAt: new Date(departure + 8 * HOUR * 60 * 1000).toISOString(),
  });
  assert.equal(registered.status, 201);
  await pool.query(
    `UPDATE hike
     SET departure_at = now() - make_interval(mins => $2 + 480),
         expected_return_at = now() - make_interval(mins => $2),
         party_size = $3
     WHERE id = $1`,
    [registered.body.id, minutesLate, partySize],
  );
  return registered.body.id;
}

async function passTime(hikeId, minutes) {
  await pool.query(
    "UPDATE hike SET departure_at = departure_at - make_interval(mins => $2), expected_return_at = expected_return_at - make_interval(mins => $2) WHERE id = $1",
    [hikeId, minutes],
  );
}

async function storedHike(hikeId) {
  const { rows: [hike] } = await pool.query("SELECT * FROM hike WHERE id = $1", [hikeId]);
  return hike;
}

const nameOf = (hiker) => `${hiker.firstName} ${hiker.lastName}`;
// The capture keeps the folding space between two encoded words of a long subject, so spaces are collapsed.
const subjectOf = (email) => email.headers.subject.replace(/\s+/g, " ");
const emailsAbout = (hiker) =>
  inbox.filter((email) =>
    subjectOf(email) === `Hiker returned – ${nameOf(hiker)}` || subjectOf(email).startsWith(`Missing hiker – ${nameOf(hiker)},`));
const subjectsAbout = (hiker) => emailsAbout(hiker).map(subjectOf);

async function runJob() {
  const result = await hikeAlertService.runAlertJob();
  assert.notEqual(result, null, "the alert job was skipped");
  return result;
}

const stopSmtp = () => new Promise((resolve) => smtpServer.close(resolve));
const startSmtp = () => listen(smtpServer, smtpPort);

function assertSentToWardensOnly(email, hiker) {
  for (const warden of wardens) assert.ok(email.to.includes(warden.email), `${warden.email} did not get the email`);
  assert.ok(!email.to.includes(hiker.email));
  assert.ok(!email.to.includes(giulia.email));
  assert.equal(email.from, "noreply@mountainhut.local");
}

before(async () => {
  baseUrl = await apiBaseUrl(server);
  smtpPort = await listen(smtpServer);
  Object.assign(process.env, { JWT_SECRET, SMTP_HOST: "127.0.0.1", SMTP_PORT: String(smtpPort), SMTP_SECURE: "false", SMTP_USER: "", SMTP_PASSWORD: "", MAIL_FROM });

  unlockAlertTests = await lockAlertTests();
  await purgeAlertTestUsers(TEST_EMAIL_PATTERN);
  wardens = [
    await createUser("warden", "Marco", "Rossi"),
    await createUser("warden", "Lucia", "Verdi"),
  ];
  giulia = await createUser("employee", "Giulia", "Bianchi");
});

beforeEach(() => {
  mock.method(console, "error", () => {});
});

afterEach(async () => {
  mock.reset();
  if (!smtpServer.listening) await startSmtp();
});

after(async () => {
  try {
    await purgeAlertTestUsers(TEST_EMAIL_PATTERN);
    await unlockAlertTests();
  } finally {
    await closeHttpServer(server);
    await stopSmtp();
    await pool.end();
    restoreEnv(originalEnv);
  }
});

void describe("missing hiker alerts end-to-end (MH-24)", () => {
  // Verifies a hike 2 hours past its expected return makes one email to all the wardens and a pop-up alert for every staff member.
  void it("alerts the wardens by email and the staff by pop-up when a hiker is 2 hours late", async () => {
    const paolo = await createHiker();
    const hikeId = await registerLateHike(paolo, 2 * HOUR + 10, { partySize: 3 });
    const hike = await storedHike(hikeId);

    await runJob();
    const emails = emailsAbout(paolo);
    const text = visibleText(emails[0].html);
    const forEmployee = await alertsOfHike(giulia, hikeId);
    const forWarden = await alertsOfHike(wardens[0], hikeId);
    const [stored] = await storedAlerts(hikeId);

    assert.equal(emails.length, 1);
    assert.equal(subjectOf(emails[0]), `Missing hiker – ${nameOf(paolo)}, 2 h late`);
    assertSentToWardensOnly(emails[0], paolo);
    assert.match(text, new RegExp(`Hiker ${nameOf(paolo)} · Phone 3401234567 `));
    assert.match(text, /Party 3 people /);
    assert.match(text, /Destination Monviso summit Route Via the Chiaretto lake Passage points Chiaretto lake → Viso Mozzo /);
    assert.ok(text.includes(`Departure ${hutTimeFormat.format(hike.departure_at)} `));
    assert.ok(text.includes(`Expected return ${hutTimeFormat.format(hike.expected_return_at)} `));
    assert.ok(emails[0].text.includes(`Expected return`));
    assert.deepEqual(forEmployee, [{
      id: stored.id,
      kind: "missing",
      hoursLate: 2,
      createdAt: stored.created_at.toISOString(),
      hike: {
        id: hikeId,
        destination: "Monviso summit",
        route: "Via the Chiaretto lake",
        passagePoints: ["Chiaretto lake", "Viso Mozzo"],
        departureAt: hike.departure_at.toISOString(),
        expectedReturnAt: hike.expected_return_at.toISOString(),
        partySize: 3,
        hiker: { id: paolo.id, firstName: "Paolo", lastName: paolo.lastName, phone: "3401234567" },
      },
    }]);
    assert.deepEqual(forWarden, forEmployee);
  });

  // Verifies a hike less than 2 hours past its expected return is not alerted yet.
  void it("does not alert a hike that is less than 2 hours late", async () => {
    const paolo = await createHiker();
    const hikeId = await registerLateHike(paolo, 2 * HOUR - 1);

    await runJob();

    assert.deepEqual(emailsAbout(paolo), []);
    assert.deepEqual(await alertsOfHike(giulia, hikeId), []);
  });

  // Verifies each following hour brings a new email and a new pop-up alert, and the pop-up list keeps only the newest.
  void it("sends a new alert every hour and lists only the newest one", async () => {
    const paolo = await createHiker();
    const hikeId = await registerLateHike(paolo, 2 * HOUR + 10);
    await runJob();
    const [first] = await alertsOfHike(giulia, hikeId);

    await passTime(hikeId, HOUR);
    await runJob();
    await runJob();
    const listed = await alertsOfHike(giulia, hikeId);

    assert.deepEqual(subjectsAbout(paolo), [
      `Missing hiker – ${nameOf(paolo)}, 2 h late`,
      `Missing hiker – ${nameOf(paolo)}, 3 h late`,
    ]);
    assert.equal(listed.length, 1);
    assert.equal(listed[0].hoursLate, 3);
    assert.notEqual(listed[0].id, first.id);
  });

  // Verifies the last alert says at least 6 h late and no alert follows it, while the hike stays in the pop-up list.
  void it("says at least 6 h late for the last alert and then stops alerting", async () => {
    const paolo = await createHiker();
    const hikeId = await registerLateHike(paolo, 6 * HOUR + 10);
    await runJob();

    await passTime(hikeId, 3 * HOUR);
    await runJob();
    const listed = await alertsOfHike(giulia, hikeId);

    assert.deepEqual(subjectsAbout(paolo), [`Missing hiker – ${nameOf(paolo)}, at least 6 h late`]);
    assert.match(visibleText(emailsAbout(paolo)[0].html), /Missing hiker · at least 6 h late/);
    assert.equal(listed.length, 1);
    assert.equal(listed[0].hoursLate, 6);
  });

  // Verifies the pop-up alert is there while the email server is down, and the email is sent once it is back.
  void it("shows the pop-up while the email server is down and sends the email when it is back", async () => {
    const paolo = await createHiker();
    const hikeId = await registerLateHike(paolo, 2 * HOUR + 10);
    await stopSmtp();

    const failedRun = await runJob();
    const listed = await alertsOfHike(giulia, hikeId);
    const [unsent] = await storedAlerts(hikeId);
    await startSmtp();
    await runJob();
    await runJob();

    assert.equal(failedRun.emailsSent, 0);
    assert.equal(listed.length, 1);
    assert.equal(listed[0].hoursLate, 2);
    assert.equal(unsent.email_sent_at, null);
    assert.deepEqual(subjectsAbout(paolo), [`Missing hiker – ${nameOf(paolo)}, 2 h late`]);
  });
});

void describe("hiker returned alerts end-to-end (MH-24)", () => {
  // Verifies a missing hiker who completes the hike makes one return email to the wardens and replaces the missing pop-up with a return one.
  void it("tells the wardens and the staff that a missing hiker is back", async () => {
    const paolo = await createHiker();
    const hikeId = await registerLateHike(paolo, 2 * HOUR + 30, { partySize: 2 });
    await runJob();

    await completeHike(hikeId);
    await runJob();
    await runJob();
    const hike = await storedHike(hikeId);
    const [, returned] = await storedAlerts(hikeId);
    const listed = await alertsOfHike(wardens[1], hikeId);
    const returnEmail = emailsAbout(paolo)[1];
    const text = visibleText(returnEmail.html);

    assert.deepEqual(subjectsAbout(paolo), [
      `Missing hiker – ${nameOf(paolo)}, 2 h late`,
      `Hiker returned – ${nameOf(paolo)}`,
    ]);
    assertSentToWardensOnly(returnEmail, paolo);
    assert.match(text, new RegExp(`${nameOf(paolo)} is back: no follow-up action is required`));
    assert.ok(text.includes(`Completed at ${hutTimeFormat.format(hike.completed_at)} `));
    assert.doesNotMatch(text, /may not have reached you/);
    assert.deepEqual(listed, [{
      id: returned.id,
      kind: "returned",
      hoursLate: null,
      createdAt: returned.created_at.toISOString(),
      hike: {
        id: hikeId,
        destination: "Monviso summit",
        route: "Via the Chiaretto lake",
        passagePoints: ["Chiaretto lake", "Viso Mozzo"],
        departureAt: hike.departure_at.toISOString(),
        expectedReturnAt: hike.expected_return_at.toISOString(),
        completedAt: hike.completed_at.toISOString(),
        partySize: 2,
        hiker: { id: paolo.id, firstName: "Paolo", lastName: paolo.lastName, phone: "3401234567" },
      },
    }]);
  });

  // Verifies the return email warns the wardens when the missing alert never reached them, and the stale missing email is not sent.
  void it("warns in the return email when no missing alert reached the wardens", async () => {
    const paolo = await createHiker();
    const hikeId = await registerLateHike(paolo, 3 * HOUR);
    await stopSmtp();
    await runJob();
    await startSmtp();

    await completeHike(hikeId);
    await runJob();
    const emails = emailsAbout(paolo);

    assert.deepEqual(emails.map(subjectOf), [`Hiker returned – ${nameOf(paolo)}`]);
    assert.match(visibleText(emails[0].html), /Earlier alerts about this hike may not have reached you by email: check the app\./);
    assert.match(emails[0].text, /Earlier alerts about this hike may not have reached you by email/);
  });

  // Verifies a hike completed before it was missing never alerts anyone.
  void it("does not alert anyone about a hike completed before it was missing", async () => {
    const paolo = await createHiker();
    const hikeId = await registerLateHike(paolo, HOUR);
    await completeHike(hikeId);

    await passTime(hikeId, 4 * HOUR);
    await runJob();

    assert.deepEqual(emailsAbout(paolo), []);
    assert.deepEqual(await alertsOfHike(giulia, hikeId), []);
  });
});

void describe("GET /api/v1/staff/hike-alerts access end-to-end (MH-24)", () => {
  // Verifies only logged-in staff who changed their temporary password can read the alerts.
  void it("refuses visitors, hikers and staff with a temporary password", async () => {
    const paolo = await createHiker();
    const temporary = await createUser("employee", "Sara", "Galli", { mustChangePassword: true });

    const visitor = await getAlerts(null);
    const hiker = await getAlerts(paolo);
    const mustChange = await getAlerts(temporary);

    assert.equal(visitor.status, 401);
    assert.equal(visitor.body.error, "NOT_AUTHENTICATED");
    assert.equal(hiker.status, 403);
    assert.equal(hiker.body.error, "FORBIDDEN_ROLE");
    assert.equal(mustChange.status, 403);
    assert.equal(mustChange.body.error, "PASSWORD_CHANGE_REQUIRED");
  });
});

async function freePort() {
  const probe = net.createServer();
  const port = await listen(probe);
  await new Promise((resolve) => probe.close(resolve));
  return port;
}

// Starts src/server.js in its own process and resolves once it prints that it is ready.
function startServerProcess(port) {
  const child = spawn(process.execPath, ["--import", "tsx", "src/server.js"], {
    cwd: new URL("../../", import.meta.url),
    env: { ...process.env, PORT: String(port), HOST: "127.0.0.1", NODE_ENV: "test" },
    stdio: ["ignore", "pipe", "pipe"],
  });
  const ready = new Promise((resolve, reject) => {
    let output = "";
    const timer = setTimeout(() => reject(new Error(`server not ready:\n${output}`)), 20_000);
    const collect = (chunk) => {
      output += chunk;
      if (output.includes("READY")) {
        clearTimeout(timer);
        resolve();
      }
    };
    child.stdout.on("data", collect);
    child.stderr.on("data", collect);
    child.once("exit", (code) => {
      clearTimeout(timer);
      reject(new Error(`server exited with ${code}:\n${output}`));
    });
  });
  return { child, ready };
}

async function stopServerProcess(child) {
  if (child.exitCode !== null || child.signalCode !== null) return;
  await new Promise((resolve) => {
    child.once("exit", resolve);
    child.kill("SIGTERM");
  });
}

async function waitForEmails(hiker, count) {
  for (let attempt = 0; attempt < 200 && emailsAbout(hiker).length < count; attempt += 1) {
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  return emailsAbout(hiker);
}

void describe("alert job in the API server process end-to-end (MH-24)", () => {
  // Verifies that starting the server after a downtime sends at once a single alert, the one due now, as the professor allowed in #52.
  void it("sends one alert, the one due now, as soon as the server starts after a downtime", async () => {
    const paolo = await createHiker();
    const hikeId = await registerLateHike(paolo, 4 * HOUR + 30);
    const port = await freePort();
    const { child, ready } = startServerProcess(port);
    try {
      await ready;
      const emails = await waitForEmails(paolo, 1);
      const cookie = await loginCookie(`http://127.0.0.1:${port}/api/v1`, giulia.email, PASSWORD);
      const response = await fetch(`http://127.0.0.1:${port}/api/v1/staff/hike-alerts`, { headers: { cookie } });
      const listed = (await response.json()).filter((alert) => alert.hike.id === hikeId);

      assert.deepEqual(emails.map(subjectOf), [`Missing hiker – ${nameOf(paolo)}, 4 h late`]);
      assertSentToWardensOnly(emails[0], paolo);
      assert.deepEqual((await storedAlerts(hikeId)).map((alert) => alert.hours_late), [4]);
      assert.equal(response.status, 200);
      assert.equal(listed.length, 1);
      assert.equal(listed[0].hoursLate, 4);
    } finally {
      await stopServerProcess(child);
    }
  });
});
