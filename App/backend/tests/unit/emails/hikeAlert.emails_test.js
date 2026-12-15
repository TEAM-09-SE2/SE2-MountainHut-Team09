import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { render } from "react-email";

import { HikerReturnedEmail, MissingHikerEmail } from "../../../src/emails/hikeAlertEmails.jsx";
import { visibleText } from "../../helpers/emailText.js";

const missingProps = (overrides = {}) => ({
  hikerName: "Anna Neri",
  hikerPhone: "3331234567",
  partySize: 3,
  destination: "Monviso summit",
  route: "Via the Chiaretto lake",
  passagePoints: ["Chiaretto lake", "Viso Mozzo"],
  departure: "Sunday, 1 November 2099 at 07:00",
  expectedReturn: "Sunday, 1 November 2099 at 17:00",
  hoursLabel: "3 h",
  ...overrides,
});

const returnedProps = (overrides = {}) => ({
  hikerName: "Paolo Conti",
  destination: "Rifugio Quintino Sella",
  route: "Via the Viso lakes",
  expectedReturn: "Sunday, 1 November 2099 at 16:00",
  completedAt: "Sunday, 1 November 2099 at 20:30",
  missingAlertEmailed: true,
  ...overrides,
});

const renderMissing = (props) => render(createElement(MissingHikerEmail, props));
const renderReturned = (props) => render(createElement(HikerReturnedEmail, props));
const heading = (html) => visibleText(html.match(/<h1[^>]*>(.*?)<\/h1>/)[1]);
const NOTICE = "Earlier alerts about this hike may not have reached you by email: check the app.";

