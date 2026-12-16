import { render, screen } from "@testing-library/react";
import PartySummaryPanel from "../../../src/components/hike/PartySummaryPanel";

describe("PartySummaryPanel", () => {
  it("renders 'Not given' helper state when partySize is empty", () => {
    render(<PartySummaryPanel party={{ partySize: "", members: [] }} hikerName="Alice Rossi" />);

    const panel = screen.getByTestId("party-summary");
    expect(panel).toHaveTextContent("Who is going");
    expect(panel).toHaveTextContent("Not given");
    expect(panel).toHaveTextContent(/the party is optional/i);
  });

  it("renders live count, hiker, named members, and unnamed remainder when partySize is set", () => {
    render(
      <PartySummaryPanel
        party={{
          partySize: "3",
          members: [{ key: "m1", firstName: "Marco", lastName: "Neri", phone: "3337654321" }],
        }}
        hikerName="Alice Rossi"
      />,
    );

    const panel = screen.getByTestId("party-summary");
    expect(panel).toHaveTextContent("3 people");
    expect(panel).toHaveTextContent("Alice Rossi");
    expect(panel).toHaveTextContent("Marco Neri");
    expect(panel).toHaveTextContent("3337654321");
    expect(panel).toHaveTextContent("1 person without details");
  });
});