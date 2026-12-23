const digits = (text) => text.replace(/\D/g, '');

// The customers with this phone number.
export function findByPhone(store, phone) {
  const wanted = digits(phone);
  if (!wanted) return [];
  return store.all().filter((customer) => digits(customer.phone) === wanted);
}
