import { afterEach, describe, it, mock } from "node:test";
import assert from "node:assert/strict";

import hikeAlertController from "../../../src/controllers/hikeAlert.controller.js";
import hikeAlertService from "../../../src/services/hikeAlert.service.js";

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

const employeeRequest = { user: { id: 3, role: "employee" }, query: {} };

const alerts = [
  {
    id: 73,
    kind: "missing",
    hoursLate: 3,
    createdAt: "2099-11-01T19:00:20.000Z",
    hike: {
      id: 18,
      destination: "Monviso summit",
      route: "Via the Chiaretto lake",
      passagePoints: ["Chiaretto lake"],
      departureAt: "2099-11-01T06:00:00.000Z",
      expectedReturnAt: "2099-11-01T16:00:00.000Z",
      partySize: 3,
      hiker: { id: 4, firstName: "Anna", lastName: "Neri", phone: "3331234567" },
    },
  },
];

void describe("hikeAlertController.getCurrentAlerts (MH-24)", () => {
  // Verifies the current alerts of the service are sent with 200.
  void it("answers 200 with the current alerts", async () => {
    const serviceMock = mock.method(hikeAlertService, "getCurrentAlerts", async () => alerts);
    const res = createResponse();

    await hikeAlertController.getCurrentAlerts(employeeRequest, res);

    assert.equal(serviceMock.mock.callCount(), 1);
    assert.deepEqual(serviceMock.mock.calls[0].arguments, []);
    assert.equal(res.statusCode, 200);
    assert.deepEqual(res.body, alerts);
  });

  // Verifies an empty list is sent with 200 when there are no alerts.
  void it("answers 200 with an empty list when there are no alerts", async () => {
    mock.method(hikeAlertService, "getCurrentAlerts", async () => []);
    const res = createResponse();

    await hikeAlertController.getCurrentAlerts(employeeRequest, res);

    assert.equal(res.statusCode, 200);
    assert.deepEqual(res.body, []);
  });

  // Verifies a service failure is passed on to Express without answering.
  void it("rejects without answering when the service fails", async () => {
    const failure = new Error("database down");
    mock.method(hikeAlertService, "getCurrentAlerts", async () => {
      throw failure;
    });
    const res = createResponse();

    await assert.rejects(hikeAlertController.getCurrentAlerts(employeeRequest, res), failure);
    assert.equal(res.status.mock.callCount(), 0);
    assert.equal(res.json.mock.callCount(), 0);
  });
});
