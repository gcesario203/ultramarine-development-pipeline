// Dates are 'YYYY-MM-DD' strings. The same day some months later, or the last day of a month that does not have it.
export function addMonths(date, count) {
  const [year, month, day] = date.split('-').map(Number);
  const lastDay = new Date(Date.UTC(year, month + count, 0)).getUTCDate();
  return new Date(Date.UTC(year, month - 1 + count, Math.min(day, lastDay))).toISOString().slice(0, 10);
}

export const nextDueDate = (dueDate) => addMonths(dueDate, 1);
