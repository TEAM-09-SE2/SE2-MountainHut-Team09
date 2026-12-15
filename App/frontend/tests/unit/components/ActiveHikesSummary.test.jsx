import { render, screen, within } from "@testing-library/react";
import ActiveHikesSummary from "../../../src/components/hike/ActiveHikesSummary";

const activeHike = (overrides = {}) => ({
  overdue: false,
  missing: false,
  partySize: 2,
  ...overrides,
});

// The text of each total, in order
const totals = () =>
  within(screen.getByRole("list", { name: "Summary" }))
    .getAllByRole("listitem")
    .map((item) => item.textContent);

describe("ActiveHikesSummary", () => {
  it("counts a single active hike in the singular", () => {
    render(<ActiveHikesSummary hikes={[activeHike({ partySize: 1 })]} />);

    expect(totals()).toEqual(["1 active hike", "1 person out", "0 late", "0 missing"]);
  });

  it("adds up the people of every party", () => {
    render(<ActiveHikesSummary hikes={[activeHike({ partySize: 2 }), activeHike({ partySize: 3 })]} />);

    expect(totals()).toEqual(["2 active hikes", "5 people out", "0 late", "0 missing"]);
  });

  it("counts a hike without a party size as one person and gives a minimum", () => {
    render(<ActiveHikesSummary hikes={[activeHike({ partySize: 2 }), activeHike({ partySize: null })]} />);

    expect(screen.getByText("At least 3 people out")).toBeInTheDocument();
  });

  it("counts late and missing hikes separately", () => {
    render(
      <ActiveHikesSummary
        hikes={[
          activeHike(),
          activeHike({ overdue: true }),
          activeHike({ overdue: true }),
          activeHike({ overdue: true, missing: true }),
        ]}
      />,
    );

    expect(screen.getByText("2 late")).toBeInTheDocument();
    expect(screen.getByText("1 missing")).toBeInTheDocument();
  });
});
