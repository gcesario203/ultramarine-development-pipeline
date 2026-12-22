// In-memory version of the bookings table. startsAt and endsAt are UTC instants in ISO format.
export function createBookings() {
  const rows = [];
  let lastId = 0;
  return {
    between: (unit, from, to) =>
      rows.filter((row) => row.unit === unit && row.startsAt < to && row.endsAt > from),
    isFree: ({ unit, room, startsAt, endsAt }) =>
      !rows.some((row) => row.unit === unit && row.room === room && row.startsAt < endsAt && row.endsAt > startsAt),
    add(booking) {
      const row = { id: ++lastId, ...booking };
      rows.push(row);
      return row;
    },
    remove(id) {
      const index = rows.findIndex((row) => row.id === id);
      if (index === -1) return false;
      rows.splice(index, 1);
      return true;
    },
  };
}
