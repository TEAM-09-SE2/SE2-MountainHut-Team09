import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import EditPartyDialog from "../../../src/components/hike/EditPartyDialog";
import { updateHikeParty } from "../../../src/services/hikeApi";

vi.mock("../../../src/services/hikeApi", () => ({
  updateHikeParty: vi.fn(),
}));

const sampleHike = {
  id: 18,
  destination: "Monviso summit",
  route: "Via the Chiaretto lake",
  passagePoints: ["Chiaretto lake"],
  departureAt: "2099-11-01T06:00:00.000Z",
  expectedReturnAt: "2099-11-01T16:00:00.000Z",
  partySize: 2,
  partyMembers: [{ id: 5, firstName: "Marco", lastName: "Neri", phone: "3337654321" }],
};

function renderDialog(overrides = {}) {
  const props = {
    hike: sampleHike,
    onClose: vi.fn(),
    onSaved: vi.fn(),
    onStale: vi.fn(),
    onAuthError: vi.fn(),
    ...overrides,
  };
  const user = userEvent.setup();
  render(<EditPartyDialog {...props} />);
  return { user, ...props };
}

describe("EditPartyDialog", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it("closes immediately when clean, and asks confirmation before discarding unsaved edits", async () => {
    const { user, onClose } = renderDialog();

    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onClose).toHaveBeenCalledTimes(1);

    onClose.mockClear();
    const sizeInput = screen.getByLabelText(/how many people are going/i);
    await user.clear(sizeInput);
    await user.type(sizeInput, "4");

    // Attempt to close -> asks confirmation and focuses "Keep editing"
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    const confirmGroup = screen.getByRole("group", { name: "Discard your changes?" });
    const keepEditing = within(confirmGroup).getByRole("button", { name: "Keep editing" });
    expect(keepEditing).toHaveFocus();

    // Escape dismisses the discard prompt without closing the dialog
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("group", { name: "Discard your changes?" })).toBeNull();
    expect(onClose).not.toHaveBeenCalled();

    // Confirming Discard closes the dialog
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    await user.click(screen.getByRole("button", { name: "Discard" }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("validates fields before calling the API and focuses the first invalid field", async () => {
    const { user } = renderDialog();

    const firstName = screen.getByLabelText("First name *");
    await user.clear(firstName);
    await user.click(screen.getByRole("button", { name: "Save party" }));

    expect(updateHikeParty).not.toHaveBeenCalled();
    expect(screen.getByText("Enter the first name.")).toBeInTheDocument();
    expect(firstName).toHaveFocus();
  });

  it("submits normalized party payload and calls onSaved with the API response", async () => {
    const saved = { ...sampleHike, partySize: 3, partyMembers: [] };
    updateHikeParty.mockResolvedValueOnce(saved);
    const { user, onSaved } = renderDialog();

    await user.click(screen.getByRole("button", { name: "Remove Marco Neri" }));
    const sizeInput = screen.getByLabelText(/how many people are going/i);
    await user.clear(sizeInput);
    await user.type(sizeInput, "3");

    await user.click(screen.getByRole("button", { name: "Save party" }));

    await waitFor(() =>
      expect(updateHikeParty).toHaveBeenCalledWith(18, { partySize: 3, partyMembers: [] }),
    );
    expect(onSaved).toHaveBeenCalledWith(saved);
  });

  it.each([
    { status: 422, code: "DEPARTURE_IN_PAST", message: /already started/i },
    { status: 409, code: "HIKE_ALREADY_COMPLETED", message: /completed or cancelled/i },
    { status: 404, code: "HIKE_NOT_FOUND", message: /could not find this hike/i },
  ])("locks the dialog into read-only Close state and calls onStale on $status", async ({ status, code, message }) => {
    updateHikeParty.mockRejectedValueOnce(Object.assign(new Error(code), { status, code }));
    const { user, onStale, onClose } = renderDialog();

    await user.click(screen.getByRole("button", { name: "Save party" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(message);
    expect(onStale).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("button", { name: "Save party" })).toBeNull();
    expect(screen.getByLabelText(/how many people are going/i)).toBeDisabled();

    // Closing now exits immediately without "Discard your changes?"
    await user.click(screen.getByRole("button", { name: "Close" }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("hands off 401 and PASSWORD_CHANGE_REQUIRED to onAuthError", async () => {
    updateHikeParty
      .mockRejectedValueOnce(Object.assign(new Error("Unauthorized"), { status: 401 }))
      .mockRejectedValueOnce(
        Object.assign(new Error("Password change"), { status: 403, code: "PASSWORD_CHANGE_REQUIRED" }),
      );
    const { user, onAuthError } = renderDialog();

    await user.click(screen.getByRole("button", { name: "Save party" }));
    await waitFor(() => expect(onAuthError).toHaveBeenCalledWith("login"));

    await user.click(screen.getByRole("button", { name: "Save party" }));
    await waitFor(() => expect(onAuthError).toHaveBeenCalledWith("password"));
  });

  it("keeps the form editable on recoverable 403 or network errors", async () => {
    updateHikeParty.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    const { user } = renderDialog();

    await user.click(screen.getByRole("button", { name: "Save party" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(/could not reach the server/i);
    expect(screen.getByRole("button", { name: "Save party" })).toBeEnabled();
  });
});