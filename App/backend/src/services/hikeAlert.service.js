import { createElement } from "react";
import { render } from "react-email";
import { HikerReturnedEmail, MissingHikerEmail } from "../emails/hikeAlertEmails.jsx";
import emailSender from "../emails/emailSender.js";
import hikeAlertRepository, { LAST_ALERT_HOURS } from "../database/hikeAlert.repository.js";

const dateTimeFormat = new Intl.DateTimeFormat("en-GB", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Europe/Rome",
});

const formatDateTime = (isoString) => dateTimeFormat.format(new Date(isoString));
const hikerName = ({ hiker }) => `${hiker.firstName} ${hiker.lastName}`;

// "3 h"; the last alert says "at least 6 h", because the hike can be later than that
export const hoursLateLabel = (hoursLate) =>
  hoursLate >= LAST_ALERT_HOURS ? `at least ${LAST_ALERT_HOURS} h` : `${hoursLate} h`;

// The MH-21 page. Without CLIENT_URL the email is still sent, only without the link.
function activeHikesUrl() {
  const clientUrl = process.env.CLIENT_URL;
  if (!clientUrl) return undefined;
  return new URL("staff/hikes", clientUrl.endsWith("/") ? clientUrl : `${clientUrl}/`).toString();
}

function buildAlertEmail(alert) {
  const { hike } = alert;
  if (alert.kind === "returned") {
    return {
      subject: `Hiker returned – ${hikerName(hike)}`,
      element: createElement(HikerReturnedEmail, {
        hikerName: hikerName(hike),
        destination: hike.destination,
        route: hike.route,
        expectedReturn: formatDateTime(hike.expectedReturnAt),
        completedAt: formatDateTime(hike.completedAt),
        missingAlertEmailed: alert.missingAlertEmailed,
      }),
    };
  }

  const hoursLabel = hoursLateLabel(alert.hoursLate);
  return {
    subject: `Missing hiker – ${hikerName(hike)}, ${hoursLabel} late`,
    element: createElement(MissingHikerEmail, {
      hikerName: hikerName(hike),
      hikerPhone: hike.hiker.phone,
      partySize: hike.partySize,
      destination: hike.destination,
      route: hike.route,
      passagePoints: hike.passagePoints,
      departure: formatDateTime(hike.departureAt),
      expectedReturn: formatDateTime(hike.expectedReturnAt),
      hoursLabel,
      activeHikesUrl: activeHikesUrl(),
    }),
  };
}

// Returns true if the email reached the SMTP server. A failure is logged and retried at the
// next run, because email_sent_at stays NULL.
async function sendAlertEmail(alert, wardenEmails, client) {
  try {
    const { subject, element } = buildAlertEmail(alert);
    await emailSender.send({
      to: wardenEmails,
      subject,
      html: await render(element),
      text: await render(element, { plainText: true }),
    });
  } catch (error) {
    console.error(`Email for hike alert ${alert.id} not sent:`, error);
    return false;
  }

  // The email has been sent: if saving that fails, it is sent again at the next run
  try {
    await hikeAlertRepository.markEmailSent(alert.id, client);
  } catch (error) {
    console.error(`Email for hike alert ${alert.id} sent, but email_sent_at not saved:`, error);
  }
  return true;
}

/**
 * MH-24: one run of the alert job. Creates the alerts that are due, then emails to the wardens
 * the ones not sent yet. Skipped if another run holds the lock.
 * Returns what it did, or null when it was skipped.
 */
async function runAlertJob() {
  let result = null;
  await hikeAlertRepository.withJobLock(async (client) => {
    const created = await hikeAlertRepository.createDueAlerts(client);
    const unsent = await hikeAlertRepository.findUnsentAlerts(client);
    let emailsSent = 0;

    if (unsent.length > 0) {
      //One email per alert, to all the wardens together. Without wardens nothing can be sent:
      //the alerts stay unsent and are tried again at the next run
      const wardenEmails = await hikeAlertRepository.findWardenEmails(client);
      if (wardenEmails.length > 0) {
        for (const alert of unsent) {
          if (await sendAlertEmail(alert, wardenEmails, client)) emailsSent += 1;
        }
      }
    }

    result = { created, emailsToSend: unsent.length, emailsSent };
  });
  return result;
}

// MH-24: the alerts staff see as pop-ups
async function getCurrentAlerts() {
  return hikeAlertRepository.findCurrentAlerts();
}

export default {
  runAlertJob,
  getCurrentAlerts,
};
