import { agenda } from './agenda.mjs';
import { createBookings } from './bookings.mjs';
import { toUtc } from './time.mjs';
import { units } from './units.mjs';
import { invalidField } from './validation.mjs';

// handle({ method, url, body }) returns { status, body }.
export function createApp(bookings = createBookings()) {
  function book(body) {
    const field = invalidField(body);
    if (field) return { status: 400, body: { error: 'invalid', field } };

    const { unit, room, group, date, time, minutes } = body;
    if (units[unit].closed.includes(date)) return { status: 409, body: { error: 'closed' } };
    const startsAt = toUtc(date, time, units[unit].zone);
    const endsAt = new Date(Date.parse(startsAt) + minutes * 60_000).toISOString();
    const booking = { unit, room, group, startsAt, endsAt };
    if (!bookings.isFree(booking)) return { status: 409, body: { error: 'occupied' } };
    return { status: 201, body: { booking: bookings.add(booking) } };
  }

  return {
    handle({ method, url, body }) {
      const { pathname, searchParams } = new URL(url, 'http://localhost');
      if (method === 'POST' && pathname === '/bookings') return book(body ?? {});
      if (method === 'GET' && pathname === '/agenda') {
        const unit = searchParams.get('unit');
        if (!Object.hasOwn(units, unit ?? '')) return { status: 400, body: { error: 'invalid', field: 'unit' } };
        return { status: 200, body: { classes: agenda(bookings, unit, searchParams.get('date')) } };
      }
      const [, id] = pathname.match(/^\/bookings\/(\d+)$/) ?? [];
      if (method === 'DELETE' && id && bookings.remove(Number(id))) return { status: 204, body: null };
      return { status: 404, body: { error: 'not_found' } };
    },
  };
}
