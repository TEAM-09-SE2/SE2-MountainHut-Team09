import { afterEach, describe, it, mock } from "node:test";
import assert from "node:assert/strict";

import hikeAlertRepository from "../../../src/database/hikeAlert.repository.js";
import emailSender from "../../../src/emails/emailSender.js";
import hikeAlertService, { hoursLateLabel } from "../../../src/services/hikeAlert.service.js";
import { visibleText } from "../../helpers/emailText.js";

afterEach(() => {
  mock.reset();
});

const CLIENT = { name: "job client" };
const WARDENS = ["warden.one@example.com", "warden.two@example.com"];

const missingAlert = (overrides = {}) => ({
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
  ...overrides,
});

const returnedAlert = (overrides = {}) => ({
  id: 75,
  kind: "returned",
  hoursLate: null,
  createdAt: "2099-07-01T19:31:05.000Z",
  hike: {
    id: 21,
    destination: "Rifugio Quintino Sella",
    route: "Via the Viso lakes",
    passagePoints: [],
    departureAt: "2099-07-01T05:00:00.000Z",
    expectedReturnAt: "2099-07-01T15:00:00.000Z",
    completedAt: "2099-07-01T19:30:40.000Z",
    partySize: 1,
    hiker: { id: 9, firstName: "Paolo", lastName: "Conti", phone: "3401234567" },
  },
  missingAlertEmailed: true,
  ...overrides,
});

function mockJob({ locked = true, created = { missing: 1, returned: 0 }, unsent = [missingAlert()], wardens = WARDENS } = {}) {
  return {
    lockMock: mock.method(hikeAlertRepository, "withJobLock", async (work) => {
      if (!locked) return false;
      await work(CLIENT);
      return true;
    }),
    createMock: mock.method(hikeAlertRepository, "createDueAlerts", async () => created),
    findUnsentMock: mock.method(hikeAlertRepository, "findUnsentAlerts", async () => unsent),
    wardensMock: mock.method(hikeAlertRepository, "findWardenEmails", async () => wardens),
    markSentMock: mock.method(hikeAlertRepository, "markEmailSent", async () => {}),
    sendMock: mock.method(emailSender, "send", async () => {}),
    consoleErrorMock: mock.method(console, "error", () => {}),
  };
}

const sentMessages = (sendMock) => sendMock.mock.calls.map((call) => call.arguments[0]);

void describe("hoursLateLabel_unit (MH-24)", () => {
  // Verifies the alerts from 2 to 5 hours late show the hours.
  void it("shows the hours from 2 to 5", () => {
    assert.equal(hoursLateLabel(2), "2 h");
    assert.equal(hoursLateLabel(3), "3 h");
    assert.equal(hoursLateLabel(5), "5 h");
  });

  // Verifies the last alert says "at least 6 h", because the hike can be later than that.
  void it("says at least 6 h from the sixth hour on", () => {
    assert.equal(hoursLateLabel(6), "at least 6 h");
    assert.equal(hoursLateLabel(30), "at least 6 h");
  });
});

