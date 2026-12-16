import occupancyRepository from "../database/occupancy.repository.js";

// Group the table rows by slot and compute the slot totals from its tables.
function mapOccupancy(rows) {
  const slots = [];
  let current = null;
  for (const row of rows) {
    if (current?.id !== row.id) {
      current = {
        id: row.id,
        startAt: row.start_at.toISOString(),
        endAt: row.end_at.toISOString(),
        totalSeats: 0,
        bookedSeats: 0,
        freeSeats: 0,
        reservationCount: row.reservation_count,
        tables: [],
      };
      slots.push(current);
    }
    // A slot without tables comes back as a single row with NULL table columns.
    if (row.table_number === null) {
      continue;
    }

    const bookedSeats = row.seats - row.free_seats;
    current.tables.push({
      tableNumber: row.table_number,
      seats: row.seats,
      bookedSeats,
      freeSeats: row.free_seats,
    });
    current.totalSeats += row.seats;
    current.bookedSeats += bookedSeats;
    current.freeSeats += row.free_seats;
  }
  return slots;
}

// MH-12: occupancy of every slot that starts between from and to (hut local time), past slots included.
// from and to are already validated by the controller.
async function getOccupancy(from, to) {
  const rows = await occupancyRepository.findOccupancyRows(from, to);
  return mapOccupancy(rows);
}

export default { getOccupancy };
