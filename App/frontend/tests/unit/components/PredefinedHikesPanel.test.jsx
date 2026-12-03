import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import PredefinedHikesPanel from "../../../src/components/hike/PredefinedHikesPanel";

describe("PredefinedHikesPanel", () => {
  it("renders loading state", () => {
    render(
      <PredefinedHikesPanel
        status="loading"
        hikes={[]}
        error=""
        onRetry={vi.fn()}
        onUse={vi.fn()}
      />,
    );
    expect(screen.getByRole("status")).toHaveTextContent(/loading proposed hikes/i);
  });

  it("renders error state with Retry button while keeping manual entry possible", async () => {
    const user = userEvent.setup();
    const onRetry = vi.fn();
    render(
      <PredefinedHikesPanel
        status="error"
        hikes={[]}
        error="We could not load the proposed hikes."
        onRetry={onRetry}
        onUse={vi.fn()}
      />,
    );

    expect(screen.getByRole("alert")).toHaveTextContent(
      /We could not load the proposed hikes\. You can still enter your hike yourself\./i,
    );
    await user.click(screen.getByRole("button", { name: /retry/i }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("renders empty state when catalog has no hikes", () => {
    render(
      <PredefinedHikesPanel
        status="ready"
        hikes={[]}
        error=""
        onRetry={vi.fn()}
        onUse={vi.fn()}
      />,
    );
    expect(screen.getByText(/No proposed hikes are available right now/i)).toBeInTheDocument();
  });

  it("renders proposed hikes and triggers onUse when selected", async () => {
    const user = userEvent.setup();
    const onUse = vi.fn();
    const hikes = [
      { id: 1, destination: "Monviso", route: "Via Chiaretto", passagePoints: ["Lake", "Pass"] },
      { id: 2, destination: "Rocciamelone", route: "Direct", passagePoints: [] },
    ];

    render(
      <PredefinedHikesPanel
        status="ready"
        hikes={hikes}
        error=""
        onRetry={vi.fn()}
        onUse={onUse}
      />,
    );

    expect(screen.getByText("Passage points: Lake → Pass")).toBeInTheDocument();
    expect(screen.getByText("No passage points")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Use the hike to Monviso" }));
    expect(onUse).toHaveBeenCalledWith(hikes[0]);
  });
});