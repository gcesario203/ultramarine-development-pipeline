export function register(store, { name, phone }) {
  if (!name?.trim()) throw new Error('Informe o nome');
  return store.add({ name: name.trim(), phone: phone ?? '' });
}
