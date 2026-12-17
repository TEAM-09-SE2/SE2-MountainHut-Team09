import {
  describeActiveHikesError,
  describeCompleteHikeError,
  describeLoadError,
  describeMyHikesError,
  describeRegisterError,
} from "../../../src/utils/hikeErrors";

describe("hikeErrors", () => {
  describe("describeRegisterError", () => {
    it("maps DEPARTURE_IN_PAST and RETURN_IN_PAST to their respective fields", () => {
      expect(describeRegisterError({ code: "DEPARTURE_IN_PAST" })).toEqual({
        field: "departureAt",
        message: "The departure must be in the future.",
      });
      expect(describeRegisterError({ code: "RETURN_IN_PAST" })).toEqual({
        field: "expectedReturnAt",
        message: "The expected return must be in the future.",
      });
    });

    it("maps 400 party validation messages to the party section", () => {
      const result = describeRegisterError({
        status: 400,
        message: "partyMembers cannot have more members than partySize - 1",
      });
      expect(result.field).toBe("party");
      expect(result.message).toMatch(/members need a number of people/i);
    });

    it("maps 409 OVERLAPPING_HIKE to a form-level conflict message", () => {
      const result = describeRegisterError({ status: 409, code: "OVERLAPPING_HIKE" });
      expect(result.field).toBeUndefined();
      expect(result.message).toMatch(/already have a hike registered/i);
    });

    it("maps 401 and PASSWORD_CHANGE_REQUIRED to auth handoffs", () => {
      expect(describeRegisterError({ status: 401 })).toEqual({ auth: "login" });
      expect(describeRegisterError({ code: "PASSWORD_CHANGE_REQUIRED" })).toEqual({
        auth: "password",
      });
    });

    it("maps 403 / FORBIDDEN_ROLE", () => {
      expect(describeRegisterError({ status: 403, code: "FORBIDDEN_ROLE" })).toEqual({
        message: "Only hikers can register a hike.",
      });
    });

    it("maps 400 INVALID_INPUT messages to specific form fields", () => {
      expect(
        describeRegisterError({ status: 400, message: "destination must be 1-200 chars" }).field,
      ).toBe("destination");
      expect(
        describeRegisterError({ status: 400, message: "route must be 1-1000 chars" }).field,
      ).toBe("route");
      expect(
        describeRegisterError({ status: 400, message: "passagePoints must have at most 20" }).field,
      ).toBe("passagePointsList");
      expect(
        describeRegisterError({ status: 400, message: "Each passage point must be valid" }).field,
      ).toBe("passagePointsList");
      expect(
        describeRegisterError({
          status: 400,
          message: "expectedReturnAt must be after departureAt",
        }).field,
      ).toBe("expectedReturnAt");
      expect(
        describeRegisterError({ status: 400, message: "departureAt is invalid" }).field,
      ).toBe("departureAt");
      expect(describeRegisterError({ status: 400, message: "Malformed JSON" })).toEqual({
        message: "Some values are not valid. Check the form and try again.",
      });
    });

    it("handles network failures and 5xx server errors without losing user input", () => {
      expect(describeRegisterError({}).message).toMatch(/could not reach the server/i);
      expect(describeRegisterError({ status: 500 }).message).toMatch(/has not been saved/i);
    });
  });

  describe("describeLoadError & describeMyHikesError", () => {
    it("describes predefined hikes loading errors", () => {
      expect(describeLoadError({})).toBe("We could not load the proposed hikes.");
      expect(describeLoadError({ status: 403 })).toBe("Only hikers can see the proposed hikes.");
      expect(describeLoadError({ status: 500 })).toBe(
        "The proposed hikes are not available right now.",
      );
    });

    it("describes My Hikes loading errors", () => {
      expect(describeMyHikesError({})).toMatch(/could not reach the server/i);
      expect(describeMyHikesError({ status: 403 })).toBe("Only hikers can see registered hikes.");
      expect(describeMyHikesError({ status: 502 })).toMatch(/Something went wrong on our side/i);
    });
  });

  describe("describeActiveHikesError", () => {
    it("describes a network failure", () => {
      expect(describeActiveHikesError({})).toBe(
        "We could not reach the server. Check your connection and try again.",
      );
    });

    it("tells that only staff can see the list on 403", () => {
      expect(describeActiveHikesError({ status: 403 })).toBe("Only staff can see the active hikes.");
    });

    it("describes a server error on 5xx", () => {
      expect(describeActiveHikesError({ status: 503 })).toBe(
        "Something went wrong on our side while loading the active hikes.",
      );
    });

    it("shows the API message for any other refusal", () => {
      expect(describeActiveHikesError({ status: 429, message: "Too many requests" })).toBe(
        "Too many requests",
      );
    });

    it("falls back to a generic message when the API gives none", () => {
      expect(describeActiveHikesError({ status: 404, message: "" })).toBe(
        "Unable to load the active hikes.",
      );
    });
  });

  describe("describeCompleteHikeError", () => {
    it("maps 401 and PASSWORD_CHANGE_REQUIRED to auth handoffs", () => {
      expect(describeCompleteHikeError({ status: 401 })).toEqual({ auth: "login" });
      expect(describeCompleteHikeError({ code: "PASSWORD_CHANGE_REQUIRED" })).toEqual({
        auth: "password",
      });
    });

    it("maps 403, 404, 409 and 400 errors to user-friendly messages", () => {
      expect(describeCompleteHikeError({ status: 403, code: "FORBIDDEN_ROLE" })).toEqual({
        message: "Only hikers can mark a hike as completed.",
      });
      expect(describeCompleteHikeError({ status: 409, code: "HIKE_ALREADY_COMPLETED" })).toEqual({
        message: "This hike has already been marked as completed or cancelled.",
      });
      expect(describeCompleteHikeError({ status: 404, code: "HIKE_NOT_FOUND" })).toEqual({
        message: "This hike could not be found or does not belong to your account.",
      });
      expect(describeCompleteHikeError({ status: 400 })).toEqual({
        message: "The selected hike is not valid.",
      });
    });

    it("handles network errors and 5xx responses", () => {
      expect(describeCompleteHikeError({}).message).toMatch(/could not reach the server/i);
      expect(describeCompleteHikeError({ status: 500 }).message).toMatch(
        /Something went wrong on our side/i,
      );
    });
  });
});
