import { API_ORIGIN } from "../../../src/api/apiOrigin";
import {
  fetchPreviousMenus,
  fetchSlotWithMenu,
  saveSlotMenu,
} from "../../../src/services/menuApi";

const API = `${API_ORIGIN}/api/v1`;

afterEach(() => vi.restoreAllMocks());

describe("menuApi", () => {
  it("reads a slot with its menu using the staff session", async () => {
    const slot = { id: 7, menu: null, tables: [] };
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(Response.json(slot));

    await expect(fetchSlotWithMenu(7)).resolves.toEqual(slot);
    expect(fetchMock).toHaveBeenCalledWith(`${API}/slots/7`, {
      method: "GET",
      credentials: "include",
    });
  });

  it("reads previous menus in the order returned by the API", async () => {
    const menus = [
      { menu: "Soup", lastSlot: { id: 8, startAt: "2030-11-21T12:00:00Z" } },
      { menu: "Pasta", lastSlot: { id: 7, startAt: "2030-11-20T12:00:00Z" } },
    ];
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(Response.json(menus));

    await expect(fetchPreviousMenus()).resolves.toEqual(menus);
    expect(fetchMock).toHaveBeenCalledWith(`${API}/staff/menus`, {
      method: "GET",
      credentials: "include",
    });
  });

  it.each([
    ["  **Soup**\n- Bread  ", "**Soup**\n- Bread"],
    [null, null],
  ])("sends %j to the selected slot and returns the persisted menu", async (input, menu) => {
    const saved = { slotId: 7, menu };
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(Response.json(saved));

    await expect(saveSlotMenu(7, input)).resolves.toEqual(saved);
    expect(fetchMock).toHaveBeenCalledWith(`${API}/slots/7/menu`, {
      method: "PUT",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ menu: input }),
    });
  });

  it.each([
    [400, "INVALID_INPUT"],
    [401, "NOT_AUTHENTICATED"],
    [403, "FORBIDDEN_ROLE"],
    [404, "SLOT_NOT_FOUND"],
    [422, "SLOT_STARTED"],
  ])("preserves status %i and error code %s", async (status, code) => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      Response.json({ error: code, message: "Request rejected." }, { status }),
    );

    await expect(saveSlotMenu(7, "Soup")).rejects.toMatchObject({
      status,
      code,
      message: "Request rejected.",
    });
  });

  it("provides fallback error details for a non-JSON response", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("Bad gateway", { status: 502 }));

    await expect(fetchPreviousMenus()).rejects.toMatchObject({
      status: 502,
      code: "UNKNOWN_ERROR",
      message: "An unexpected error occurred.",
    });
  });

  it("preserves a network failure", async () => {
    const failure = new TypeError("Network unavailable");
    vi.spyOn(globalThis, "fetch").mockRejectedValue(failure);

    await expect(fetchSlotWithMenu(7)).rejects.toBe(failure);
  });
});
