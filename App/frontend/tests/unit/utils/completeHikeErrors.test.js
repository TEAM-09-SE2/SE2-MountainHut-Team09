import { describeCompleteHikeError } from "../../../src/utils/hikeErrors";

const apiError = (status, code, message) => ({ status, code, message });

describe("describeCompleteHikeError (MH-22)", () => {
  it("sends a hiker with a temporary password to the password change, not to the role message", () => {
    expect(describeCompleteHikeError(apiError(403, "PASSWORD_CHANGE_REQUIRED"))).toEqual({
      auth: "password",
    });
  });

  it("sends an expired session to the login page whatever the code", () => {
    expect(describeCompleteHikeError(apiError(401, "NOT_AUTHENTICATED"))).toEqual({ auth: "login" });
    expect(describeCompleteHikeError(apiError(401, "UNKNOWN_ERROR"))).toEqual({ auth: "login" });
  });

  it.each([
    { code: "FORBIDDEN_ROLE", status: undefined, message: "Only hikers can mark a hike as completed." },
    { code: "UNKNOWN_ERROR", status: 403, message: "Only hikers can mark a hike as completed." },
    {
      code: "HIKE_ALREADY_COMPLETED",
      status: undefined,
      message: "This hike has already been marked as completed or cancelled.",
    },
    {
      code: "UNKNOWN_ERROR",
      status: 409,
      message: "This hike has already been marked as completed or cancelled.",
    },
    {
      code: "HIKE_NOT_FOUND",
      status: undefined,
      message: "This hike could not be found or does not belong to your account.",
    },
    {
      code: "UNKNOWN_ERROR",
      status: 404,
      message: "This hike could not be found or does not belong to your account.",
    },
    { code: "INVALID_INPUT", status: 400, message: "The selected hike is not valid." },
  ])("explains $code ($status) by its code or by its status", ({ code, status, message }) => {
    expect(describeCompleteHikeError(apiError(status, code))).toEqual({ message });
  });

  it.each([502, 503])("says the problem is on the server side for %s", (status) => {
    expect(describeCompleteHikeError(apiError(status, "UNKNOWN_ERROR"))).toEqual({
      message: "Something went wrong on our side. Please try again.",
    });
  });

  it("treats a request that never reached the server as a network error", () => {
    expect(describeCompleteHikeError(new TypeError("Failed to fetch"))).toEqual({
      message: "We could not reach the server. Check your connection and try again.",
    });
  });

  it("shows the API message for any other refusal, or a generic text when there is none", () => {
    expect(
      describeCompleteHikeError(apiError(422, "SOMETHING_NEW", "The hut is closed today.")),
    ).toEqual({ message: "The hut is closed today." });
    expect(describeCompleteHikeError(apiError(422, "SOMETHING_NEW", ""))).toEqual({
      message: "Could not update the hike status. Please try again.",
    });
  });
});
