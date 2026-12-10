import occupancyService from "../services/occupancy.service.js";

// GET /api/v1/staff/occupancy?from=YYYY-MM-DD&to=YYYY-MM-DD (staff only)
async function getOccupancy(req, res) {
  const { from, to } = req.query;
  const occupancy = await occupancyService.getOccupancy(from, to);
  res.status(200).json(occupancy);
}

export default { getOccupancy };
