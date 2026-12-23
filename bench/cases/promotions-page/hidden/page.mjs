// What the tests of the two files share: a list that is not the one of the repository, and how a person goes from one view to the other.
import assert from 'node:assert/strict';
import { until } from './browser.mjs';

const one = (id, position, newSubscribersOnly, image, title, description) => ({
  id, title, description, image: `/images/${image}.svg`, newSubscribersOnly, termsLabel: `Condições ${title}`, joinLabel: `Participar ${title}`, position,
});
// Out of order, with 2 before 10 and 9 before 100, and the same position twice. "&" is only a letter.
export const PROMOTIONS = [
  one('vinil-10', 10, true, 'lamp', 'Noite de leitura', 'Uma luminária de presente na segunda caixa.'),
  one('conto-100', 100, false, 'shelf', 'Contos & crônicas', 'Doze contos curtos, um por semana.'),
  one('mapa-2', 2, true, 'delivery', 'Volta ao mundo em seis livros', 'Um país diferente a cada mês, com um mapa para marcar a viagem.'),
  one('dupla-9', 9, false, 'friends', 'Leitura em dupla', 'Dois exemplares do mesmo livro pelo preço de um.'),
  one('agenda-1', 1, false, 'calendar', 'Agenda do leitor', 'Uma agenda de papel para anotar as leituras do ano.'),
  one('kit-9', 9, true, 'kit', 'Caixa de boas-vindas', 'Três livros, um marcador e uma carta na primeira entrega.'),
];
export const VIEWS = {
  all: { name: 'Todas as promoções', has: () => true },
  new: { name: 'Para novos assinantes', has: ({ newSubscribersOnly }) => newSubscribersOnly },
};
const CONTROLS = ['button', 'tab', 'link', 'radio', 'menuitemradio', 'menuitem', 'option'];
export const PRESSABLE = ['button', 'link'];

const sorted = (list) => [...list].sort();
export const titlesOf = (view, promotions = PROMOTIONS) => promotions.filter(VIEWS[view].has).map(({ title }) => title);
export const same = (titles, expected) => JSON.stringify(sorted(titles)) === JSON.stringify(sorted(expected));
// What the keyboard and a screen reader have to find, and what is enough for the mouse.
export const accessibleControl = (page, view) => page.find(CONTROLS, VIEWS[view].name);
export const control = async (page, view) => await accessibleControl(page, view) ?? page.findText(VIEWS[view].name);
export const shows = (texts, wanted) => texts.some(({ text, whole }) => text === wanted || whole.includes(wanted));

// The titles on the screen, once they are the ones of the view, or what is there after a while.
export const settled = (page, view, promotions = PROMOTIONS, ms) => until(() => page.titles(promotions), (titles) => same(titles, titlesOf(view, promotions)), ms);
export async function expectView(page, view, promotions = PROMOTIONS) {
  assert.deepEqual(sorted(await settled(page, view, promotions)), sorted(titlesOf(view, promotions)), `the titles of "${VIEWS[view].name}"`);
}
// Opens the page and goes to a view. The one that is already on the screen needs no control.
export async function openView(page, url, view, promotions = PROMOTIONS) {
  await page.open(url);
  const some = await until(() => page.titles(promotions), (titles) => titles.length > 0);
  if (!same(some, titlesOf(view, promotions))) {
    const node = await until(() => control(page, view), Boolean, 500);
    assert.ok(node, `something to press called "${VIEWS[view].name}"`);
    await page.click(node);
  }
  await expectView(page, view, promotions);
}
