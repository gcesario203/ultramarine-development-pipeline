import { readFileSync } from 'node:fs';

const holidays = JSON.parse(readFileSync(new URL('../data/holidays.json', import.meta.url), 'utf8'));
for (const date of holidays) {
  // Any other text would never match a day, and the holiday would be ignored.
  const valid = /^\d{4}-\d{2}-\d{2}$/.test(date) && new Date(`${date}T00:00:00Z`).getUTCDate() === Number(date.slice(8));
  if (!valid) throw new Error(`data/holidays.json: "${date}" não é uma data no formato AAAA-MM-DD`);
}

const DAYS = { capital: 2, interior: 5 };
const [SUNDAY, SATURDAY] = [0, 6];

// order: { placedAt, region }. The rules that change from one place to another:
// saturday: whether Saturday is a business day; from14: whether an order of 14:00 sharp already takes a day more.
export function deliveryDate({ placedAt, region }, { saturday, from14 }) {
  const [day, time] = placedAt.split('T');
  const date = new Date(`${day}T00:00:00Z`);
  let left = DAYS[region] + (time > '14:00' || (from14 && time === '14:00') ? 1 : 0);
  while (left > 0) {
    date.setUTCDate(date.getUTCDate() + 1);
    const dayOff = date.getUTCDay() === SUNDAY || (!saturday && date.getUTCDay() === SATURDAY);
    if (!dayOff && !holidays.includes(date.toISOString().slice(0, 10))) left -= 1;
  }
  return date;
}
