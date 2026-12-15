import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import MyHikes from "../../../src/pages/MyHikes";
import { completeHike, fetchMyHikes } from "../../../src/services/hikeApi";
import { useAuth } from "../../../src/context/AuthContext";

vi.mock("../../../src/services/hikeApi", () => ({
  fetchMyHikes: vi.fn(),
  completeHike: vi.fn(),
}));
vi.mock("../../../src/context/AuthContext", () => ({
  useAuth: vi.fn(),
}));
vi.mock("../../../src/components/common/Navbar", () => ({ default: () => null }));

const inProgressHike = (overrides) => ({
  id: 18,
  destination: "Monviso summit",
  route: "Via the Chiaretto lake",
  passagePoints: ["Chiaretto lake"],
  departureAt: "2030-07-10T05:00:00.000Z",
  expectedReturnAt: "2030-07-10T15:00:00.000Z",
  createdAt: "2030-07-08T18:00:00.000Z",
  completedAt: null,
  status: "in_progress",
  overdue: false,
  ...overrides,
});

const plannedHike = (overrides) =>
  inProgressHike({
    id: 22,
    destination: "Viso Mozzo",
    departureAt: "2030-07-16T05:00:00.000Z",
    expectedReturnAt: "2030-07-16T14:00:00.000Z",
    status: "planned",
    ...overrides,
  });

const closed = (hike, status, completedAt) => ({ ...hike, status, completedAt, overdue: false });

const apiError = (status, code) =>
  Object.assign(new Error(code), { status, code });

const COMPLETE = "Mark as completed";
const CANCEL = "Cancel hike";
const NOT_YET = "Not yet";
const KEEP_HIKE = "Keep hike";

//The dialog button that closes without saving
const keepButton = (dialog, label) => within(dialog).getByRole("button", { name: label });

function renderPage() {
  const user = userEvent.setup();
  render(
    <MemoryRouter>
      <MyHikes />
    </MemoryRouter>,
  );
  return user;
}

async function openDialog(user, card, action) {
  await user.click(within(card).getByRole("button", { name: action }));
  return screen.getByRole("alertdialog");
}

async function confirmFromCard(user, card, action) {
  const dialog = await openDialog(user, card, action);
  await user.click(within(dialog).getByRole("button", { name: action }));
}

