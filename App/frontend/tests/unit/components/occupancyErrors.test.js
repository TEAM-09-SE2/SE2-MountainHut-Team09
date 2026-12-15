import { describeOccupancyError } from "../../../src/components/occupancy/occupancyErrors";

describe("describeOccupancyError", () => {
  it.each([
    ["timeout", { code: "TIMEOUT" }, "retry", /took too long/i],
    ["network failure", new TypeError("Failed to fetch"), "retry", /check your connection/i],
    ["expired session", { status: 401 }, "login", /session has expired/i],
    ["temporary password", { status: 403, code: "PASSWORD_CHANGE_REQUIRED" }, "changePassword", /temporary password/i],
    ["invalid period", { status: 400 }, "today", /period cannot be shown/i],
    ["invalid response", { status: 200, code: "INVALID_RESPONSE" }, "retry", /numbers we could not read/i],
    ["server failure", { status: 500 }, "retry", /went wrong on our side/i],
  ])("offers the right action for %s", (_description, error, action, message) => {
    expect(describeOccupancyError(error)).toEqual({ message: expect.stringMatching(message), [action]: true });
  });

  it("explains staff-only access without offering a retry", () => {
    expect(describeOccupancyError({ status: 403 })).toEqual({
      message: expect.stringMatching(/only employees and the warden/i),
    });
  });
});
