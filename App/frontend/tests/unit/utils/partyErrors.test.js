import {
  PARTY_INVALID_MESSAGE,
  describePartyUpdateError,
  isPartyInputMessage,
} from "../../../src/utils/partyErrors";

describe("partyErrors", () => {
  describe("isPartyInputMessage", () => {
    it("identifies backend 400 validation messages about party fields", () => {
      expect(isPartyInputMessage("partySize must be a positive integer")).toBe(true);
      expect(isPartyInputMessage("partyMembers cannot exceed partySize - 1")).toBe(true);
      expect(isPartyInputMessage("Each party member must be an object")).toBe(true);
      expect(isPartyInputMessage("Unknown field in party member: role")).toBe(true);
      expect(isPartyInputMessage("firstName is required")).toBe(true);
      expect(isPartyInputMessage("lastName is too long")).toBe(true);
      expect(isPartyInputMessage("Phone number must contain only digits")).toBe(true);
      expect(isPartyInputMessage("destination is required")).toBe(false);
      expect(isPartyInputMessage()).toBe(false);
    });
  });

  describe("describePartyUpdateError", () => {
    it("maps 401 and PASSWORD_CHANGE_REQUIRED to auth handoffs", () => {
      expect(describePartyUpdateError({ status: 401 })).toEqual({ auth: "login" });
      expect(describePartyUpdateError({ code: "PASSWORD_CHANGE_REQUIRED" })).toEqual({
        auth: "password",
      });
    });

    it("marks 422, 409, and 404 as final stale states", () => {
      expect(describePartyUpdateError({ status: 422, code: "DEPARTURE_IN_PAST" })).toEqual({
        final: true,
        message: "This hike has already started, so its party can no longer be changed.",
      });
      expect(describePartyUpdateError({ status: 409, code: "HIKE_ALREADY_COMPLETED" })).toEqual({
        final: true,
        message: "This hike has been completed or cancelled, so its party can no longer be changed.",
      });
      expect(describePartyUpdateError({ status: 404, code: "HIKE_NOT_FOUND" })).toEqual({
        final: true,
        message: "We could not find this hike among your hikes.",
      });
    });

    it("maps 403, 400, network, and 5xx errors without marking them final", () => {
      expect(describePartyUpdateError({ status: 403 })).toEqual({
        message: "Only hikers can change the party of a hike.",
      });
      expect(
        describePartyUpdateError({ status: 400, message: "partySize must be positive" }),
      ).toEqual({
        message: PARTY_INVALID_MESSAGE,
      });
      expect(describePartyUpdateError({ status: 400, message: "Invalid JSON" })).toEqual({
        message: "Some values are not valid. Check the party and try again.",
      });
      expect(describePartyUpdateError({})).toEqual({
        message:
          "We could not reach the server. The party has not been saved: check your connection and try again.",
      });
      expect(describePartyUpdateError({ status: 500 })).toEqual({
        message: "Something went wrong on our side. The party has not been saved: please try again.",
      });
    });
  });
});