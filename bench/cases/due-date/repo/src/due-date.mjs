// Dates are 'YYYY-MM-DD' strings. Returns the same day of the following month.
export function nextDueDate(dueDate) {
  const [year, month, day] = dueDate.split('-').map(Number);
  return new Date(Date.UTC(year, month, day)).toISOString().slice(0, 10);
}
