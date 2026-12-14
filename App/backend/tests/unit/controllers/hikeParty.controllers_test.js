import { afterEach, describe, it, mock } from "node:test";
import assert from "node:assert/strict";

import hikeController from "../../../src/controllers/hike.controller.js";
import hikeService from "../../../src/services/hike.service.js";
import { ConflictError, NotFoundError } from "../../../src/errors/ErrorClass.js";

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

const partyBody = {
  partySize: 3,
  partyMembers: [{ firstName: "Marco", lastName: "Neri", phone: "3337654321" }],
};

const updatedHike = {
  id: 18,
  destination: "Monviso summit",
  route: "Via the Chiaretto lake",
  passagePoints: ["Chiaretto lake", "Viso Mozzo"],
  departureAt: "2099-11-01T06:00:00.000Z",
  expectedReturnAt: "2099-11-01T16:00:00.000Z",
  createdAt: "2099-10-31T08:00:00.000Z",
  partySize: 3,
  partyMembers: [{ id: 5, firstName: "Marco", lastName: "Neri", phone: "3337654321" }],
};

void describe("hikeController.updateHikeParty", () => {
  // Verifies the party of the hike in the path is updated for the logged-in hiker and the hike is sent with 200.
  void it("updates the party for the logged-in hiker and answers 200", async () => {
    const updateMock = mock.method(hikeService, "updateHikeParty", async () => updatedHike);
    const res = createResponse();

    await hikeController.updateHikeParty({ user: hiker, params: { id: "18" }, body: partyBody }, res);

    assert.deepEqual(updateMock.mock.calls[0].arguments, [4, "18", partyBody]);
    assert.equal(res.statusCode, 200);
    assert.deepEqual(res.body, updatedHike);
  });

  // Verifies a missing hike reaches the error handler and no response is sent.
  void it("propagates a not found error without answering", async () => {
    const failure = new NotFoundError("Hike not found.", "HIKE_NOT_FOUND");
    mock.method(hikeService, "updateHikeParty", async () => {
      throw failure;
    });
    const res = createResponse();

    await assert.rejects(
      hikeController.updateHikeParty({ user: hiker, params: { id: "18" }, body: partyBody }, res),
      (error) => error === failure,
    );
    assert.equal(res.status.mock.callCount(), 0);
    assert.equal(res.json.mock.callCount(), 0);
  });

  // Verifies a completed hike reaches the error handler and no response is sent.
  void it("propagates a conflict error without answering", async () => {
    const failure = new ConflictError("Cannot update party of a completed or cancelled hike.", "HIKE_ALREADY_COMPLETED");
    mock.method(hikeService, "updateHikeParty", async () => {
      throw failure;
    });
    const res = createResponse();

    await assert.rejects(
      hikeController.updateHikeParty({ user: hiker, params: { id: "18" }, body: {} }, res),
      (error) => error === failure,
    );
    assert.equal(res.status.mock.callCount(), 0);
  });
});

void describe("hikeController.registerHike with a party", () => {
  // Verifies the party fields reach the service unchanged and the hike with its party is sent with 201.
  void it("passes the party to the service and answers 201", async () => {
    const registerMock = mock.method(hikeService, "registerHike", async () => updatedHike);
    const body = { destination: "Monviso summit", route: "Via the Chiaretto lake", ...partyBody };
    const res = createResponse();

    await hikeController.registerHike({ user: hiker, body }, res);

    assert.deepEqual(registerMock.mock.calls[0].arguments, [4, body]);
    assert.equal(res.statusCode, 201);
    assert.deepEqual(res.body, updatedHike);
  });
});
