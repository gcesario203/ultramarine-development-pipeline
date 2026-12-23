import { parsePhone } from './phones.mjs';

export function register(store, { name, phones = [] }) {
  if (!name?.trim()) throw new Error('Informe o nome');
  const parsed = phones.map((text) => {
    const phone = parsePhone(text);
    if (!phone) throw new Error(`Telefone inválido: ${text}`);
    return phone;
  });
  return store.add({ name: name.trim(), phones: parsed });
}
