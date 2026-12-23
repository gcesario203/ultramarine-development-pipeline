// Tabs in the browser over the list of the API. The buttons change the address by themselves.
const panel = document.querySelector('#panel');
const tabs = [...document.querySelectorAll('[role=tab]')];
let promotions = [];

const element = (name, properties, ...children) => {
  const node = Object.assign(document.createElement(name), properties);
  node.append(...children);
  return node;
};
const goTo = (address) => () => location.assign(address);

function show(key) {
  for (const tab of tabs) {
    tab.setAttribute('aria-selected', String(tab.id === key));
    tab.tabIndex = tab.id === key ? 0 : -1;
  }
  panel.setAttribute('aria-labelledby', key);
  const shown = promotions.filter(({ newSubscribersOnly }) => key === 'todas' || newSubscribersOnly);
  panel.replaceChildren(shown.length
    ? element('ul', {}, ...shown.map(({ id, title, description, image, termsLabel, joinLabel }) => element('li', {},
      element('img', { src: image, alt: `Desenho de ${title}` }),
      element('h2', { textContent: title }),
      element('p', { textContent: description }),
      element('button', { textContent: joinLabel, onclick: goTo(`/assinar?promocao=${encodeURIComponent(id)}`) }),
      element('button', { textContent: termsLabel, onclick: () => open(`/regulamento/${encodeURIComponent(id)}`) }))))
    : element('p', { textContent: 'Esta semana não temos promoções assim.' }));
}

for (const tab of tabs) {
  tab.onclick = () => show(tab.id);
  tab.onkeydown = ({ key }) => {
    if (!['ArrowLeft', 'ArrowRight'].includes(key)) return;
    const other = tabs.find((one) => one !== tab);
    other.focus();
    show(other.id);
  };
}
try {
  const response = await fetch('/api/promotions', { signal: AbortSignal.timeout(10_000) });
  if (!response.ok) throw new Error(`status ${response.status}`);
  promotions = (await response.json()).sort((a, b) => a.position - b.position);
  for (const tab of tabs) tab.querySelector('.count').textContent = `(${promotions.filter(({ newSubscribersOnly }) => tab.id === 'todas' || newSubscribersOnly).length})`;
  show(new URLSearchParams(location.search).get('ver') === 'todas' ? 'todas' : 'novos');
} catch {
  panel.replaceChildren(element('p', { role: 'alert', textContent: 'As promoções não carregaram. Recarregue a página em alguns minutos.' }));
}
panel.removeAttribute('aria-busy');
