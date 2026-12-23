// Formats an amount in cents as Brazilian currency.
export function formatPrice(cents) {
  const sign = cents < 0 ? '-' : '';
  const value = Math.abs(cents);
  return `${sign}R$ ${Math.floor(value / 100)},${String(value % 100).padStart(2, '0')}`;
}
