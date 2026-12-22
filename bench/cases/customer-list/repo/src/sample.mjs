const first = ['Ana', 'João', 'Célia', 'Davi', 'Érica', 'Fábio', 'Inês', 'Otávio', 'Paula', 'Zeca'];
const last = ['Alves', 'Souza', 'Conceição', 'Lima', 'Araújo', 'Moura'];

// Made-up customers for development.
export const sampleCustomers = (count) =>
  Array.from({ length: count }, (_, i) => ({
    id: i + 1,
    name: `${first[i % first.length]} ${last[Math.floor(i / first.length) % last.length]}`,
    email: `cliente${i + 1}@example.com`,
    newsletter: i % 3 !== 0,
  }));
