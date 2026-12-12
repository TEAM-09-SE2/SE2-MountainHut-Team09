import hikeService from "../services/hike.service.js";

// GET /api/v1/predefined-hikes (hiker only)
async function getPredefinedHikes(_req, res) {
  const hikes = await hikeService.getPredefinedHikes();
  res.status(200).json(hikes);
}

// POST /api/v1/hikes (hiker only)
async function registerHike(req, res) {
  const hike = await hikeService.registerHike(req.user.id, req.body);
  res.status(201).json(hike);
}

// GET /api/v1/me/hikes (hiker only)
async function getMyHikes(req, res) {
  const hikes = await hikeService.getMyHikes(req.user.id);
  res.status(200).json(hikes);
}

// GET /api/v1/staff/hikes/active (staff only)
async function getActiveHikes(_req, res) {
  const hikes = await hikeService.getActiveHikes();
  res.status(200).json(hikes);
}

export default {
  getPredefinedHikes,
  registerHike,
  getMyHikes,
  getActiveHikes,
};