import { render, screen, within } from "@testing-library/react";
import ActiveHikeCard from "../../../src/components/hike/ActiveHikeCard";

// 17:50 in hut time (CET), 50 minutes after the expected return
const UPDATED_AT = new Date("2026-11-01T16:50:00.000Z");

const activeHike = (overrides = {}) => ({
  id: 18,
  destination: "Monviso summit",
  route: "Via the Chiaretto lake",
  passagePoints: ["Chiaretto lake", "Viso Mozzo"],
  departureAt: "2026-11-01T06:00:00.000Z",
  expectedReturnAt: "2026-11-01T16:00:00.000Z",
  overdue: false,
  missing: false,
  partySize: 3,
  ...overrides,
  hiker: { id: 4, firstName: "Anna", lastName: "Neri", phone: "3331234567", ...overrides.hiker },
});

const renderCard = (hike, updatedAt = UPDATED_AT) =>
  render(
    <ul>
      <ActiveHikeCard hike={hike} updatedAt={updatedAt} />
    </ul>,
  );

describe("ActiveHikeCard", () => {
  it("shows the hiker's full name as the card heading", () => {
    renderCard(activeHike());

    expect(screen.getByRole("heading", { name: "Anna Neri" })).toBeInTheDocument();
  });

  it("links the hiker's phone number so staff can call", () => {
    renderCard(activeHike());

    expect(screen.getByRole("link", { name: "3331234567" })).toHaveAttribute("href", "tel:3331234567");
  });

  it("says when the hiker gave no phone number", () => {
    renderCard(activeHike({ hiker: { phone: null } }));

    expect(screen.getByText("Phone not given")).toBeInTheDocument();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });

  it("shows how many people are on the hike", () => {
    renderCard(activeHike({ partySize: 3 }));

    expect(screen.getByText("3 people")).toBeInTheDocument();
  });

  it("says when the party size was not given", () => {
    renderCard(activeHike({ partySize: null }));

    expect(screen.getByText("Party size not given")).toBeInTheDocument();
  });

  it("shows the destination with departure and expected return in hut time", () => {
    renderCard(activeHike());

    expect(screen.getByText("Monviso summit")).toBeInTheDocument();
    expect(screen.getByText("Departure Sun 1 Nov, 07:00")).toBeInTheDocument();
    expect(screen.getByText("Expected return Sun 1 Nov, 17:00")).toBeInTheDocument();
  });

  it("shows the route and the passage points under a collapsible section", () => {
    renderCard(activeHike());

    const section = screen.getByText("Route and passage points").closest("details");
    expect(within(section).getByText("Via the Chiaretto lake")).toBeInTheDocument();
    expect(within(section).getByText("Chiaretto lake")).toBeInTheDocument();
    expect(within(section).getByText("Viso Mozzo")).toBeInTheDocument();
  });

  it("marks a hike that is not overdue as in progress, without a delay", () => {
    renderCard(activeHike());

    expect(screen.getByText("In progress")).toBeInTheDocument();
    expect(screen.queryByText(/Late|Missing/)).not.toBeInTheDocument();
  });

  it("marks an overdue hike as late, with the delay at the time the list was read", () => {
    renderCard(activeHike({ overdue: true }));

    expect(screen.getByText("Late · 50 min")).toBeInTheDocument();
  });

  it("marks a missing hike as missing, with the delay", () => {
    renderCard(
      activeHike({ overdue: true, missing: true }),
      new Date("2026-11-01T19:00:00.000Z"),
    );

    expect(screen.getByText("Missing · 3 h")).toBeInTheDocument();
  });
});
