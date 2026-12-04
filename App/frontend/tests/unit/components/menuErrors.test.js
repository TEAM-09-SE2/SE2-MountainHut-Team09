import { describeMenuError } from "../../../src/components/menu/menuErrors";
import { ApiError } from "../../../src/api/ApiError";

const apiError = (status, code, message = "") => new ApiError(status, code, message);

describe("MH-10 describeMenuError", () => {
  it("reports an unreachable server and offers a retry", () => {
    const network = new TypeError("Failed to fetch");

    expect(describeMenuError(network)).toEqual({
      message: "We could not reach the server. Check your connection and try again.",
      retry: true,
    });
    expect(describeMenuError(network, { saving: true })).toEqual({
      message:
        "We could not reach the server, so the menu was not saved. Check your connection and try again.",
      retry: true,
    });
  });

  it("asks to log in again on 401, telling to copy the text only while saving", () => {
    const expired = apiError(401, "NOT_AUTHENTICATED");

    expect(describeMenuError(expired)).toEqual({
      message: "Your session has expired. Log in again to manage the menus.",
      login: true,
    });
    expect(describeMenuError(expired, { saving: true })).toEqual({
      message: "Your session has expired, so the menu was not saved. Copy your text, then log in again.",
      login: true,
    });
  });

  it("explains on 403 that only staff can manage menus, without a retry", () => {
    expect(describeMenuError(apiError(403, "FORBIDDEN"), { saving: true })).toEqual({
      message: "Only employees and the warden can manage menus.",
    });
  });

  it("marks a slot that has already started", () => {
    expect(describeMenuError(apiError(422, "SLOT_STARTED"), { saving: true })).toEqual({
      message: "This slot has already started, so its menu can no longer be changed.",
      started: true,
    });
  });

  it("marks a slot that no longer exists and asks to reload the day", () => {
    const missing = apiError(404, "SLOT_NOT_FOUND");

    expect(describeMenuError(missing)).toEqual({
      message: "This slot no longer exists. Reload the day to see its current slots.",
      missing: true,
    });
    expect(describeMenuError(missing, { saving: true })).toEqual({
      message:
        "This slot no longer exists, so the menu was not saved. Reload the day to see its current slots.",
      missing: true,
    });
  });

  it("explains a rejected menu on 400 while saving", () => {
    expect(describeMenuError(apiError(400, "VALIDATION_ERROR"), { saving: true })).toEqual({
      message:
        "The menu was not saved: it is longer than 5,000 characters or contains characters that cannot be saved.",
    });
  });

  it("uses the API message for a 400 outside a save", () => {
    expect(describeMenuError(apiError(400, "VALIDATION_ERROR", "Invalid date"))).toEqual({
      message: "Invalid date",
      retry: true,
    });
  });

  it.each([500, 503])("reports a server error (%i) and offers a retry", (status) => {
    expect(describeMenuError(apiError(status, "SERVER_ERROR"))).toEqual({
      message: "Something went wrong on our side. Please try again.",
      retry: true,
    });
    expect(describeMenuError(apiError(status, "SERVER_ERROR"), { saving: true })).toEqual({
      message: "Something went wrong on our side, so the menu was not saved. Please try again.",
      retry: true,
    });
  });

  it("falls back to a generic message when the API gives none", () => {
    expect(describeMenuError(apiError(409, "CONFLICT"))).toEqual({
      message: "Something went wrong. Please try again.",
      retry: true,
    });
  });
});
