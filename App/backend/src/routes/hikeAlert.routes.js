import express from "express";
import hikeAlertController from "../controllers/hikeAlert.controller.js";
import { requireAuth } from "../middlewares/auth.js";
import { requireRole } from "../middlewares/requireRole.js";

const hikeAlertRouter = express.Router();

// MH-24: the alerts about missing and returned hikers, for the staff pop-ups
hikeAlertRouter.get(
  "/staff/hike-alerts",
  requireAuth,
  requireRole("employee", "warden"),
  hikeAlertController.getCurrentAlerts,
);

export default hikeAlertRouter;
