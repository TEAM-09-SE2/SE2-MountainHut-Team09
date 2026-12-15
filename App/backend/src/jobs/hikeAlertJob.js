import hikeAlertService from "../services/hikeAlert.service.js";

// MH-24: the job runs every minute, inside the API server process
export const ALERT_JOB_INTERVAL = 60 * 1000;

/**
 * Starts the alert job: a first run now, so alerts due during a downtime are created at once,
 * then one every minute. A run that is still going when the next one is due is not doubled.
 * Returns a function that stops the job.
 */
export function startHikeAlertJob({ interval = ALERT_JOB_INTERVAL, service = hikeAlertService } = { interval: ALERT_JOB_INTERVAL }) {
  let running = false;

  const run = async () => {
    if (running) return;
    running = true;
    try {
      await service.runAlertJob();
    } catch (error) {
      //The next run tries again
      console.error("Hike alert job failed:", error);
    } finally {
      running = false;
    }
  };

  void run();
  const timer = setInterval(() => {
    void run();
  }, interval);
  //The job alone does not keep the process alive
  timer.unref();

  return () => clearInterval(timer);
}
