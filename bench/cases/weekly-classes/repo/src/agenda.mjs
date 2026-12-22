import { localDate, localTime } from './time.mjs';
import { units } from './units.mjs';

const DAY_MS = 24 * 60 * 60 * 1000;

// The classes of one day in the unit, in local time, earliest first.
export function agenda(bookings, unit, date) {
  const { zone } = units[unit];
  const noon = Date.parse(`${date}T12:00:00Z`);
  const around = [noon - DAY_MS, noon + DAY_MS].map((time) => new Date(time).toISOString());
  return bookings
    .between(unit, ...around)
    .filter(({ startsAt }) => localDate(startsAt, zone) === date)
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt))
    .map(({ id, room, group, startsAt, endsAt }) => ({
      id, room, group, from: localTime(startsAt, zone), to: localTime(endsAt, zone),
    }));
}
