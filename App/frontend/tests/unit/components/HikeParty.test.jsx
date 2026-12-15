import { render, screen } from "@testing-library/react";
import HikeParty, { withoutDetailsLabel } from "../../../src/components/hike/HikeParty";

describe("HikeParty", () => {
  it("formats withoutDetailsLabel with singular and plural people labels", () => {
    expect(withoutDetailsLabel(1)).toBe("1 person without details");
    expect(withoutDetailsLabel(3)).toBe("3 people without details");
  });

  it("renders 'Party size not given' when partySize is null or missing", () => {
    render(<HikeParty hike={{ partySize: null, partyMembers: [] }} hikerName="Alice Rossi" />);

    expect(screen.getByTestId("hike-party")).toHaveTextContent("Party");
    expect(screen.getByText("Party size not given")).toBeInTheDocument();
  });

  it("renders solo hiker with 'You' fallback when hikerName is empty", () => {
    render(<HikeParty hike={{ partySize: 1, partyMembers: [] }} hikerName="" />);

    expect(screen.getByText(/1 person/i)).toBeInTheDocument();
    expect(screen.getByText("You")).toBeInTheDocument();
    expect(screen.getByText("you")).toBeInTheDocument();
    expect(screen.queryByText(/without details/i)).toBeNull();
  });

  it("renders hiker, named members with optional phones, and remaining count without details", () => {
    render(
      <HikeParty
        hike={{
          partySize: 4,
          partyMembers: [
            { id: 1, firstName: "Marco", lastName: "Neri", phone: "3337654321" },
            { id: 2, firstName: "Sara", lastName: "Rossi", phone: null },
          ],
        }}
        hikerName="Alice Bianchi"
      />,
    );

    expect(screen.getByText(/4 people/i)).toBeInTheDocument();
    expect(screen.getByText("Alice Bianchi")).toBeInTheDocument();
    expect(screen.getByText("Marco Neri")).toBeInTheDocument();
    expect(screen.getByText("3337654321")).toBeInTheDocument();
    expect(screen.getByText("Sara Rossi")).toBeInTheDocument();
    expect(screen.getByText("1 person without details")).toBeInTheDocument();
  });
});