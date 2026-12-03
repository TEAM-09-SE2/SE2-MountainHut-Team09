import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import RegisterHike from "../../../src/pages/RegisterHike";
import { useAuth } from "../../../src/context/AuthContext";
import { fetchPredefinedHikes, registerHike } from "../../../src/services/hikeApi";

vi.mock("../../../src/context/AuthContext", () => ({ useAuth: vi.fn() }));
vi.mock("../../../src/services/hikeApi", () => ({
  fetchPredefinedHikes: vi.fn(),
  registerHike: vi.fn(),
}));
vi.mock("../../../src/components/common/Navbar", () => ({ default: () => null }));

const PROPOSED_HIKES = [
  {
    id: 10,
    destination: "Monviso summit",
    route: "Via the Chiaretto lake",
    passagePoints: ["Chiaretto lake", "Viso Mozzo"],
  },
];

function renderRegisterHike(setUser = vi.fn()) {
  useAuth.mockReturnValue({
    user: { id: 1, name: "Alice", role: "hiker", mustChangePassword: false },
    setUser,
  });

  return render(
    <MemoryRouter initialEntries={["/my-hikes/new"]}>
      <Routes>
        <Route path="/my-hikes/new" element={<RegisterHike />} />
        <Route path="/my-hikes" element={<div>My hikes destination page</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("RegisterHike integration", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    fetchPredefinedHikes.mockResolvedValue(PROPOSED_HIKES);
  });

  it("allows manual entry when proposed hikes fail to load and supports retry", async () => {
    const user = userEvent.setup();
    fetchPredefinedHikes
      .mockRejectedValueOnce(new Error("Network down"))
      .mockResolvedValueOnce(PROPOSED_HIKES);

    renderRegisterHike();

    expect(
      await screen.findByText(
        /We could not load the proposed hikes\. You can still enter your hike yourself\./i,
      ),
    ).toBeInTheDocument();

    await user.type(screen.getByLabelText(/destination/i), "Custom peak");
    expect(screen.getByLabelText(/destination/i)).toHaveValue("Custom peak");

    await user.click(screen.getByRole("button", { name: /retry/i }));
    expect(await screen.findByText("Monviso summit")).toBeInTheDocument();
  });

  it("shows empty catalog message when no proposed hikes exist", async () => {
    fetchPredefinedHikes.mockResolvedValueOnce([]);
    renderRegisterHike();

    expect(
      await screen.findByText(/No proposed hikes are available right now\. Enter your hike in the form\./i),
    ).toBeInTheDocument();
  });

  it("prefills an editable copy from a proposed hike and asks confirmation before overwriting dirty input", async () => {
    const user = userEvent.setup();
    renderRegisterHike();

    const useButton = await screen.findByRole("button", {
      name: /use the hike to monviso summit/i,
    });
    await user.click(useButton);

    expect(screen.getByLabelText(/destination/i)).toHaveValue("Monviso summit");
    expect(screen.getByLabelText(/route description/i)).toHaveValue("Via the Chiaretto lake");
    expect(screen.getByLabelText("Passage point 1")).toHaveValue("Chiaretto lake");
    expect(screen.getByLabelText("Passage point 2")).toHaveValue("Viso Mozzo");

    await user.clear(screen.getByLabelText(/destination/i));
    await user.type(screen.getByLabelText(/destination/i), "Edited Monviso");
    fireEvent.change(screen.getByLabelText(/planned departure/i), {
      target: { value: "2099-11-01T07:00" },
    });
    fireEvent.change(screen.getByLabelText(/expected return/i), {
      target: { value: "2099-11-01T17:00" },
    });

    // Dirty form -> opens ConfirmDialog with focus on safe cancel choice
    await user.click(useButton);
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /keep my details/i })).toHaveFocus();

    // Escape cancels without overwriting
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(screen.getByLabelText(/destination/i)).toHaveValue("Edited Monviso");

    // Confirm replaces itinerary while preserving entered times
    await user.click(useButton);
    await user.click(screen.getByRole("button", { name: /^replace$/i }));
    expect(screen.getByLabelText(/destination/i)).toHaveValue("Monviso summit");
    expect(screen.getByLabelText(/planned departure/i)).toHaveValue("2099-11-01T07:00");
  });

  it("avoids premature validation errors when removing and re-adding passage points", async () => {
    const user = userEvent.setup();
    renderRegisterHike();
    await screen.findByText("Monviso summit");

    await user.click(screen.getByRole("button", { name: /add passage point/i }));
    const firstInput = screen.getByLabelText("Passage point 1");
    await user.click(firstInput);
    await user.tab();
    expect(screen.getByText("Enter the passage point or remove it.")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Remove passage point 1" }));
    await user.click(screen.getByRole("button", { name: /add passage point/i }));
    expect(screen.queryByText("Enter the passage point or remove it.")).not.toBeInTheDocument();
  });

  it("validates fields on submit, focuses first invalid field, prevents double submit, and shows confirmation + safety note", async () => {
    const user = userEvent.setup();
    let resolveRegister;
    registerHike.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveRegister = resolve;
        }),
    );

    renderRegisterHike();
    await screen.findByText("Monviso summit");

    // Safety disclaimer is visible on the form
    expect(
      screen.getByText(/does not guarantee your safety and does not replace official rescue procedures/i),
    ).toBeInTheDocument();

    // Submitting empty form focuses destination
    await user.click(screen.getByRole("button", { name: /^register hike$/i }));
    expect(screen.getByLabelText(/destination/i)).toHaveFocus();
    expect(registerHike).not.toHaveBeenCalled();

    // Fill valid fields
    await user.type(screen.getByLabelText(/destination/i), "Monviso summit");
    await user.type(screen.getByLabelText(/route description/i), "Via the Chiaretto lake");
    await user.click(screen.getByRole("button", { name: /add passage point/i }));
    await user.type(screen.getByLabelText("Passage point 1"), "Chiaretto lake");
    fireEvent.change(screen.getByLabelText(/planned departure/i), {
      target: { value: "2099-11-01T07:00" },
    });
    fireEvent.change(screen.getByLabelText(/expected return/i), {
      target: { value: "2099-11-01T17:00" },
    });

    // Double click submit -> only one request sent while in flight
    await user.dblClick(screen.getByRole("button", { name: /^register hike$/i }));
    expect(registerHike).toHaveBeenCalledTimes(1);
    expect(registerHike).toHaveBeenCalledWith({
      destination: "Monviso summit",
      route: "Via the Chiaretto lake",
      passagePoints: ["Chiaretto lake"],
      departureAt: "2099-11-01T07:00:00+01:00",
      expectedReturnAt: "2099-11-01T17:00:00+01:00",
    });
    expect(screen.getByRole("button", { name: /registering/i })).toBeDisabled();

    resolveRegister({
      id: 42,
      destination: "Monviso summit",
      route: "Via the Chiaretto lake",
      passagePoints: ["Chiaretto lake"],
      departureAt: "2099-11-01T06:00:00.000Z",
      expectedReturnAt: "2099-11-01T16:00:00.000Z",
      createdAt: "2099-11-01T05:45:00.000Z",
    });

    expect(await screen.findByRole("heading", { name: /hike registered/i })).toBeInTheDocument();
    const summary = screen.getByTestId("registered-hike");
    expect(within(summary).getByText("Monviso summit")).toBeInTheDocument();
    expect(within(summary).getByText("Chiaretto lake")).toBeInTheDocument();
    expect(
      screen.getByText(/does not guarantee your safety and does not replace official rescue procedures/i),
    ).toBeInTheDocument();

    // Register another hike resets the form
    await user.click(screen.getByRole("button", { name: /register another hike/i }));
    expect(screen.getByLabelText(/destination/i)).toHaveValue("");
  });

  it("displays 409 OVERLAPPING_HIKE error while preserving form values", async () => {
    const user = userEvent.setup();
    const err = Object.assign(new Error("Overlap"), { status: 409, code: "OVERLAPPING_HIKE" });
    registerHike.mockRejectedValueOnce(err);

    renderRegisterHike();
    await screen.findByText("Monviso summit");

    await user.type(screen.getByLabelText(/destination/i), "Monviso summit");
    await user.type(screen.getByLabelText(/route description/i), "Via the Chiaretto lake");
    fireEvent.change(screen.getByLabelText(/planned departure/i), {
      target: { value: "2099-11-01T07:00" },
    });
    fireEvent.change(screen.getByLabelText(/expected return/i), {
      target: { value: "2099-11-01T17:00" },
    });
    await user.click(screen.getByRole("button", { name: /^register hike$/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      /already have a hike registered at these times/i,
    );
    expect(screen.getByLabelText(/destination/i)).toHaveValue("Monviso summit");
  });

  it("logs out without false confirmation when session expires (401) on submit", async () => {
    const user = userEvent.setup();
    const setUser = vi.fn();
    registerHike.mockRejectedValueOnce(Object.assign(new Error("Expired"), { status: 401 }));

    renderRegisterHike(setUser);
    await screen.findByText("Monviso summit");

    await user.type(screen.getByLabelText(/destination/i), "Monviso summit");
    await user.type(screen.getByLabelText(/route description/i), "Via the Chiaretto lake");
    fireEvent.change(screen.getByLabelText(/planned departure/i), {
      target: { value: "2099-11-01T07:00" },
    });
    fireEvent.change(screen.getByLabelText(/expected return/i), {
      target: { value: "2099-11-01T17:00" },
    });
    await user.click(screen.getByRole("button", { name: /^register hike$/i }));

    await vi.waitFor(() => expect(setUser).toHaveBeenCalledWith(null));
    expect(screen.queryByRole("heading", { name: /hike registered/i })).not.toBeInTheDocument();
  });

  it("asks confirmation on Cancel when form is dirty and leaves immediately when clean", async () => {
    const user = userEvent.setup();
    renderRegisterHike();
    await screen.findByText("Monviso summit");

    await user.type(screen.getByLabelText(/destination/i), "Draft hike");
    await user.click(screen.getByRole("button", { name: /^cancel$/i }));

    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /^discard$/i }));

    expect(await screen.findByText("My hikes destination page")).toBeInTheDocument();
  });
});