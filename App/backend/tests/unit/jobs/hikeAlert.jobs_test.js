import { afterEach, beforeEach, describe, it, mock } from "node:test";
import assert from "node:assert/strict";

import { ALERT_JOB_INTERVAL, startHikeAlertJob } from "../../../src/jobs/hikeAlertJob.js";
import hikeAlertService from "../../../src/services/hikeAlert.service.js";

let timer;
let setIntervalMock;
let clearIntervalMock;
let consoleErrorMock;

beforeEach(() => {
  timer = { unref: mock.fn() };
  setIntervalMock = mock.method(globalThis, "setInterval", () => timer);
  clearIntervalMock = mock.method(globalThis, "clearInterval", () => {});
  consoleErrorMock = mock.method(console, "error", () => {});
});

afterEach(() => {
  mock.reset();
});

const flush = () => new Promise((resolve) => setImmediate(resolve));
const tick = () => setIntervalMock.mock.calls[0].arguments[0]();

// A service whose runs end only when the test resolves them.
function controlledService() {
  const pending = [];
  const service = {
    runAlertJob: mock.fn(() => new Promise((resolve, reject) => pending.push({ resolve, reject }))),
  };
  return { service, pending };
}

void describe("startHikeAlertJob_unit (MH-24)", () => {
  // Verifies the job runs every minute by default.
  void it("runs every minute by default", () => {
    const service = { runAlertJob: mock.fn(async () => null) };

    startHikeAlertJob({ service });

    assert.equal(ALERT_JOB_INTERVAL, 60_000);
    assert.equal(setIntervalMock.mock.callCount(), 1);
    assert.equal(setIntervalMock.mock.calls[0].arguments[1], 60_000);
  });

  // Verifies a first run starts at once, so the alerts due during a downtime are created without waiting a minute.
  void it("runs once at start, before the first interval", async () => {
    const service = { runAlertJob: mock.fn(async () => null) };

    startHikeAlertJob({ interval: 1000, service });
    await flush();

    assert.equal(service.runAlertJob.mock.callCount(), 1);
    assert.equal(setIntervalMock.mock.calls[0].arguments[1], 1000);
  });

  // Verifies each interval starts a new run once the previous one has ended.
  void it("starts a new run at each interval", async () => {
    const service = { runAlertJob: mock.fn(async () => null) };

    startHikeAlertJob({ service });
    await flush();
    tick();
    await flush();
    tick();
    await flush();

    assert.equal(service.runAlertJob.mock.callCount(), 3);
  });

  // Verifies a run still going when the next one is due is not doubled, and the job goes on after it ends.
  void it("does not start a run while the previous one is still going", async () => {
    const { service, pending } = controlledService();

    startHikeAlertJob({ service });
    tick();
    tick();
    assert.equal(service.runAlertJob.mock.callCount(), 1);

    pending[0].resolve(null);
    await flush();
    tick();
    assert.equal(service.runAlertJob.mock.callCount(), 2);
  });

  // Verifies a failed run is logged, and the next interval tries again.
  void it("logs a failed run and runs again at the next interval", async () => {
    const failure = new Error("database down");
    const { service, pending } = controlledService();

    startHikeAlertJob({ service });
    pending[0].reject(failure);
    await flush();

    assert.deepEqual(consoleErrorMock.mock.calls[0].arguments, ["Hike alert job failed:", failure]);
    tick();
    assert.equal(service.runAlertJob.mock.callCount(), 2);
  });

  // Verifies the timer does not keep the process alive on its own.
  void it("does not keep the process alive", () => {
    startHikeAlertJob({ service: { runAlertJob: mock.fn(async () => null) } });

    assert.equal(timer.unref.mock.callCount(), 1);
  });

  // Verifies the returned function stops the timer.
  void it("returns a function that stops the job", () => {
    const stop = startHikeAlertJob({ service: { runAlertJob: mock.fn(async () => null) } });

    assert.equal(clearIntervalMock.mock.callCount(), 0);
    stop();
    assert.deepEqual(clearIntervalMock.mock.calls[0].arguments, [timer]);
  });

  // Verifies the job uses the hike alert service when no service is given.
  void it("runs the hike alert service by default", async () => {
    const runMock = mock.method(hikeAlertService, "runAlertJob", async () => null);

    startHikeAlertJob();
    await flush();

    assert.equal(runMock.mock.callCount(), 1);
    assert.equal(setIntervalMock.mock.calls[0].arguments[1], ALERT_JOB_INTERVAL);
  });
});
