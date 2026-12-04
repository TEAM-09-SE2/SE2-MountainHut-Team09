import { ApiError } from "../../../src/api/ApiError";
import { copyWeekErrorMessage } from "../../../src/components/slots/copyWeekErrors";

describe("copyWeekErrorMessage", () => {
  //The known codes and network failures are shown by the panel tests
  it("explains the errors that have no message of their own", () => {
    expect(copyWeekErrorMessage(new ApiError(500, "INTERNAL_ERROR", "db down")).message).toBe(
      "Something went wrong on the server. Nothing was changed: try again later.",
    );
    expect(copyWeekErrorMessage(new ApiError(400, "INVALID_INPUT", "weeks must be an integer"))).toEqual({
      field: null,
      message: "weeks must be an integer",
    });
    expect(copyWeekErrorMessage(new ApiError(400, "INVALID_INPUT", "")).message).toBe(
      "The week could not be copied. Nothing was changed.",
    );
  });
});