describe("MyHikes – confirm safe arrival (MH-22)", () => {
  const setUser = vi.fn();

  beforeEach(() => {
    vi.resetAllMocks();
    useAuth.mockReturnValue({ user: { id: 4, role: "hiker" }, setUser });
  });

  it("offers Cancel hike only before the departure and Mark as completed only once started", async () => {
    fetchMyHikes.mockResolvedValue([plannedHike(), inProgressHike()]);
    renderPage();

    const planned = await screen.findByTestId("hike-22");
    const started = screen.getByTestId("hike-18");
    expect(within(planned).getAllByRole("button").map((b) => b.textContent.trim())).toEqual(["Edit party", CANCEL]);
    expect(within(started).getAllByRole("button").map((b) => b.textContent.trim())).toEqual([COMPLETE]);
  });

  it("shows the overdue reminder only on the hike the server marks as overdue", async () => {
    fetchMyHikes.mockResolvedValue([
      inProgressHike({ id: 18, overdue: true }),
      inProgressHike({ id: 19, destination: "Punta Udine", overdue: false }),
    ]);
    renderPage();

    const overdue = await screen.findByTestId("hike-18");
    expect(within(overdue).getByRole("status")).toHaveTextContent(/past its expected return time/);
    expect(within(screen.getByTestId("hike-19")).queryByText(/past its expected return time/)).toBeNull();
  });

  it.each([
    {
      kind: "return",
      hike: inProgressHike(),
      action: COMPLETE,
      keep: NOT_YET,
      title: "Mark hike as completed?",
      text: /safely completed your hike to Monviso summit/,
    },
    {
      kind: "cancellation",
      hike: plannedHike(),
      action: CANCEL,
      keep: KEEP_HIKE,
      title: "Cancel planned hike?",
      text: /hike to Viso Mozzo has not started yet, confirming this action will cancel it/,
    },
  ])("names the hike in the $kind dialog and starts on the safe button", async ({ hike, action, keep, title, text }) => {
    fetchMyHikes.mockResolvedValue([hike]);
    const user = renderPage();

    const dialog = await openDialog(user, await screen.findByTestId(`hike-${hike.id}`), action);

    expect(within(dialog).getByRole("heading", { name: title })).toBeInTheDocument();
    expect(dialog).toHaveTextContent(text);
    expect(dialog).toHaveTextContent("This action cannot be undone.");
    expect(keepButton(dialog, keep)).toHaveFocus();
  });

  it.each([
    { kind: "return", hike: inProgressHike(), action: COMPLETE, keep: NOT_YET, state: "In progress" },
    { kind: "cancellation", hike: plannedHike(), action: CANCEL, keep: KEEP_HIKE, state: "Planned" },
  ])("closes the $kind dialog with Escape or $keep without calling the API and gives the focus back", async ({ hike, action, keep, state }) => {
    fetchMyHikes.mockResolvedValue([hike]);
    const user = renderPage();
    const card = await screen.findByTestId(`hike-${hike.id}`);
    const opener = within(card).getByRole("button", { name: action });

    await openDialog(user, card, action);
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(opener).toHaveFocus();

    await user.click(keepButton(await openDialog(user, card, action), keep));
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(opener).toHaveFocus();

    expect(completeHike).not.toHaveBeenCalled();
    expect(card).toHaveTextContent(state);
  });

  it.each([
    { hike: inProgressHike(), action: COMPLETE, keep: NOT_YET, busy: "Marking as completed…", saved: "completed" },
    { hike: plannedHike(), action: CANCEL, keep: KEEP_HIKE, busy: "Cancelling hike…", saved: "cancelled" },
  ])("disables the dialog while saving ($busy) and ignores Escape until the API answers", async ({ hike, action, keep, busy, saved }) => {
    const answer = Promise.withResolvers();
    fetchMyHikes.mockResolvedValue([hike]);
    completeHike.mockReturnValueOnce(answer.promise);
    const user = renderPage();
    const card = await screen.findByTestId(`hike-${hike.id}`);

    await confirmFromCard(user, card, action);

    const dialog = screen.getByRole("alertdialog");
    const confirm = within(dialog).getByRole("button", { name: busy });
    expect(confirm).toBeDisabled();
    expect(keepButton(dialog, keep)).toBeDisabled();
    await user.keyboard("{Escape}");
    await user.click(confirm);
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
    expect(completeHike).toHaveBeenCalledTimes(1);

    answer.resolve(closed(hike, saved, "2030-07-09T18:10:00.000Z"));

    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(within(card).queryByRole("button")).toBeNull();
  });

  it("changes only the closed hike and does not load the list again", async () => {
    const first = inProgressHike({ id: 18, overdue: true });
    const second = inProgressHike({ id: 19, destination: "Punta Udine" });
    fetchMyHikes.mockResolvedValue([first, second]);
    completeHike.mockResolvedValueOnce(closed(first, "completed", "2030-07-10T15:20:00.000Z"));
    const user = renderPage();
    const card = await screen.findByTestId("hike-18");

    await confirmFromCard(user, card, COMPLETE);

    expect(await within(card).findByText("Hike marked as safely completed.")).toBeInTheDocument();
    expect(completeHike).toHaveBeenCalledWith(18);
    expect(card).toHaveTextContent("Completed on Wednesday, 10 July 2030, 17:20");
    expect(within(card).queryByText(/past its expected return time/)).toBeNull();

    const other = screen.getByTestId("hike-19");
    expect(other).toHaveTextContent("In progress");
    expect(within(other).queryByText("Hike marked as safely completed.")).toBeNull();
    expect(within(other).getByRole("button", { name: COMPLETE })).toBeEnabled();
    expect(fetchMyHikes).toHaveBeenCalledTimes(1);
  });

  it("rejects cancellation if a planned hike has started meanwhile and asks the hiker to confirm their return", async () => {
    const hike = plannedHike();
    const nowSpy = vi
      .spyOn(Date, "now")
      .mockReturnValue(new Date("2030-07-16T04:55:00.000Z").getTime());
    fetchMyHikes.mockResolvedValue([hike]);
    completeHike.mockResolvedValueOnce(closed(hike, "completed", "2030-07-16T05:02:00.000Z"));
    const user = renderPage();
    const card = await screen.findByTestId("hike-22");

    // Open the cancel dialog before departure, then let time pass past departure
    const dialog = await openDialog(user, card, CANCEL);
    nowSpy.mockReturnValue(new Date("2030-07-16T05:01:00.000Z").getTime());

    await user.click(within(dialog).getByRole("button", { name: CANCEL }));

    expect(completeHike).not.toHaveBeenCalled();
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(within(card).getByText("In progress")).toBeInTheDocument();
    expect(within(card).getByRole("alert")).toHaveTextContent(
      /already started.*mark it as completed/i,
    );
    expect(within(card).queryByRole("button", { name: CANCEL })).toBeNull();

    // Hiker must now explicitly confirm their return
    await confirmFromCard(user, card, COMPLETE);

    expect(completeHike).toHaveBeenCalledTimes(1);
    expect(await within(card).findByText("Hike marked as safely completed.")).toBeInTheDocument();
    expect(within(card).getByText("Completed")).toBeInTheDocument();
    expect(within(card).queryByText("Planned hike cancelled.")).toBeNull();
    nowSpy.mockRestore();
  });

  it("does not let a late background refresh overwrite a newer completed hike", async () => {
    const hikeA = inProgressHike({ id: 18, destination: "Monviso summit" });
    const hikeB = inProgressHike({ id: 19, destination: "Punta Udine" });
    const staleRefresh = Promise.withResolvers();

    fetchMyHikes
      .mockResolvedValueOnce([hikeA, hikeB])
      .mockReturnValueOnce(staleRefresh.promise);
    completeHike
      .mockRejectedValueOnce(apiError(409, "HIKE_ALREADY_COMPLETED"))
      .mockResolvedValueOnce(closed(hikeB, "completed", "2030-07-10T15:25:00.000Z"));

    const user = renderPage();
    const cardA = await screen.findByTestId("hike-18");
    const cardB = screen.getByTestId("hike-19");

    // 1) Hike A fails with 409 and starts a background refresh
    await confirmFromCard(user, cardA, COMPLETE);
    await waitFor(() => expect(fetchMyHikes).toHaveBeenCalledTimes(2));

    // 2) Before that refresh finishes, Hike B is marked as completed
    await confirmFromCard(user, cardB, COMPLETE);
    expect(await within(cardB).findByText("Hike marked as safely completed.")).toBeInTheDocument();
    expect(within(cardB).getByText("Completed")).toBeInTheDocument();

    // 3) The older refresh resolves with Hike A updated but Hike B still "in_progress"
    staleRefresh.resolve([
      closed(hikeA, "completed", "2030-07-10T15:10:00.000Z"),
      hikeB,
    ]);

    await waitFor(() => expect(within(cardA).getByText("Completed")).toBeInTheDocument());
    expect(within(cardB).getByText("Completed")).toBeInTheDocument();
    expect(within(cardB).queryByText("In progress")).toBeNull();
    expect(within(cardB).queryByRole("button", { name: COMPLETE })).toBeNull();
    expect(within(cardB).getByText("Hike marked as safely completed.")).toBeInTheDocument();
  });

  it("keeps the hike open after a network error and lets the hiker try again", async () => {
    const hike = inProgressHike();
    fetchMyHikes.mockResolvedValue([hike]);
    completeHike
      .mockRejectedValueOnce(new TypeError("Failed to fetch"))
      .mockResolvedValueOnce(closed(hike, "completed", "2030-07-10T15:20:00.000Z"));
    const user = renderPage();
    const card = await screen.findByTestId("hike-18");

    await confirmFromCard(user, card, COMPLETE);

    expect(await within(card).findByRole("alert")).toHaveTextContent(
      "We could not reach the server. Check your connection and try again.",
    );
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(card).toHaveTextContent("In progress");
    expect(within(card).queryByText("Hike marked as safely completed.")).toBeNull();
    expect(fetchMyHikes).toHaveBeenCalledTimes(1);

    await openDialog(user, card, COMPLETE);
    expect(within(card).queryByRole("alert")).toBeNull();
    await user.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: COMPLETE }));

    expect(await within(card).findByText("Hike marked as safely completed.")).toBeInTheDocument();
    expect(completeHike).toHaveBeenCalledTimes(2);
  });

  it("shows the state saved by another tab after a conflict, with no buttons left", async () => {
    const hike = plannedHike();
    fetchMyHikes
      .mockResolvedValueOnce([hike])
      .mockResolvedValueOnce([closed(hike, "cancelled", "2030-07-09T18:10:00.000Z")]);
    completeHike.mockRejectedValueOnce(apiError(409, "HIKE_ALREADY_COMPLETED"));
    const user = renderPage();
    const card = await screen.findByTestId("hike-22");

    await confirmFromCard(user, card, CANCEL);

    expect(await within(card).findByText("Cancelled on Tuesday, 9 July 2030, 20:10")).toBeInTheDocument();
    expect(card).toHaveTextContent("This hike has already been marked as completed or cancelled.");
    expect(within(card).queryByRole("button")).toBeNull();
    expect(within(card).queryByText("Planned hike cancelled.")).toBeNull();
  });

  it("loads the list again after a 404 and explains it on the card", async () => {
    const hike = inProgressHike();
    fetchMyHikes.mockResolvedValue([hike]);
    completeHike.mockRejectedValueOnce(apiError(404, "HIKE_NOT_FOUND"));
    const user = renderPage();
    const card = await screen.findByTestId("hike-18");

    await confirmFromCard(user, card, COMPLETE);

    expect(await within(card).findByRole("alert")).toHaveTextContent(
      "This hike could not be found or does not belong to your account.",
    );
    await waitFor(() => expect(fetchMyHikes).toHaveBeenCalledTimes(2));
  });

  it.each([
    { error: apiError(403, "FORBIDDEN_ROLE"), message: "Only hikers can mark a hike as completed." },
    { error: apiError(500, "INTERNAL_ERROR"), message: "Something went wrong on our side. Please try again." },
  ])("explains a $error.status on the card and keeps the button, without a reload", async ({ error, message }) => {
    fetchMyHikes.mockResolvedValue([inProgressHike()]);
    completeHike.mockRejectedValueOnce(error);
    const user = renderPage();
    const card = await screen.findByTestId("hike-18");

    await confirmFromCard(user, card, COMPLETE);

    expect(await within(card).findByRole("alert")).toHaveTextContent(message);
    expect(within(card).getByRole("button", { name: COMPLETE })).toBeEnabled();
    expect(fetchMyHikes).toHaveBeenCalledTimes(1);
  });

  it("keeps the list as it was when the reload after a conflict fails", async () => {
    fetchMyHikes
      .mockResolvedValueOnce([inProgressHike()])
      .mockRejectedValueOnce(new TypeError("Failed to fetch"));
    completeHike.mockRejectedValueOnce(apiError(409, "HIKE_ALREADY_COMPLETED"));
    const user = renderPage();
    const card = await screen.findByTestId("hike-18");

    await confirmFromCard(user, card, COMPLETE);

    await waitFor(() => expect(fetchMyHikes).toHaveBeenCalledTimes(2));
    expect(card).toHaveTextContent("This hike has already been marked as completed or cancelled.");
    expect(screen.getByTestId("hike-18")).toBe(card);
    expect(screen.queryByRole("button", { name: /retry/i })).toBeNull();
    expect(screen.queryByText("Loading your hikes…")).toBeNull();
  });

  it("goes to the login page when the reload after a conflict finds the session expired", async () => {
    fetchMyHikes
      .mockResolvedValueOnce([inProgressHike()])
      .mockRejectedValueOnce(apiError(401, "NOT_AUTHENTICATED"));
    completeHike.mockRejectedValueOnce(apiError(409, "HIKE_ALREADY_COMPLETED"));
    const user = renderPage();

    await confirmFromCard(user, await screen.findByTestId("hike-18"), COMPLETE);

    await waitFor(() => expect(setUser).toHaveBeenCalledWith(null));
  });

  it("asks for the password change when the reload after a conflict finds a temporary password", async () => {
    fetchMyHikes
      .mockResolvedValueOnce([inProgressHike()])
      .mockRejectedValueOnce(apiError(403, "PASSWORD_CHANGE_REQUIRED"));
    completeHike.mockRejectedValueOnce(apiError(409, "HIKE_ALREADY_COMPLETED"));
    const user = renderPage();

    await confirmFromCard(user, await screen.findByTestId("hike-18"), COMPLETE);

    await waitFor(() => expect(setUser).toHaveBeenCalledTimes(1));
    const update = setUser.mock.calls[0][0];
    expect(update({ id: 4, role: "hiker" })).toEqual({
      id: 4,
      role: "hiker",
      mustChangePassword: true,
    });
    expect(update(null)).toBeNull();
    expect(screen.queryByRole("button", { name: /retry/i })).toBeNull();
  });

  it("closes the dialog on an expired session and never shows a success", async () => {
    fetchMyHikes.mockResolvedValue([inProgressHike()]);
    completeHike.mockRejectedValueOnce(apiError(401, "NOT_AUTHENTICATED"));
    const user = renderPage();
    const card = await screen.findByTestId("hike-18");

    await confirmFromCard(user, card, COMPLETE);

    await waitFor(() => expect(setUser).toHaveBeenCalledWith(null));
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(within(card).queryByText("Hike marked as safely completed.")).toBeNull();
    expect(within(card).queryByRole("alert")).toBeNull();
  });

  it("asks a hiker with a temporary password to change it first", async () => {
    fetchMyHikes.mockResolvedValue([inProgressHike()]);
    completeHike.mockRejectedValueOnce(apiError(403, "PASSWORD_CHANGE_REQUIRED"));
    const user = renderPage();
    const card = await screen.findByTestId("hike-18");

    await confirmFromCard(user, card, COMPLETE);

    await waitFor(() => expect(setUser).toHaveBeenCalledTimes(1));
    const update = setUser.mock.calls[0][0];
    expect(update({ id: 4, role: "hiker", mustChangePassword: false })).toEqual({
      id: 4,
      role: "hiker",
      mustChangePassword: true,
    });
    expect(update(null)).toBeNull();
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(within(card).queryByRole("alert")).toBeNull();
  });
});
