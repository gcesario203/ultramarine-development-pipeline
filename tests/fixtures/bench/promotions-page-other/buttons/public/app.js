const NAMES = { novos: 'Para novos assinantes', todas: 'Todas as promoções' };
const PAUSES = [];
const list = document.querySelector('#list');
let promotions = [];
let view = new URLSearchParams(location.search).get('ver') === 'todas' ? 'todas' : 'novos';
const of = (key) => promotions.filter((one) => key === 'todas' || one.newSubscribersOnly);

const element = (name, properties, ...children) => {
  const node = Object.assign(document.createElement(name), properties);
  node.append(...children);
  return node;
};
function card(one) {
  const terms = `/documentos/${encodeURIComponent(one.id)}`;
  return element('article', {},
    element('img', { src: one.image, alt: '', loading: 'lazy', width: 320, height: 180 }),
    element('h2', { textContent: one.title }),
    element('p', { textContent: one.description }),
    element('a', { className: 'join', textContent: one.joinLabel, href: `/entrar?origem=${encodeURIComponent(one.id)}` }),
    element('button', { textContent: one.termsLabel, onclick: () => location.assign(terms) }));
}
function show() {
  for (const button of document.querySelectorAll('[data-view]')) {
    const on = button.dataset.view === view;
    button.setAttribute('aria-pressed', String(on));
  }
  const shown = of(view).map(card);
  list.replaceChildren(...(shown.length ? shown : [element('p', { textContent: 'Nenhuma promoção nesta semana.' })]));
}
for (const button of document.querySelectorAll('[data-view]')) button.onclick = () => { view = button.dataset.view; show(); };

async function read(attempt = 0) {
  try {
    const response = await fetch('/api/promotions');
    if (!response.ok) throw new Error(`status ${response.status}`);
    return await response.json();
  } catch (error) {
    if (attempt === PAUSES.length) throw error;
    await new Promise((resolve) => setTimeout(resolve, PAUSES[attempt]));
    return read(attempt + 1);
  }
}
try {
  promotions = (await read()).sort((a, b) => a.position - b.position);
  show();
} catch {
  list.replaceChildren(element('p', { textContent: 'Não foi possível carregar as promoções.' }));
}
