import { copyWeek, getReservationsByDate } from "../../../src/api/slotsApi";
import { ApiError } from "../../../src/api/ApiError";

const COPY = { sourceWeekStart: "2026-12-07", targetWeekStart: "2026-12-14", weeks: 2, copyMenus: true };

//A fetch answer with this status and JSON body
const answer = (status, body) => ({
  ok: status >= 200 && status < 300,
  status,
  json: async () => body,
});

describe("slots API client", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("sends the copy of a week as a JSON POST with the session cookie", async () => {
    const created = { createdSlots: [{ id: 41 }], replacedSlots: 0 };
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(answer(201, created)));

    await expect(copyWeek(COPY)).resolves.toEqual(created);
    expect(fetch).toHaveBeenCalledWith("http://localhost:4000/api/v1/slots/copy-week", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(COPY),
    });
  });

  it("throws an ApiError with the status, code and message of the API, or a fallback message", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(answer(409, { error: "SLOT_OVERLAP", message: "A copied slot overlaps." }))
        .mockResolvedValueOnce({
          ok: false,
          status: 502,
          json: async () => {
            throw new SyntaxError("Unexpected token <");
          },
        }),
    );

    const refused = await copyWeek(COPY).catch((thrown) => thrown);
    expect(refused).toBeInstanceOf(ApiError);
    expect(refused).toMatchObject({ status: 409, code: "SLOT_OVERLAP", message: "A copied slot overlaps." });
    await expect(copyWeek(COPY)).rejects.toMatchObject({ status: 502, code: undefined, message: "Request failed" });
  });

  it("asks the staff bookings of a day, of every status", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(answer(200, [])));

    await expect(getReservationsByDate("2026-12-14")).resolves.toEqual([]);
    expect(fetch).toHaveBeenCalledWith("http://localhost:4000/api/v1/reservations?date=2026-12-14", {
      method: "GET",
      credentials: "include",
    });
  });
});
