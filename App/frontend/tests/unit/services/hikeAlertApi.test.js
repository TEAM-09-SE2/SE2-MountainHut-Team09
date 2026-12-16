import { API_ORIGIN } from "../../../src/api/apiOrigin";
import { fetchHikeAlerts } from "../../../src/services/hikeAlertApi";

describe("hikeAlertApi (MH-24)", () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    fetchMock.mockReset();
  });

  it("calls GET /api/v1/staff/hike-alerts with the session cookie", async () => {
    const alerts = [{ id: 4, kind: "missing", hoursLate: 2 }];
    fetchMock.mockResolvedValueOnce({ ok: true, json: async () => alerts });

    await expect(fetchHikeAlerts()).resolves.toEqual(alerts);
    expect(fetchMock).toHaveBeenCalledWith(`${API_ORIGIN}/api/v1/staff/hike-alerts`, {
      method: "GET",
      credentials: "include",
    });
  });

  it("throws the API error with its status and code", async () => {
    fetchMock.mockResolvedValueOnce({
      ok: false,
      status: 403,
      json: async () => ({ error: "FORBIDDEN_ROLE", message: "Staff only." }),
    });

    await expect(fetchHikeAlerts()).rejects.toMatchObject({
      message: "Staff only.",
      status: 403,
      code: "FORBIDDEN_ROLE",
    });
  });

  it("throws a generic error when the answer is not JSON", async () => {
    fetchMock.mockResolvedValueOnce({
      ok: false,
      status: 502,
      json: async () => {
        throw new SyntaxError("Unexpected token <");
      },
    });

    await expect(fetchHikeAlerts()).rejects.toMatchObject({
      message: "An unexpected error occurred.",
      status: 502,
      code: "UNKNOWN_ERROR",
    });
  });

  it("lets a network error through", async () => {
    fetchMock.mockRejectedValueOnce(new TypeError("Failed to fetch"));

    await expect(fetchHikeAlerts()).rejects.toThrow("Failed to fetch");
  });
});
