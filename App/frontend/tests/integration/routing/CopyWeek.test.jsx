import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import App from "../../../src/App";
import { fetchCurrentUser } from "../../../src/services/authApi";

vi.mock("../../../src/services/authApi", () => ({
  fetchCurrentUser: vi.fn(), loginUser: vi.fn(), logoutUser: vi.fn(),
  changePassword: vi.fn(), registerUser: vi.fn(),
}));

const EMPLOYEE = {
  id: 7, firstName: "Ada", lastName: "Lovelace", email: "ada@example.com", role: "employee", mustChangePassword: false,
};

beforeEach(() => {
  window.history.replaceState({}, "", "/");
  fetchCurrentUser.mockResolvedValue(EMPLOYEE);
  //Every week is empty: the page only needs answers to show the copy
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => [] }));
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("Copy a week routing integration", () => {
  it("opens the protected slot capacity page on 'Copy a week' from the staff home", async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(await screen.findByRole("button", { name: "Copy a weekly schedule" }));

    expect(window.location.pathname + window.location.search).toBe("/staff/slots?mode=copy");
    expect(await screen.findByRole("tab", { name: "Copy a week" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByText("Choose the week to fill")).toBeInTheDocument();
  });
});
