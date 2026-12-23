// Dates are 'YYYY-MM-DD' strings. Returns the given day of the following month, or the last day of a month that does not have it.
export function nextDueDate(dueDate, day = Number(dueDate.slice(8))) {
  const [year, month] = dueDate.split('-').map(Number);
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return new Date(Date.UTC(year, month, Math.min(day, lastDay))).toISOString().slice(0, 10);
}
