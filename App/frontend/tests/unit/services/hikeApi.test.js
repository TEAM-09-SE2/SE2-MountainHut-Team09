import { API_ORIGIN } from "../../../src/api/apiOrigin";
import {
  fetchActiveHikes,
  completeHike,
  fetchMyHikes,
  fetchPredefinedHikes,
  registerHike,
  updateHikeParty,
} from "../../../src/services/hikeApi";

describe("hikeApi", () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    fetchMock.mockReset();
  });

  it("fetchPredefinedHikes calls GET /api/v1/predefined-hikes with credentials", async () => {
    const payload = [{ id: 1, destination: "Monviso", route: "Via Chiaretto", passagePoints: [] }];
    fetchMock.mockResolvedValueOnce({
      ok: true,
      json: async () => payload,
    });

    const result = await fetchPredefinedHikes();
    expect(result).toEqual(payload);
    expect(fetchMock).toHaveBeenCalledWith(`${API_ORIGIN}/api/v1/predefined-hikes`, {
      method: "GET",
      credentials: "include",
    });
  });

  it("completeHike calls POST /api/v1/hikes/:id/complete with credentials", async () => {
    const completed = {
      id: 18,
      destination: "Monviso",
      completedAt: "2099-11-01T15:20:00.000Z",
      status: "completed",
      overdue: false,
    };
    fetchMock.mockResolvedValueOnce({
      ok: true,
      json: async () => completed,
    });

    const result = await completeHike(18);
    expect(result).toEqual(completed);
    expect(fetchMock).toHaveBeenCalledWith(`${API_ORIGIN}/api/v1/hikes/18/complete`, {
      method: "POST",
      credentials: "include",
    });
  });

  it("registerHike calls POST /api/v1/hikes with JSON body and returns created hike", async () => {
    const body = {
      destination: "Monviso",
      route: "Via Chiaretto",
      passagePoints: [],
      departureAt: "2099-11-01T07:00:00+01:00",
      expectedReturnAt: "2099-11-01T17:00:00+01:00",
    };
    const created = { id: 18, ...body, createdAt: "2099-11-01T05:45:00.000Z" };
    fetchMock.mockResolvedValueOnce({
      ok: true,
      json: async () => created,
    });

    const result = await registerHike(body);
    expect(result).toEqual(created);
    expect(fetchMock).toHaveBeenCalledWith(`${API_ORIGIN}/api/v1/hikes`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify(body),
    });
  });

  it("fetchMyHikes calls GET /api/v1/me/hikes with credentials", async () => {
    fetchMock.mockResolvedValueOnce({
      ok: true,
      json: async () => [],
    });

    await expect(fetchMyHikes()).resolves.toEqual([]);
    expect(fetchMock).toHaveBeenCalledWith(`${API_ORIGIN}/api/v1/me/hikes`, {
      method: "GET",
      credentials: "include",
    });
  });

  it("fetchActiveHikes calls GET /api/v1/staff/hikes/active with credentials", async () => {
    const payload = [{ id: 18, destination: "Monviso summit", overdue: false, missing: false }];
    fetchMock.mockResolvedValueOnce({
      ok: true,
      json: async () => payload,
    });

    await expect(fetchActiveHikes()).resolves.toEqual(payload);
    expect(fetchMock).toHaveBeenCalledWith(`${API_ORIGIN}/api/v1/staff/hikes/active`, {
      method: "GET",
      credentials: "include",
      signal: undefined,
    });
  });

  it("fetchActiveHikes passes the abort signal to fetch, so the request can be cancelled", async () => {
    fetchMock.mockResolvedValueOnce({ ok: true, json: async () => [] });
    const controller = new AbortController();

    await fetchActiveHikes({ signal: controller.signal });

    expect(fetchMock.mock.calls[0][1].signal).toBe(controller.signal);
  });

  it("throws an error enriched with status and code on non-OK responses", async () => {
    fetchMock.mockResolvedValueOnce({
      ok: false,
      status: 409,
      json: async () => ({ error: "OVERLAPPING_HIKE", message: "Overlapping hike" }),
    });

    await expect(registerHike({})).rejects.toMatchObject({
      message: "Overlapping hike",
      status: 409,
      code: "OVERLAPPING_HIKE",
    });
  });

  it("falls back to UNKNOWN_ERROR when error response has invalid JSON", async () => {
    fetchMock.mockResolvedValueOnce({
      ok: false,
      status: 500,
      json: async () => {
        throw new Error("invalid json");
      },
    });

    await expect(fetchMyHikes()).rejects.toMatchObject({
      message: "An unexpected error occurred.",
      status: 500,
      code: "UNKNOWN_ERROR",
    });
  });

  it("updateHikeParty calls PUT /api/v1/hikes/:id/party with JSON body and returns updated hike", async () => {
    const party = {
      partySize: 3,
      partyMembers: [{ firstName: "Marco", lastName: "Neri", phone: "3337654321" }],
    };
    const updated = { id: 18, destination: "Monviso", ...party };
    fetchMock.mockResolvedValueOnce({
      ok: true,
      json: async () => updated,
    });

    const result = await updateHikeParty(18, party);
    expect(result).toEqual(updated);
    expect(fetchMock).toHaveBeenCalledWith(`${API_ORIGIN}/api/v1/hikes/18/party`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify(party),
    });
  });
});