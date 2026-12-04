import { render, screen } from "@testing-library/react";
import HikeDetails from "../../../src/components/hike/HikeDetails";

describe("HikeDetails", () => {
  it("renders route, ordered passage points, hut-formatted times, and registration timestamp", () => {
    render(
      <HikeDetails
        hike={{
          route: "Via the Chiaretto lake",
          passagePoints: ["Chiaretto lake", "Viso Mozzo"],
          departureAt: "2026-11-01T06:00:00.000Z",
          expectedReturnAt: "2026-11-01T16:00:00.000Z",
          createdAt: "2026-10-31T08:00:00.000Z",
        }}
      />,
    );

    expect(screen.getByText("Via the Chiaretto lake")).toBeInTheDocument();
    expect(screen.getByText("Chiaretto lake")).toBeInTheDocument();
    expect(screen.getByText("Viso Mozzo")).toBeInTheDocument();
    expect(screen.getByText("Sunday, 1 November 2026, 07:00")).toBeInTheDocument();
    expect(screen.getByText("Sunday, 1 November 2026, 17:00")).toBeInTheDocument();
    expect(screen.getByText(/Registered on Saturday, 31 October 2026, 09:00/i)).toBeInTheDocument();
  });

  it("shows fallback text when there are no passage points", () => {
    render(
      <HikeDetails
        hike={{
          route: "Direct climb",
          passagePoints: [],
          departureAt: "2026-11-01T06:00:00.000Z",
          expectedReturnAt: "2026-11-01T16:00:00.000Z",
        }}
      />,
    );

    expect(screen.getByText("No passage points")).toBeInTheDocument();
  });
});