void describe("MissingHikerEmail (MH-24)", () => {
  // Verifies the banner, the heading and the inbox preview say who is missing and how late.
  void it("says who has not returned and how late in the banner, heading and preview", async () => {
    const html = await renderMissing(missingProps());
    const text = visibleText(html);

    assert.equal(heading(html), "Anna Neri has not returned");
    assert.match(text, /Anna Neri has not returned: 3 h late/);
    assert.match(text, /Missing hiker · 3 h late/);
    assert.match(text, /is now 3 h late\. Assess the situation and follow the hut&#x27;s safety procedure\./);
  });

  // Verifies every detail required by api.md is shown next to its label.
  void it("shows the hiker, phone, party, destination, route, passage points and times", async () => {
    const text = visibleText(await renderMissing(missingProps()));

    assert.match(text, /Hiker Anna Neri · Phone 3331234567 /);
    assert.match(text, /Party 3 people /);
    assert.match(text, /Destination Monviso summit /);
    assert.match(text, /Route Via the Chiaretto lake /);
    assert.match(text, /Passage points Chiaretto lake → Viso Mozzo /);
    assert.match(text, /Departure Sunday, 1 November 2099 at 07:00 /);
    assert.match(text, /Expected return Sunday, 1 November 2099 at 17:00 /);
  });

  // Verifies the last alert shows the label it is given, "at least 6 h".
  void it("shows the at least 6 h label of the last alert", async () => {
    const text = visibleText(await renderMissing(missingProps({ hoursLabel: "at least 6 h" })));

    assert.match(text, /Missing hiker · at least 6 h late/);
    assert.match(text, /is now at least 6 h late/);
  });

  // Verifies a party of one is written in the singular.
  void it("writes 1 person for a party of one", async () => {
    const text = visibleText(await renderMissing(missingProps({ partySize: 1 })));

    assert.match(text, /Party 1 person /);
  });

  // Verifies a hike without party size, phone or passage points says so instead of leaving the fields empty.
  void it("says when the party size, the phone and the passage points are not given", async () => {
    const text = visibleText(await renderMissing(missingProps({ partySize: null, hikerPhone: null, passagePoints: [] })));

    assert.match(text, /Hiker Anna Neri · Phone not given /);
    assert.match(text, /Party Party size not given /);
    assert.match(text, /Passage points No passage points /);
  });

  // Verifies passage points can be left out of the props.
  void it("treats missing passage points as an empty list", async () => {
    const props = missingProps({ partySize: undefined });
    delete props.passagePoints;

    const text = visibleText(await renderMissing(props));

    assert.match(text, /Passage points No passage points /);
    assert.match(text, /Party Party size not given /);
  });

  // Verifies the emergency contact, notes and party members are left to MH-25 and the email is signed for the wardens.
  void it("leaves out the MH-25 details and tells it is sent to the wardens in hut local time", async () => {
    const text = visibleText(await renderMissing(missingProps()));

    assert.doesNotMatch(text, /Emergency contact|Notes|Party members/i);
    assert.match(text, /Sent to the wardens of Skyreach Hut\. Times are in hut local time\./);
  });

  // Verifies the email has an Open active hikes link only when the link is given.
  void it("shows the Open active hikes link only when it is given", async () => {
    const withLink = await renderMissing(missingProps({ activeHikesUrl: "https://hut.example.com/staff/hikes" }));
    const withoutLink = await renderMissing(missingProps());

    assert.match(withLink, /<a href="https:\/\/hut\.example\.com\/staff\/hikes"[^>]*>Open active hikes<\/a>/);
    assert.doesNotMatch(visibleText(withoutLink), /Open active hikes/);
  });

  // Verifies the plain-text version carries the same details.
  void it("says the same in the plain-text version", async () => {
    const text = await render(createElement(MissingHikerEmail, missingProps()), { plainText: true });

    assert.match(text, /Anna Neri has not returned/i);
    assert.match(text, /3 h late/);
    assert.match(text, /Phone 3331234567/);
    assert.match(text, /Chiaretto lake → Viso Mozzo/);
    assert.match(text, /Sunday, 1 November 2099 at 17:00/);
    assert.doesNotMatch(text, /<[a-z]/i);
  });

  // Verifies each required text field must be a non-blank string, and every missing one is named.
  void it("refuses to render without the required text fields", async () => {
    await assert.rejects(
      renderMissing(missingProps({ hikerName: " ", route: undefined, hoursLabel: 3 })),
      { message: "Missing required missing hiker email fields: hikerName, route, hoursLabel" },
    );
    for (const field of ["destination", "departure", "expectedReturn"]) {
      await assert.rejects(renderMissing(missingProps({ [field]: "" })), {
        message: `Missing required missing hiker email fields: ${field}`,
      });
    }
  });
});

void describe("HikerReturnedEmail (MH-24)", () => {
  // Verifies the email says the hiker is back and no follow-up action is required.
  void it("says the hiker is back and no follow-up action is required", async () => {
    const html = await renderReturned(returnedProps());
    const text = visibleText(html);

    assert.equal(heading(html), "Paolo Conti is back");
    assert.match(text, /Paolo Conti is back: no follow-up action is required/);
    assert.match(text, /Hiker returned/);
    assert.match(text, /The hiker has marked the hike as completed\. No follow-up action is required: you can stop any safety procedure you have started\./);
  });

  // Verifies the hiker, the hike, the expected return and the completion time are shown next to their labels.
  void it("shows the hiker, destination, route, expected return and completion time", async () => {
    const text = visibleText(await renderReturned(returnedProps()));

    assert.match(text, /Hiker Paolo Conti /);
    assert.match(text, /Destination Rifugio Quintino Sella /);
    assert.match(text, /Route Via the Viso lakes /);
    assert.match(text, /Expected return Sunday, 1 November 2099 at 16:00 /);
    assert.match(text, /Completed at Sunday, 1 November 2099 at 20:30 /);
    assert.match(text, /Sent to the wardens of Skyreach Hut\./);
  });

  // Verifies the email looks different from a missing alert: green banner, no missing wording.
  void it("looks different from a missing alert", async () => {
    const html = await renderReturned(returnedProps());

    assert.match(html, /background-color:#047857/);
    assert.doesNotMatch(html, /background-color:#B91C1C/);
    assert.doesNotMatch(visibleText(html), /Missing hiker|has not returned|late/);
  });

  // Verifies the notice is shown only when no missing alert of the hike reached the wardens by email.
  void it("warns that earlier alerts may not have arrived only when none was emailed", async () => {
    const emailed = visibleText(await renderReturned(returnedProps({ missingAlertEmailed: true })));
    const notEmailed = visibleText(await renderReturned(returnedProps({ missingAlertEmailed: false })));

    assert.doesNotMatch(emailed, /may not have reached you/);
    assert.ok(notEmailed.includes(NOTICE));
  });

  // Verifies the notice is not shown when missingAlertEmailed is not given.
  void it("does not show the notice by default", async () => {
    const props = returnedProps();
    delete props.missingAlertEmailed;

    assert.doesNotMatch(visibleText(await renderReturned(props)), /may not have reached you/);
  });

  // Verifies the plain-text version carries the same details and the notice.
  void it("says the same in the plain-text version", async () => {
    const text = await render(createElement(HikerReturnedEmail, returnedProps({ missingAlertEmailed: false })), { plainText: true });

    assert.match(text, /Paolo Conti is back/i);
    assert.match(text, /No follow-up action is required/);
    assert.match(text, /Sunday, 1 November 2099 at 20:30/);
    assert.ok(text.includes(NOTICE));
    assert.doesNotMatch(text, /<[a-z]/i);
  });

  // Verifies each required text field must be a non-blank string, and every missing one is named.
  void it("refuses to render without the required text fields", async () => {
    await assert.rejects(renderReturned(returnedProps({ hikerName: "", completedAt: null })), {
      message: "Missing required hiker returned email fields: hikerName, completedAt",
    });
    for (const field of ["destination", "route", "expectedReturn"]) {
      await assert.rejects(renderReturned(returnedProps({ [field]: "  " })), {
        message: `Missing required hiker returned email fields: ${field}`,
      });
    }
  });
});
