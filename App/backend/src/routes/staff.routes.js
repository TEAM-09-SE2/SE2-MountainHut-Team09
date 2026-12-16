import express from "express";
import staffController from "../controllers/staff.controller.js";
import hikersController from "../controllers/hikers.controller.js";
import hikeController from "../controllers/hike.controller.js";
import staffReservationsController from "../controllers/staffReservations.controller.js";
import occupancyController from "../controllers/occupancy.controller.js";
import { listMenusController } from "../controllers/slot.controllers.js";
import { requireAuth } from "../middlewares/auth.js";
import { requireRole } from "../middlewares/requireRole.js";

const staffRouter = express.Router();

staffRouter.get(
  "/staff/employees",
  requireAuth,
  requireRole("warden"),
  staffController.listEmployees,
);

staffRouter.post(
  "/staff/employees",
  requireAuth,
  requireRole("warden"),
  staffController.createEmployee,
);

staffRouter.get(
  "/staff/hikers",
  requireAuth,
  requireRole("employee", "warden"),
  hikersController.searchHikers,
);

staffRouter.post(
  "/staff/reservations",
  requireAuth,
  requireRole("employee", "warden"),
  staffReservationsController.createReservation,
);

staffRouter.get(
  "/staff/menus",
  requireAuth,
  requireRole("employee", "warden"),
  listMenusController,
);

staffRouter.get(
  "/staff/hikes/active",
  requireAuth,
  requireRole("employee", "warden"),
  hikeController.getActiveHikes,
);

// MH-12: booked and free seats of every slot in a period, for staff
staffRouter.get(
  "/staff/occupancy",
  requireAuth,
  requireRole("employee", "warden"),
  occupancyController.getOccupancy,
);

export default staffRouter;
