import { API_ORIGIN } from "../../../src/api/apiOrigin";
import { fetchOccupancy, OCCUPANCY_TIMEOUT_MS } from "../../../src/services/occupancyApi";

const FROM = "2026-11-30";
const TO = "2026-12-06";
const SLOT = {
  id: 5,
  startAt: "2026-12-03T11:00:00Z",
  endAt: "2026-12-03T12:00:00Z",
  totalSeats: 8,
  bookedSeats: 9,
  freeSeats: -1,
  reservationCount: 2,
  tables: [{ tableNumber: 1, seats: 8, bookedSeats: 9, freeSeats: -1 }],
};

function waitForAbort(_url, { signal }) {
  return new Promise((_resolve, reject) => {
    signal.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")), { once: true });
  });
}

beforeEach(() => {
  vi.stubGlobal("fetch", vi.fn());
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("fetchOccupancy", () => {
  it("makes a credentialed GET for the inclusive range and preserves the snapshot", async () => {
    fetch.mockResolvedValue(Response.json([SLOT]));

    await expect(fetchOccupancy(FROM, TO)).resolves.toEqual([SLOT]);
    expect(fetch).toHaveBeenCalledExactlyOnceWith(
      `${API_ORIGIN}/api/v1/staff/occupancy?from=${FROM}&to=${TO}`,
      { method: "GET", credentials: "include", signal: expect.any(AbortSignal) },
    );
  });

  it("keeps the HTTP status, server code and message of a rejected request", async () => {
    fetch.mockResolvedValue(Response.json(
      { error: "PASSWORD_CHANGE_REQUIRED", message: "Change your password." }, { status: 403 },
    ));

    await expect(fetchOccupancy(FROM, TO)).rejects.toMatchObject({
      status: 403,
      code: "PASSWORD_CHANGE_REQUIRED",
      message: "Change your password.",
    });
  });

  it("retains the response status when an error body is not JSON", async () => {
    fetch.mockResolvedValue(new Response("Service unavailable", { status: 503 }));

    await expect(fetchOccupancy(FROM, TO)).rejects.toMatchObject({ status: 503, code: "UNKNOWN_ERROR" });
  });

  it.each([
    ["an object instead of an array", { slots: [SLOT] }],
    ["an invalid slot date", [{ ...SLOT, startAt: "unknown" }]],
    ["a missing booking count", [{ ...SLOT, reservationCount: undefined }]],
    ["a malformed nested table", [{ ...SLOT, tables: [{ ...SLOT.tables[0], freeSeats: "1" }] }]],
  ])("rejects %s", async (_description, body) => {
    fetch.mockResolvedValue(Response.json(body));

    await expect(fetchOccupancy(FROM, TO)).rejects.toMatchObject({ status: 200, code: "INVALID_RESPONSE" });
  });

  it("rejects a successful response with invalid JSON", async () => {
    fetch.mockResolvedValue(new Response("not JSON"));

    await expect(fetchOccupancy(FROM, TO)).rejects.toMatchObject({ status: 200, code: "INVALID_RESPONSE" });
  });

  it("reports caller cancellation as AbortError", async () => {
    const controller = new AbortController();
    fetch.mockImplementation(waitForAbort);
    const request = fetchOccupancy(FROM, TO, { signal: controller.signal });

    controller.abort();

    await expect(request).rejects.toMatchObject({ name: "AbortError" });
  });

  it("reports an aborted request at the deadline as TIMEOUT", async () => {
    vi.useFakeTimers();
    fetch.mockImplementation(waitForAbort);
    const request = fetchOccupancy(FROM, TO);
    const result = expect(request).rejects.toMatchObject({ code: "TIMEOUT" });

    await vi.advanceTimersByTimeAsync(OCCUPANCY_TIMEOUT_MS);
    await result;
  });
});
