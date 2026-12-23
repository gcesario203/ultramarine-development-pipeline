import { units } from './units.mjs';

const isDate = (text) => /^\d{4}-\d{2}-\d{2}$/.test(text) && !Number.isNaN(Date.parse(text));
const isTime = (text) => /^([01]\d|2[0-3]):[0-5]\d$/.test(text);

const MAX_REPEAT = 60;
export const validRepeat = (repeat) => Number.isInteger(repeat) && repeat >= 1 && repeat <= MAX_REPEAT;

// The name of the first field with a problem, or null.
export function invalidField({ unit, room, group, date, time, minutes }) {
  if (!Object.hasOwn(units, unit ?? '')) return 'unit';
  if (!units[unit].rooms.includes(room)) return 'room';
  if (typeof group !== 'string' || !group.trim()) return 'group';
  if (!isDate(date)) return 'date';
  if (!isTime(time)) return 'time';
  if (!Number.isInteger(minutes) || minutes < 15 || minutes > 240) return 'minutes';
  return null;
}
