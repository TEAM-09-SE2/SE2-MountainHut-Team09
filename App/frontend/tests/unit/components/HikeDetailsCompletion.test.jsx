import { render, screen } from "@testing-library/react";
import HikeDetails from "../../../src/components/hike/HikeDetails";

const hike = (overrides) => ({
  route: "Via the Chiaretto lake",
  passagePoints: [],
  departureAt: "2030-07-10T05:00:00.000Z",
  expectedReturnAt: "2030-07-10T15:00:00.000Z",
  createdAt: "2030-07-08T18:00:00.000Z",
  completedAt: null,
  status: "planned",
  overdue: false,
  ...overrides,
});

describe("HikeDetails – completion time (MH-22)", () => {
  it.each([
    {
      season: "summer (UTC+2)",
      departureAt: "2030-07-10T05:00:00.000Z",
      completedAt: "2030-07-10T14:05:00.000Z",
      shown: "Completed on Wednesday, 10 July 2030, 16:05",
    },
    {
      season: "winter (UTC+1)",
      departureAt: "2030-12-10T06:00:00.000Z",
      completedAt: "2030-12-10T16:05:00.000Z",
      shown: "Completed on Tuesday, 10 December 2030, 17:05",
    },
    {
      season: "a UTC time that is already the next day at the hut",
      departureAt: "2030-12-31T08:00:00.000Z",
      completedAt: "2030-12-31T23:30:00.000Z",
      shown: "Completed on Wednesday, 1 January 2031, 00:30",
    },
  ])("shows when a completed hike was closed in hut time: $season", ({ departureAt, completedAt, shown }) => {
    render(<HikeDetails hike={hike({ departureAt, completedAt, status: "completed" })} />);

    expect(screen.getByText(shown)).toBeInTheDocument();
    expect(screen.getByText("Completed at")).toBeInTheDocument();
    expect(screen.queryByText(/Cancelled on/)).not.toBeInTheDocument();
  });

  it("says Cancelled on for a hike closed before its departure", () => {
    render(
      <HikeDetails
        hike={hike({ completedAt: "2030-07-09T18:10:00.000Z", status: "cancelled" })}
      />,
    );

    expect(screen.getByText("Cancelled on Tuesday, 9 July 2030, 20:10")).toBeInTheDocument();
    expect(screen.getByText("Cancelled at")).toBeInTheDocument();
    expect(screen.queryByText(/Completed on/)).not.toBeInTheDocument();
  });

  it("keeps the registration time next to the completion time", () => {
    render(
      <HikeDetails
        hike={hike({ completedAt: "2030-07-10T14:05:00.000Z", status: "completed" })}
      />,
    );

    expect(screen.getByText(/Registered on Monday, 8 July 2030, 20:00/)).toBeInTheDocument();
    expect(screen.getByText(/Completed on Wednesday, 10 July 2030, 16:05/)).toBeInTheDocument();
  });

  it("shows the completion time also when the registration time is missing", () => {
    render(
      <HikeDetails
        hike={hike({
          createdAt: undefined,
          completedAt: "2030-07-10T14:05:00.000Z",
          status: "completed",
        })}
      />,
    );

    expect(screen.getByText(/Completed on Wednesday, 10 July 2030, 16:05/)).toBeInTheDocument();
    expect(screen.queryByText(/Registered on/)).not.toBeInTheDocument();
  });

  it.each(["planned", "in_progress"])("shows no completion line for a %s hike", (status) => {
    render(<HikeDetails hike={hike({ status })} />);

    expect(screen.getByText(/Registered on/)).toBeInTheDocument();
    expect(screen.queryByText(/Completed on|Cancelled on/)).not.toBeInTheDocument();
  });
});