void describe("runAlertJob_unit (MH-24)", () => {
  // Verifies a run that cannot take the lock does nothing and returns null.
  void it("returns null and does nothing when another run holds the lock", async () => {
    const { createMock, findUnsentMock, sendMock } = mockJob({ locked: false });

    assert.equal(await hikeAlertService.runAlertJob(), null);
    assert.equal(createMock.mock.callCount(), 0);
    assert.equal(findUnsentMock.mock.callCount(), 0);
    assert.equal(sendMock.mock.callCount(), 0);
  });

  // Verifies a run creates the due alerts, then reads the unsent ones on the same locked client.
  void it("creates the due alerts before reading the unsent ones, on the job client", async () => {
    const order = [];
    const { lockMock, createMock, findUnsentMock, wardensMock } = mockJob();
    createMock.mock.mockImplementation(async () => {
      order.push("create");
      return { missing: 1, returned: 0 };
    });
    findUnsentMock.mock.mockImplementation(async () => {
      order.push("findUnsent");
      return [missingAlert()];
    });

    await hikeAlertService.runAlertJob();

    assert.equal(lockMock.mock.callCount(), 1);
    assert.deepEqual(order, ["create", "findUnsent"]);
    assert.deepEqual(createMock.mock.calls[0].arguments, [CLIENT]);
    assert.deepEqual(findUnsentMock.mock.calls[0].arguments, [CLIENT]);
    assert.deepEqual(wardensMock.mock.calls[0].arguments, [CLIENT]);
  });

  // Verifies each unsent alert is one email to all the wardens together, marked as sent on the job client.
  void it("sends one email per alert to all the wardens together and marks each one as sent", async () => {
    const { markSentMock, sendMock } = mockJob({
      created: { missing: 1, returned: 1 },
      unsent: [missingAlert(), returnedAlert()],
    });

    const result = await hikeAlertService.runAlertJob();
    const messages = sentMessages(sendMock);

    assert.deepEqual(result, { created: { missing: 1, returned: 1 }, emailsToSend: 2, emailsSent: 2 });
    assert.equal(messages.length, 2);
    for (const message of messages) {
      assert.deepEqual(message.to, WARDENS);
      assert.deepEqual(Object.keys(message).sort((a, b) => a.localeCompare(b)), ["html", "subject", "text", "to"]);
    }
    assert.deepEqual(markSentMock.mock.calls.map((call) => call.arguments), [[73, CLIENT], [75, CLIENT]]);
  });

  // Verifies a run with nothing to send neither reads the wardens nor sends an email.
  void it("reads no wardens and sends nothing when every alert has been sent", async () => {
    const { wardensMock, sendMock, markSentMock } = mockJob({ created: { missing: 0, returned: 0 }, unsent: [] });

    const result = await hikeAlertService.runAlertJob();

    assert.deepEqual(result, { created: { missing: 0, returned: 0 }, emailsToSend: 0, emailsSent: 0 });
    assert.equal(wardensMock.mock.callCount(), 0);
    assert.equal(sendMock.mock.callCount(), 0);
    assert.equal(markSentMock.mock.callCount(), 0);
  });

  // Verifies that without wardens nothing is sent or marked, so the alerts are tried again at the next run.
  void it("sends nothing and marks nothing when there is no warden", async () => {
    const { sendMock, markSentMock } = mockJob({ wardens: [] });

    const result = await hikeAlertService.runAlertJob();

    assert.deepEqual(result, { created: { missing: 1, returned: 0 }, emailsToSend: 1, emailsSent: 0 });
    assert.equal(sendMock.mock.callCount(), 0);
    assert.equal(markSentMock.mock.callCount(), 0);
  });

  // Verifies a failed email is logged and not marked as sent, and the other alerts are still sent.
  void it("logs a failed email, leaves it unsent and goes on with the next alerts", async () => {
    const failure = new Error("SMTP down");
    const { sendMock, markSentMock, consoleErrorMock } = mockJob({
      unsent: [missingAlert(), missingAlert({ id: 74, hoursLate: 2 }), returnedAlert()],
    });
    sendMock.mock.mockImplementationOnce(async () => {
      throw failure;
    });

    const result = await hikeAlertService.runAlertJob();

    assert.deepEqual(result, { created: { missing: 1, returned: 0 }, emailsToSend: 3, emailsSent: 2 });
    assert.equal(sendMock.mock.callCount(), 3);
    assert.deepEqual(markSentMock.mock.calls.map((call) => call.arguments[0]), [74, 75]);
    assert.deepEqual(consoleErrorMock.mock.calls[0].arguments, ["Email for hike alert 73 not sent:", failure]);
  });

  // Verifies an email that was sent but could not be marked is still counted as sent and only logged.
  void it("counts the email as sent and logs when email_sent_at cannot be saved", async () => {
    const failure = new Error("connection lost");
    const { markSentMock, sendMock, consoleErrorMock } = mockJob({ unsent: [missingAlert(), returnedAlert()] });
    markSentMock.mock.mockImplementationOnce(async () => {
      throw failure;
    });

    const result = await hikeAlertService.runAlertJob();

    assert.equal(result.emailsSent, 2);
    assert.equal(sendMock.mock.callCount(), 2);
    assert.equal(markSentMock.mock.callCount(), 2);
    assert.deepEqual(consoleErrorMock.mock.calls[0].arguments, [
      "Email for hike alert 73 sent, but email_sent_at not saved:",
      failure,
    ]);
  });

  // Verifies an alert whose email cannot be built is logged and left unsent, like an SMTP failure.
  void it("leaves unsent an alert whose email cannot be built", async () => {
    const broken = missingAlert({ hike: { ...missingAlert().hike, route: "" } });
    const { sendMock, markSentMock, consoleErrorMock } = mockJob({ unsent: [broken] });

    const result = await hikeAlertService.runAlertJob();

    assert.equal(result.emailsSent, 0);
    assert.equal(sendMock.mock.callCount(), 0);
    assert.equal(markSentMock.mock.callCount(), 0);
    assert.match(consoleErrorMock.mock.calls[0].arguments[1].message, /Missing required missing hiker email fields: route/);
  });

  // Verifies a failure while creating or reading the alerts reaches the caller, so the job logs it.
  void it("rejects when the alerts cannot be created or read", async () => {
    const failure = new Error("database down");
    const { createMock, sendMock } = mockJob();
    createMock.mock.mockImplementation(async () => {
      throw failure;
    });

    await assert.rejects(hikeAlertService.runAlertJob(), failure);
    assert.equal(sendMock.mock.callCount(), 0);
  });
});

