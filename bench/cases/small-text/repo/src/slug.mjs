// Turns a title into the last part of an address.
export function slugify(title) {
  return title.toLowerCase().replace(/[^a-z0-9]/g, '-');
}
