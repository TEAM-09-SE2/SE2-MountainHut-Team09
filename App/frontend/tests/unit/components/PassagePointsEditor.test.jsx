import { useState } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import PassagePointsEditor from "../../../src/components/hike/PassagePointsEditor";

function ControlledPassagePointsEditor({ initialPoints = [], onPointsChange }) {
  const [points, setPoints] = useState(initialPoints);
  return (
    <PassagePointsEditor
      points={points}
      onChange={(next, removedIndex) => {
        setPoints(next);
        onPointsChange?.(next, removedIndex);
      }}
      onBlur={vi.fn()}
    />
  );
}

describe("PassagePointsEditor", () => {
  it("adds a passage point and moves focus to the newly added input", async () => {
    const user = userEvent.setup();
    const onPointsChange = vi.fn();

    render(<ControlledPassagePointsEditor onPointsChange={onPointsChange} />);

    await user.click(screen.getByRole("button", { name: /add passage point/i }));
    expect(onPointsChange).toHaveBeenCalledWith([""], undefined);
    expect(screen.getByLabelText("Passage point 1")).toHaveFocus();
  });

  it("updates and removes passage points while passing the removed index", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const onBlur = vi.fn();

    const { rerender } = render(
      <PassagePointsEditor
        points={["Chiaretto", "Viso Mozzo"]}
        onChange={onChange}
        onBlur={onBlur}
      />,
    );

    const secondInput = screen.getByLabelText("Passage point 2");
    await user.click(secondInput);
    await user.tab();
    expect(onBlur).toHaveBeenCalledWith(1);

    await user.click(screen.getByRole("button", { name: "Remove passage point 1" }));
    expect(onChange).toHaveBeenCalledWith(["Viso Mozzo"], 0);

    // Removing the last point returns focus to the Add button
    rerender(<PassagePointsEditor points={["Viso Mozzo"]} onChange={onChange} onBlur={onBlur} />);
    await user.click(screen.getByRole("button", { name: "Remove passage point 1" }));
    rerender(<PassagePointsEditor points={[]} onChange={onChange} onBlur={onBlur} />);
    expect(screen.getByRole("button", { name: /add passage point/i })).toHaveFocus();
  });

  it("disables adding when 20 passage points are reached and renders per-point and list errors", () => {
    const twentyPoints = Array.from({ length: 20 }, (_, i) => `Point ${i + 1}`);
    render(
      <PassagePointsEditor
        points={twentyPoints}
        errors={[null, "Point 2 error"]}
        listError="Too many points"
        onChange={vi.fn()}
        onBlur={vi.fn()}
      />,
    );

    expect(screen.getByRole("button", { name: /add passage point/i })).toBeDisabled();
    expect(screen.getByText(/you have reached the maximum/i)).toBeInTheDocument();
    expect(screen.getByText("Point 2 error")).toBeInTheDocument();
    expect(screen.getByText("Too many points")).toBeInTheDocument();
  });
});