void describe("runAlertJob_unit missing email (MH-24)", () => {
  // Verifies the subject follows api.md: Missing hiker – <first name> <last name>, <hoursLate> h late.
  void it("uses the subject Missing hiker – <name>, <hours> h late", async () => {
    const { sendMock } = mockJob();

    await hikeAlertService.runAlertJob();

    assert.equal(sentMessages(sendMock)[0].subject, "Missing hiker – Anna Neri, 3 h late");
  });

  // Verifies the last alert says "at least 6 h late" in the subject and in the email.
  void it("says at least 6 h late for the last alert", async () => {
    const { sendMock } = mockJob({ unsent: [missingAlert({ hoursLate: 6 })] });

    await hikeAlertService.runAlertJob();
    const [message] = sentMessages(sendMock);

    assert.equal(message.subject, "Missing hiker – Anna Neri, at least 6 h late");
    assert.match(visibleText(message.html), /Missing hiker · at least 6 h late/);
  });

  // Verifies the email carries the hiker, phone, party, hike and times in hut local time (winter, UTC+1).
  void it("shows the details of the hike with the times in hut local time", async () => {
    const { sendMock } = mockJob();

    await hikeAlertService.runAlertJob();
    const [message] = sentMessages(sendMock);
    const text = visibleText(message.html);

    assert.match(text, /Hiker Anna Neri · Phone 3331234567 /);
    assert.match(text, /Party 3 people /);
    assert.match(text, /Destination Monviso summit /);
    assert.match(text, /Route Via the Chiaretto lake /);
    assert.match(text, /Passage points Chiaretto lake → Viso Mozzo /);
    assert.match(text, /Departure Sunday, 1 November 2099 at 07:00 /);
    assert.match(text, /Expected return Sunday, 1 November 2099 at 17:00 /);
    assert.match(message.text, /Sunday, 1 November 2099 at 17:00/);
    assert.doesNotMatch(message.text, /<[a-z]/i);
  });

  // Verifies summer times are shown in hut local time too (UTC+2).
  void it("shows summer times in hut local time", async () => {
    const summer = missingAlert();
    summer.hike = { ...summer.hike, departureAt: "2099-07-01T05:00:00.000Z", expectedReturnAt: "2099-07-01T15:00:00.000Z" };
    const { sendMock } = mockJob({ unsent: [summer] });

    await hikeAlertService.runAlertJob();
    const text = visibleText(sentMessages(sendMock)[0].html);

    assert.match(text, /Departure Wednesday, 1 July 2099 at 07:00 /);
    assert.match(text, /Expected return Wednesday, 1 July 2099 at 17:00 /);
  });

  // Verifies a hike without phone, party size or passage points still gets its email.
  void it("emails a hike without phone, party size or passage points", async () => {
    const bare = missingAlert();
    bare.hike = { ...bare.hike, partySize: null, passagePoints: [], hiker: { ...bare.hike.hiker, phone: null } };
    const { sendMock } = mockJob({ unsent: [bare] });

    await hikeAlertService.runAlertJob();
    const text = visibleText(sentMessages(sendMock)[0].html);

    assert.match(text, /Phone not given/);
    assert.match(text, /Party size not given/);
    assert.match(text, /No passage points/);
  });
});

