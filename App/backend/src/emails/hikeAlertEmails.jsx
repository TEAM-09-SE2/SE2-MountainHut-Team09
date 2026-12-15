import {
  Html,
  Head,
  Body,
  Container,
  Preview,
  Section,
  Heading,
  Text,
} from "react-email";
import { emailStyles } from "./emailStyles.js";

function requireText(values, emailName) {
  const missingFields = Object.entries(values)
    .filter(([, value]) => typeof value !== "string" || !value.trim())
    .map(([field]) => field);
  if (missingFields.length > 0) {
    throw new Error(`Missing required ${emailName} fields: ${missingFields.join(", ")}`);
  }
}

function Detail({ label, children }) {
  return (
    <Text style={styles.detail}>
      <span style={styles.detailLabel}>{label}</span>
      <br />
      {children}
    </Text>
  );
}

function Layout({ preview, banner, bannerStyle, children }) {
  return (
    <Html lang="en">
      <Head />
      <Preview>{preview}</Preview>
      <Body style={styles.body}>
        <Container style={styles.container}>
          <Section style={styles.header}>
            <Text style={styles.logo}>Skyreach</Text>
          </Section>
          <Section style={bannerStyle}>
            <Text style={styles.bannerText}>{banner}</Text>
          </Section>
          <Section style={styles.mainContent}>{children}</Section>
          <Section style={styles.footer}>
            <Text style={styles.footerBrand}>
              Sent to the wardens of Skyreach Hut. Times are in hut local time.
            </Text>
          </Section>
        </Container>
      </Body>
    </Html>
  );
}

/**
 * MH-24: a hiker has not marked the hike as completed `hoursLabel` after the expected return.
 * Emergency contact, notes and party members are not included: they are MH-25.
 */
export function MissingHikerEmail({
  hikerName,
  hikerPhone,
  partySize,
  destination,
  route,
  passagePoints = [],
  departure,
  expectedReturn,
  hoursLabel,
  // Link to the active hikes page; left out when CLIENT_URL is not set
  activeHikesUrl,
}) {
  requireText({ hikerName, destination, route, departure, expectedReturn, hoursLabel }, "missing hiker email");

  return (
    <Layout
      preview={`${hikerName} has not returned: ${hoursLabel} late`}
      banner={`Missing hiker · ${hoursLabel} late`}
      bannerStyle={styles.missingBanner}
    >
      <Heading as="h1" style={styles.greetingHeading}>
        {hikerName} has not returned
      </Heading>
      <Text style={styles.subtext}>
        The hiker has not marked the hike as completed and is now {hoursLabel} late. Assess the
        situation and follow the hut's safety procedure.
      </Text>
      <Detail label="Hiker">
        {hikerName} · {hikerPhone ? `Phone ${hikerPhone}` : "Phone not given"}
      </Detail>
      <Detail label="Party">
        {partySize == null
          ? "Party size not given"
          : `${partySize} ${partySize === 1 ? "person" : "people"}`}
      </Detail>
      <Detail label="Destination">{destination}</Detail>
      <Detail label="Route">{route}</Detail>
      <Detail label="Passage points">
        {passagePoints.length > 0 ? passagePoints.join(" → ") : "No passage points"}
      </Detail>
      <Detail label="Departure">{departure}</Detail>
      <Detail label="Expected return">{expectedReturn}</Detail>
      {activeHikesUrl && (
        <Section style={styles.buttonWrapper}>
          <a href={activeHikesUrl} style={styles.button}>
            Open active hikes
          </a>
        </Section>
      )}
    </Layout>
  );
}

// MH-24: a hiker who was missing has marked the hike as completed
export function HikerReturnedEmail({
  hikerName,
  destination,
  route,
  expectedReturn,
  completedAt,
  // False when no email about this hike being missing reached the wardens
  missingAlertEmailed = true,
}) {
  requireText({ hikerName, destination, route, expectedReturn, completedAt }, "hiker returned email");

  return (
    <Layout
      preview={`${hikerName} is back: no follow-up action is required`}
      banner="Hiker returned"
      bannerStyle={styles.returnedBanner}
    >
      <Heading as="h1" style={styles.greetingHeading}>
        {hikerName} is back
      </Heading>
      <Text style={styles.subtext}>
        The hiker has marked the hike as completed. No follow-up action is required: you can stop
        any safety procedure you have started.
      </Text>
      {!missingAlertEmailed && (
        <Text style={styles.notice}>
          Earlier alerts about this hike may not have reached you by email: check the app.
        </Text>
      )}
      <Detail label="Hiker">{hikerName}</Detail>
      <Detail label="Destination">{destination}</Detail>
      <Detail label="Route">{route}</Detail>
      <Detail label="Expected return">{expectedReturn}</Detail>
      <Detail label="Completed at">{completedAt}</Detail>
    </Layout>
  );
}

const banner = { padding: "12px 24px" };

const styles = {
  ...emailStyles,
  missingBanner: { ...banner, backgroundColor: "#B91C1C" },
  returnedBanner: { ...banner, backgroundColor: "#047857" },
  bannerText: {
    color: "#FFFFFF",
    fontSize: "14px",
    fontWeight: "700",
    letterSpacing: "0.5px",
    textTransform: "uppercase",
    margin: "0",
  },
  buttonWrapper: { textAlign: "center", marginTop: "8px" },
  button: {
    backgroundColor: "#2E5138",
    borderRadius: "8px",
    color: "#F4F2EA",
    display: "inline-block",
    fontSize: "15px",
    fontWeight: "600",
    padding: "12px 28px",
    textDecoration: "none",
  },
  notice: {
    backgroundColor: "#FEF3C7",
    borderRadius: "8px",
    color: "#78350F",
    fontSize: "14px",
    lineHeight: "20px",
    margin: "0 0 20px",
    padding: "12px 16px",
  },
  detail: {
    color: "#2E3A2F",
    fontSize: "15px",
    lineHeight: "22px",
    margin: "0 0 12px",
  },
  detailLabel: {
    color: "#5C685A",
    fontSize: "11px",
    fontWeight: "700",
    letterSpacing: "0.5px",
    textTransform: "uppercase",
  },
};
