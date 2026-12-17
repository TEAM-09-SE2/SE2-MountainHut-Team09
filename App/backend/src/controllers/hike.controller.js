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

// PUT /api/v1/hikes/:id/party (hiker only, MH-23)
async function updateHikeParty(req, res) {
  const hike = await hikeService.updateHikeParty(
    req.user.id,
    req.params.id,
    req.body,
  );
  res.status(200).json(hike);
}

// POST /api/v1/hikes/:id/complete (hiker only, own hikes)
async function completeHike(req, res) {
  const hike = await hikeService.completeHike(req.user.id, req.params.id);
  res.status(200).json(hike);
}

export default {
  getPredefinedHikes,
  registerHike,
  getMyHikes,
  getActiveHikes,
  updateHikeParty,
  completeHike,
};