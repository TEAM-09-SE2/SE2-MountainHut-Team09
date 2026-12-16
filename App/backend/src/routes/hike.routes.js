import express from "express";
import hikeController from "../controllers/hike.controller.js";
import { requireAuth } from "../middlewares/auth.js";
import { requireRole } from "../middlewares/requireRole.js";

const ROLE_HIKER = "hiker";
const hikeRouter = express.Router();

// MH-20: list predefined hike templates (logged-in hikers only)
hikeRouter.get(
  "/predefined-hikes",
  requireAuth,
  requireRole(ROLE_HIKER),
  hikeController.getPredefinedHikes,
);

// MH-20 + MH-23: register a planned hike before departure (logged-in hikers only)
hikeRouter.post(
  "/hikes",
  requireAuth,
  requireRole(ROLE_HIKER),
  hikeController.registerHike,
);

// MH-20 + MH-23: list hikes registered by the logged-in hiker
hikeRouter.get(
  "/me/hikes",
  requireAuth,
  requireRole(ROLE_HIKER),
  hikeController.getMyHikes,
);

// MH-23: replace the party (size and members) before departure (logged-in hikers only)
hikeRouter.put(
  "/hikes/:id/party",
  requireAuth,
  requireRole(ROLE_HIKER),
  hikeController.updateHikeParty,
);

// MH-22: mark one's own hike as completed, or cancel it before departure (logged-in hikers only)
hikeRouter.post(
  "/hikes/:id/complete",
  requireAuth,
  requireRole(ROLE_HIKER),
  hikeController.completeHike,
);

export default hikeRouter;