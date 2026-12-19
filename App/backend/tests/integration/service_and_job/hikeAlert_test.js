import { afterEach, beforeEach, describe, it, mock } from "node:test";
import assert from "node:assert/strict";

import hikeAlertRepository from "../../../src/database/hikeAlert.repository.js";
import emailSender from "../../../src/emails/emailSender.js";
import { startHikeAlertJob } from "../../../src/jobs/hikeAlertJob.js";
import { visibleText } from "../../helpers/emailText.js";

const MINUTE = 60 * 1000;
const CLIENT = { name: "job client" };
const WARDENS = ["warden.one@example.com", "warden.two@example.com"];
let stopJob;
let repository;
let sendMock;
let consoleErrorMock;

const missingAlert = {
  id: 73,
  kind: "missing",
  hoursLate: 2,
  createdAt: "2099-11-01T18:00:20.000Z",
  hike: {
    id: 18,
    destination: "Monviso summit",
    route: "Via the Chiaretto lake",
    passagePoints: ["Chiaretto lake"],
    departureAt: "2099-11-01T06:00:00.000Z",
    expectedReturnAt: "2099-11-01T16:00:00.000Z",
    partySize: 2,
    hiker: { id: 4, firstName: "Anna", lastName: "Neri", phone: "3331234567" },
  },
};

// Unsent alerts kept like the database would: an alert leaves the list once it is marked as sent.
function mockRepository({ unsent = [missingAlert], locked = () => true } = {}) {
  let pending = [...unsent];
  return {
    lockMock: mock.method(hikeAlertRepository, "withJobLock", async (work) => {
      if (!locked()) return false;
      await work(CLIENT);
      return true;
    }),
    createMock: mock.method(hikeAlertRepository, "createDueAlerts", async () => ({ missing: 0, returned: 0 })),
    findUnsentMock: mock.method(hikeAlertRepository, "findUnsentAlerts", async () => pending),
    wardensMock: mock.method(hikeAlertRepository, "findWardenEmails", async () => WARDENS),
    markSentMock: mock.method(hikeAlertRepository, "markEmailSent", async (id) => {
      pending = pending.filter((alert) => alert.id !== id);
    }),
  };
}

// Each run renders the email with React Email, which takes real time (the first render also loads
// the templates), so the wait has a time limit instead of a fixed number of event-loop turns.
// Only setInterval is mocked, so setTimeout and Date are real here.
const WAIT_LIMIT = 5000;

async function waitFor(condition) {
  const deadline = Date.now() + WAIT_LIMIT;
  while (!condition() && Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
  assert.ok(condition(), "the alert job did not get there");
}

async function settle() {
  for (let attempt = 0; attempt < 50; attempt += 1) {
    await new Promise((resolve) => setImmediate(resolve));
  }
}

const runs = () => repository.findUnsentMock.mock.callCount();

beforeEach(() => {
  mock.timers.enable({ apis: ["setInterval"] });
  sendMock = mock.method(emailSender, "send", async () => {});
  consoleErrorMock = mock.method(console, "error", () => {});
});

afterEach(() => {
  stopJob?.();
  stopJob = undefined;
  mock.timers.reset();
  mock.reset();
});

void describe("hike alert job and service (MH-24)", () => {
  // Verifies the job's first run at start creates the alerts and emails the unsent one to the wardens, then marks it as sent.
  void it("creates and emails the due alerts at start, without waiting a minute", async () => {
    repository = mockRepository();

    stopJob = startHikeAlertJob();
    await waitFor(() => repository.markSentMock.mock.callCount() === 1);

    const [message] = sendMock.mock.calls.map((call) => call.arguments[0]);
    assert.equal(repository.createMock.mock.callCount(), 1);
    assert.deepEqual(repository.createMock.mock.calls[0].arguments, [CLIENT]);
    assert.deepEqual(message.to, WARDENS);
    assert.equal(message.subject, "Missing hiker – Anna Neri, 2 h late");
    assert.match(visibleText(message.html), /Party 2 people/);
    assert.deepEqual(repository.markSentMock.mock.calls[0].arguments, [73, CLIENT]);
  });

  // Verifies the job runs the service again every minute, and an alert already sent is not sent again.
  void it("runs again every minute and does not send an alert twice", async () => {
    repository = mockRepository();
    stopJob = startHikeAlertJob();
    await waitFor(() => runs() === 1 && repository.markSentMock.mock.callCount() === 1);

    mock.timers.tick(MINUTE - 1);
    await settle();
    assert.equal(runs(), 1);
    mock.timers.tick(1);
    await waitFor(() => runs() === 2);
    mock.timers.tick(MINUTE);
    await waitFor(() => runs() === 3);

    assert.equal(repository.createMock.mock.callCount(), 3);
    assert.equal(sendMock.mock.callCount(), 1);
  });

  // Verifies a failed email is retried at the next minute and marked as sent only then.
  void it("retries a failed email at the next minute", async () => {
    repository = mockRepository();
    sendMock.mock.mockImplementationOnce(async () => {
      throw new Error("SMTP down");
    });
    stopJob = startHikeAlertJob();
    await waitFor(() => sendMock.mock.callCount() === 1 && runs() === 1);
    await waitFor(() => consoleErrorMock.mock.callCount() === 1);
    assert.equal(repository.markSentMock.mock.callCount(), 0);

    mock.timers.tick(MINUTE);
    await waitFor(() => repository.markSentMock.mock.callCount() === 1);

    assert.equal(sendMock.mock.callCount(), 2);
    assert.match(consoleErrorMock.mock.calls[0].arguments[0], /Email for hike alert 73 not sent/);
  });

  // Verifies a run that fails in the service is logged by the job, and the next minute runs again.
  void it("logs a failed run and tries again at the next minute", async () => {
    repository = mockRepository();
    const failure = new Error("database down");
    repository.createMock.mock.mockImplementationOnce(async () => {
      throw failure;
    });
    stopJob = startHikeAlertJob();
    await waitFor(() => consoleErrorMock.mock.callCount() === 1);

    assert.deepEqual(consoleErrorMock.mock.calls[0].arguments, ["Hike alert job failed:", failure]);
    assert.equal(sendMock.mock.callCount(), 0);
    mock.timers.tick(MINUTE);
    await waitFor(() => repository.markSentMock.mock.callCount() === 1);
    assert.equal(sendMock.mock.callCount(), 1);
  });

  // Verifies a run skipped because another run holds the lock sends nothing, and the next minute sends the alert.
  void it("sends nothing while another run holds the lock, and sends at the next minute", async () => {
    let lockFree = false;
    repository = mockRepository({ locked: () => lockFree });
    stopJob = startHikeAlertJob();
    await waitFor(() => repository.lockMock.mock.callCount() === 1);
    await settle();

    assert.equal(runs(), 0);
    assert.equal(sendMock.mock.callCount(), 0);
    lockFree = true;
    mock.timers.tick(MINUTE);
    await waitFor(() => repository.markSentMock.mock.callCount() === 1);
    assert.equal(sendMock.mock.callCount(), 1);
  });

  // Verifies the job no longer runs once stopped.
  void it("does not run any more once stopped", async () => {
    repository = mockRepository({ unsent: [] });
    stopJob = startHikeAlertJob();
    await waitFor(() => runs() === 1);

    stopJob();
    mock.timers.tick(10 * MINUTE);
    await settle();

    assert.equal(runs(), 1);
  });
});
