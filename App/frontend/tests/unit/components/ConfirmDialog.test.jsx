import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import ConfirmDialog from "../../../src/components/hike/ConfirmDialog";

describe("ConfirmDialog", () => {
  it("focuses the safe cancel button initially and handles Escape, backdrop click, and confirm", async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn();
    const onCancel = vi.fn();

    render(
      <ConfirmDialog
        title="Discard this hike?"
        description="What you entered will not be saved."
        confirmLabel="Discard"
        cancelLabel="Keep editing"
        onConfirm={onConfirm}
        onCancel={onCancel}
      />,
    );

    const dialog = screen.getByRole("alertdialog");
    expect(dialog).toHaveAttribute("aria-modal", "true");
    const cancelBtn = screen.getByRole("button", { name: "Keep editing" });
    const confirmBtn = screen.getByRole("button", { name: "Discard" });
    expect(cancelBtn).toHaveFocus();

    // Focus trap cycles between dialog buttons
    await user.tab();
    expect(confirmBtn).toHaveFocus();
    await user.tab();
    expect(cancelBtn).toHaveFocus();

    // Escape cancels
    await user.keyboard("{Escape}");
    expect(onCancel).toHaveBeenCalledTimes(1);

    // Backdrop click cancels
    await user.click(screen.getByRole("presentation"));
    expect(onCancel).toHaveBeenCalledTimes(2);

    // Confirm triggers onConfirm
    await user.click(confirmBtn);
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });
});