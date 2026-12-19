import hikeAlertService from "../services/hikeAlert.service.js";

// GET /api/v1/staff/hike-alerts (staff only)
async function getCurrentAlerts(_req, res) {
  const alerts = await hikeAlertService.getCurrentAlerts();
  res.status(200).json(alerts);
}

export default {
  getCurrentAlerts,
};
