import { parsePhone } from './phones.mjs';

// The customers with this phone number.
export function findByPhone(store, phone) {
  const wanted = parsePhone(phone)?.number;
  if (!wanted) return [];
  return store.all().filter((customer) => customer.phones.some(({ number }) => number === wanted));
}
