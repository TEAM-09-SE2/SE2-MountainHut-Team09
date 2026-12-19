import { afterEach, describe, it, mock } from "node:test";
import assert from "node:assert/strict";

import hikeController from "../../../src/controllers/hike.controller.js";
import hikeService from "../../../src/services/hike.service.js";
import { ConflictError } from "../../../src/errors/ErrorClass.js";

afterEach(() => {
  mock.reset();
});

function createResponse() {
  return {
    status: mock.fn(function (statusCode) {
      this.statusCode = statusCode;
      return this;
    }),
    json: mock.fn(function (body) {
      this.body = body;
      return this;
    }),
  };
}

const hiker = { id: 4, email: "anna@example.com", role: "hiker" };

const registeredHike = {
  id: 18,
  destination: "Monviso summit",
  route: "Via the Chiaretto lake",
  passagePoints: ["Chiaretto lake", "Viso Mozzo"],
  departureAt: "2099-11-01T06:00:00.000Z",
  expectedReturnAt: "2099-11-01T16:00:00.000Z",
  createdAt: "2099-11-01T05:45:00.000Z",
};

void describe("hikeController.getPredefinedHikes", () => {
  // Verifies the predefined hikes of the service are sent with 200.
  void it("answers 200 with the predefined hikes", async () => {
    const predefined = [{ id: 1, destination: "Monviso summit", route: "Via the lake", passagePoints: [] }];
    mock.method(hikeService, "getPredefinedHikes", async () => predefined);
    const res = createResponse();

    await hikeController.getPredefinedHikes({ user: hiker }, res);

    assert.equal(res.statusCode, 200);
    assert.deepEqual(res.body, predefined);
  });
});

void describe("hikeController.registerHike", () => {
  // Verifies the body is registered for the logged-in hiker and the created hike is sent with 201.
  void it("registers the hike for the logged-in hiker and answers 201", async () => {
    const registerMock = mock.method(hikeService, "registerHike", async () => registeredHike);
    const body = { destination: "Monviso summit", route: "Via the Chiaretto lake" };
    const res = createResponse();

    await hikeController.registerHike({ user: hiker, body }, res);

    assert.deepEqual(registerMock.mock.calls[0].arguments, [4, body]);
    assert.equal(res.statusCode, 201);
    assert.deepEqual(res.body, registeredHike);
  });

  // Verifies a service error reaches the error handler and no response is sent.
  void it("propagates service errors without answering", async () => {
    const failure = new ConflictError("You already have an overlapping hike registered in this time window.", "OVERLAPPING_HIKE");
    mock.method(hikeService, "registerHike", async () => {
      throw failure;
    });
    const res = createResponse();

    await assert.rejects(hikeController.registerHike({ user: hiker, body: {} }, res), (error) => error === failure);
    assert.equal(res.status.mock.callCount(), 0);
    assert.equal(res.json.mock.callCount(), 0);
  });
});

void describe("hikeController.getMyHikes", () => {
  // Verifies only the hikes of the logged-in hiker are requested and sent with 200.
  void it("answers 200 with the hikes of the logged-in hiker", async () => {
    const listMock = mock.method(hikeService, "getMyHikes", async () => [registeredHike]);
    const res = createResponse();

    await hikeController.getMyHikes({ user: hiker }, res);

    assert.deepEqual(listMock.mock.calls[0].arguments, [4]);
    assert.equal(res.statusCode, 200);
    assert.deepEqual(res.body, [registeredHike]);
  });
});

void describe("hikeController.completeHike", () => {
  // Verifies the hike id and logged-in hiker id are passed to the service and answered with 200.
  void it("completes the hike for the logged-in hiker and answers 200", async () => {
    const completed = {
      ...registeredHike,
      completedAt: "2099-11-01T15:20:00.000Z",
      status: "completed",
      overdue: false,
    };
    const completeMock = mock.method(hikeService, "completeHike", async () => completed);
    const res = createResponse();

    await hikeController.completeHike({ user: hiker, params: { id: "18" } }, res);

    assert.deepEqual(completeMock.mock.calls[0].arguments, [4, "18"]);
    assert.equal(res.statusCode, 200);
    assert.deepEqual(res.body, completed);
  });

  // Verifies a service error reaches the error handler and no response is sent.
  void it("propagates service errors without answering", async () => {
    const failure = new ConflictError("The hike is already completed or cancelled.", "HIKE_ALREADY_COMPLETED");
    mock.method(hikeService, "completeHike", async () => {
      throw failure;
    });
    const res = createResponse();

    await assert.rejects(hikeController.completeHike({ user: hiker, params: { id: "18" } }, res), (error) => error === failure);
    assert.equal(res.status.mock.callCount(), 0);
    assert.equal(res.json.mock.callCount(), 0);
  });
});

void describe("hikeController.getActiveHikes", () => {
  // Verifies the active hikes of the service are sent with 200.
  void it("answers 200 with the active hikes", async () => {
    const activeHikes = [{ id: 18, overdue: true, missing: false }];
    mock.method(hikeService, "getActiveHikes", async () => activeHikes);
    const res = createResponse();

    await hikeController.getActiveHikes({}, res);

    assert.equal(res.statusCode, 200);
    assert.deepEqual(res.body, activeHikes);
  });

  // Verifies a service error reaches the error handler and no response is sent.
  void it("propagates service errors without answering", async () => {
    const failure = new Error("database unavailable");
    mock.method(hikeService, "getActiveHikes", async () => {
      throw failure;
    });
    const res = createResponse();

    await assert.rejects(
      hikeController.getActiveHikes({}, res),
      (error) => error === failure,
    );
    assert.equal(res.status.mock.callCount(), 0);
    assert.equal(res.json.mock.callCount(), 0);
  });
});
