const ALLOWED = {
  'orders:view': ['admin', 'manager', 'seller'],
  'orders:ship': ['admin', 'manager', 'seller'],
  'orders:cancel': ['admin', 'manager'],
};

export function can(user, action) {
  return ALLOWED[action].includes(user.role);
}
