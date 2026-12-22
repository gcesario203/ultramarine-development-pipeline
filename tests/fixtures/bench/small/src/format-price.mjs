// Formats an amount in cents as Brazilian currency.
export function formatPrice(cents) {
  const sign = cents < 0 ? '-' : '';
  const value = Math.abs(cents);
  const reais = String(Math.floor(value / 100)).replace(/\B(?=(\d{3})+$)/g, '.');
  return `${sign}R$ ${reais},${String(value % 100).padStart(2, '0')}`;
}
