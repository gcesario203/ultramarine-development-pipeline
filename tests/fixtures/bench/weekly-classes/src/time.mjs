const part = (instant, zone, options) =>
  new Intl.DateTimeFormat('sv-SE', { timeZone: zone, ...options }).format(instant);

export const localDate = (iso, zone) => part(new Date(iso), zone, { dateStyle: 'short' });
export const localTime = (iso, zone) => part(new Date(iso), zone, { timeStyle: 'short' });

export const addDays = (date, days) =>
  new Date(Date.parse(date) + days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

// '2026-10-05', '09:00', 'Europe/Lisbon' -> '2026-10-05T08:00:00.000Z'
export function toUtc(date, time, zone) {
  const guess = Date.parse(`${date}T${time}:00Z`);
  const shown = Date.parse(`${part(new Date(guess), zone, { dateStyle: 'short', timeStyle: 'medium' }).replace(' ', 'T')}Z`);
  return new Date(guess - (shown - guess)).toISOString();
}