void describe("runAlertJob_unit return email (MH-24)", () => {
  // Verifies the subject follows api.md: Hiker returned – <first name> <last name>.
  void it("uses the subject Hiker returned – <name>", async () => {
    const { sendMock } = mockJob({ unsent: [returnedAlert()] });

    await hikeAlertService.runAlertJob();

    assert.equal(sentMessages(sendMock)[0].subject, "Hiker returned – Paolo Conti");
  });

  // Verifies the return email shows the hike, the expected return and the completion time in hut local time.
  void it("shows the hike, the expected return and the completion time in hut local time", async () => {
    const { sendMock } = mockJob({ unsent: [returnedAlert()] });

    await hikeAlertService.runAlertJob();
    const [message] = sentMessages(sendMock);
    const text = visibleText(message.html);

    assert.match(text, /Paolo Conti is back: no follow-up action is required/);
    assert.match(text, /Destination Rifugio Quintino Sella /);
    assert.match(text, /Route Via the Viso lakes /);
    assert.match(text, /Expected return Wednesday, 1 July 2099 at 17:00 /);
    assert.match(text, /Completed at Wednesday, 1 July 2099 at 21:30 /);
    assert.doesNotMatch(text, /may not have reached you/);
    assert.match(message.text, /Wednesday, 1 July 2099 at 21:30/);
  });

  // Verifies the return email warns the wardens when none of the missing alerts reached them by email.
  void it("warns that earlier alerts may not have arrived when none was emailed", async () => {
    const { sendMock } = mockJob({ unsent: [returnedAlert({ missingAlertEmailed: false })] });

    await hikeAlertService.runAlertJob();

    assert.match(visibleText(sentMessages(sendMock)[0].html), /Earlier alerts about this hike may not have reached you by email: check the app\./);
  });
});

void describe("runAlertJob_unit active hikes link (MH-24)", () => {
  const originalClientUrl = process.env.CLIENT_URL;

  afterEach(() => {
    if (originalClientUrl === undefined) delete process.env.CLIENT_URL;
    else process.env.CLIENT_URL = originalClientUrl;
  });

  // Verifies the missing email links to the active hikes page under CLIENT_URL, with or without a trailing slash.
  void it("links the missing email to the active hikes page under CLIENT_URL", async () => {
    for (const [clientUrl, link] of [
      ["https://hut.example.com", "https://hut.example.com/staff/hikes"],
      ["https://hut.example.com/", "https://hut.example.com/staff/hikes"],
      ["https://hut.example.com/app", "https://hut.example.com/app/staff/hikes"],
    ]) {
      process.env.CLIENT_URL = clientUrl;
      const { sendMock } = mockJob();

      await hikeAlertService.runAlertJob();
      const [message] = sentMessages(sendMock);

      assert.ok(message.html.includes(`href="${link}"`), `no link to ${link}`);
      assert.match(visibleText(message.html), /Open active hikes/);
      mock.reset();
    }
  });

  // Verifies the missing email is still sent without CLIENT_URL, only without the link.
  void it("sends the missing email without the link when CLIENT_URL is not set", async () => {
    delete process.env.CLIENT_URL;
    const { sendMock, markSentMock } = mockJob();

    await hikeAlertService.runAlertJob();
    const [message] = sentMessages(sendMock);

    assert.doesNotMatch(visibleText(message.html), /Open active hikes/);
    assert.doesNotMatch(message.html, /staff\/hikes/);
    assert.equal(markSentMock.mock.callCount(), 1);
  });

  // Verifies the return email has no link, since no follow-up action is required.
  void it("does not link the return email", async () => {
    process.env.CLIENT_URL = "https://hut.example.com";
    const { sendMock } = mockJob({ unsent: [returnedAlert()] });

    await hikeAlertService.runAlertJob();

    assert.doesNotMatch(sentMessages(sendMock)[0].html, /Open active hikes|staff\/hikes/);
  });
});

void describe("getCurrentAlerts_unit (MH-24)", () => {
  // Verifies the pop-up alerts are returned as the repository gives them.
  void it("returns the current alerts of the repository", async () => {
    const alerts = [missingAlert(), returnedAlert()];
    const findMock = mock.method(hikeAlertRepository, "findCurrentAlerts", async () => alerts);

    assert.deepEqual(await hikeAlertService.getCurrentAlerts(), alerts);
    assert.equal(findMock.mock.callCount(), 1);
  });

  // Verifies a repository failure reaches the controller.
  void it("rejects when the alerts cannot be read", async () => {
    const failure = new Error("database down");
    mock.method(hikeAlertRepository, "findCurrentAlerts", async () => {
      throw failure;
    });

    await assert.rejects(hikeAlertService.getCurrentAlerts(), failure);
  });
});
