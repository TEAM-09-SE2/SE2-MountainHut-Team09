import { afterEach, beforeEach, describe, it, mock } from "node:test";
import assert from "node:assert/strict";

import errorHandler from "../../../src/middlewares/ErrorHandler.js";
import {
  BadRequestError,
  ErrorClass,
  NotFoundError,
  UnprocessableEntityError,
} from "../../../src/errors/ErrorClass.js";

function handle(error, { headersSent = false } = {}) {
  const response = {
    headersSent,
    status: mock.fn(function () { return this; }),
    json: mock.fn(),
  };
  const next = mock.fn();
  errorHandler(error, {}, response, next);
  return {
    next,
    status: response.status.mock.calls[0]?.arguments[0],
    body: response.json.mock.calls[0]?.arguments[0],
    response,
  };
}

function bodyParserError(type, status, message = "parser failure") {
  return Object.assign(new Error(message), { type, status, statusCode: status, expose: true });
}

function uriError(status) {
  const error = new URIError("URI malformed");
  if (status !== undefined) error.status = status;
  return error;
}

void describe("errorHandler_unit (MH-10)", () => {
  beforeEach(() => {
    mock.method(console, "error", () => {});
  });

  afterEach(() => {
    mock.restoreAll();
  });

  // Verifies an error after the response has started is passed on to Express instead of writing a second response.
  void it("passes the error on when the headers were already sent", () => {
    const error = new NotFoundError("The slot does not exist.", "SLOT_NOT_FOUND");
    const { next, response } = handle(error, { headersSent: true });

    assert.deepEqual(next.mock.calls[0].arguments, [error]);
    assert.equal(response.status.mock.callCount(), 0);
    assert.equal(response.json.mock.callCount(), 0);
  });

  // Verifies every handled error is logged on the server.
  void it("logs the error on the server", () => {
    const error = new Error("boom");

    handle(error);

    assert.deepEqual(console.error.mock.calls[0].arguments, ["Request failed:", error]);
  });

  for (const [name, error, status] of [
    ["400 INVALID_INPUT", new BadRequestError("menu must be a string or null.", "INVALID_INPUT"), 400],
    ["404 SLOT_NOT_FOUND", new NotFoundError("The slot does not exist.", "SLOT_NOT_FOUND"), 404],
    ["422 SLOT_STARTED", new UnprocessableEntityError("The slot has already started.", "SLOT_STARTED"), 422],
  ]) {
    // Verifies an application error keeps its own status, code and message.
    void it(`answers an application error with ${name}`, () => {
      const { status: sent, body, next } = handle(error);

      assert.equal(sent, status);
      assert.deepEqual(body, { error: error.code, message: error.message });
      assert.equal(next.mock.callCount(), 0);
    });
  }

  // Verifies an application error wins even when it also carries a body parser type.
  void it("prefers the application error over a parser type on the same error", () => {
    const error = Object.assign(new ErrorClass("Custom", 409, "CUSTOM"), { type: "entity.too.large", status: 413 });

    const { status, body } = handle(error);

    assert.equal(status, 409);
    assert.deepEqual(body, { error: "CUSTOM", message: "Custom" });
  });

  // Verifies a path parameter Express cannot decode returns 400 INVALID_INPUT.
  void it("answers a URL decoding error with 400 INVALID_INPUT", () => {
    const { status, body } = handle(uriError(400));

    assert.equal(status, 400);
    assert.deepEqual(body, { error: "INVALID_INPUT", message: "A URL path parameter contains invalid encoding." });
  });

  // Verifies a URIError that did not come from Express routing is treated as a server error.
  void it("answers a URIError without status 400 with 500 INTERNAL_ERROR", () => {
    for (const status of [undefined, 500]) {
      const result = handle(uriError(status));

      assert.equal(result.status, 500);
      assert.equal(result.body.error, "INTERNAL_ERROR");
    }
  });

  for (const [type, status, expected] of [
    ["entity.parse.failed", 400, { status: 400, error: "INVALID_INPUT", message: "The request body contains malformed JSON." }],
    ["entity.too.large", 413, { status: 413, error: "PAYLOAD_TOO_LARGE", message: "The request body exceeds the allowed size." }],
    ["charset.unsupported", 415, { status: 415, error: "UNSUPPORTED_MEDIA_TYPE", message: "The request body uses an unsupported charset or content encoding." }],
    ["encoding.unsupported", 415, { status: 415, error: "UNSUPPORTED_MEDIA_TYPE", message: "The request body uses an unsupported charset or content encoding." }],
  ]) {
    // Verifies a known body parser failure gets its own status, code and fixed message.
    void it(`answers the body parser error ${type} with ${expected.status} ${expected.error}`, () => {
      const result = handle(bodyParserError(type, status, "internal parser detail"));

      assert.equal(result.status, expected.status);
      assert.deepEqual(result.body, { error: expected.error, message: expected.message });
    });
  }

  // Verifies a body that cannot be read, such as a truncated gzip body, returns 400 INVALID_INPUT.
  void it("answers an unreadable body with status 400 and no known type with 400 INVALID_INPUT", () => {
    for (const type of [undefined, "request.aborted", "request.size.invalid"]) {
      const result = handle(bodyParserError(type, 400, "unexpected end of file"));

      assert.equal(result.status, 400);
      assert.deepEqual(result.body, { error: "INVALID_INPUT", message: "The request body could not be read." });
    }
  });

  // Verifies other errors return 500 without exposing their message to the client.
  void it("answers any other error with 500 INTERNAL_ERROR and hides its message", () => {
    for (const error of [
      new Error("password authentication failed for user mh"),
      bodyParserError("stream.not.readable", 500, "stream is not readable"),
      bodyParserError(undefined, 404, "not found"),
      new TypeError("Cannot read properties of undefined"),
    ]) {
      const result = handle(error);

      assert.equal(result.status, 500);
      assert.deepEqual(result.body, { error: "INTERNAL_ERROR", message: "An unexpected server error occurred." });
    }
  });
});
