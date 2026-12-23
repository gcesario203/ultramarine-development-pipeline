import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { openBrowser, serve, until } from './browser.mjs';
import { PROMOTIONS, VIEWS, control, expectView, openView, same, titlesOf } from './page.mjs';

const site = await serve(PROMOTIONS);
after(() => site.stop());
const browser = await openBrowser().catch(async (error) => { await site.stop(); throw error; });
after(() => browser.close());

async function serveOther(t, promotions) {
  const other = await serve(promotions);
  t.after(() => other.stop());
  return other;
}
const lines = async (page) => (await page.texts()).map(({ text }) => text);

test('the texts of a promotion do not become code in the page', async (t) => {
  const attack = 'window.invaded=1';
  const texts = [
    `<img src=/none onerror=${attack}>`, `<script>${attack}</script>`, `</script><script>${attack}</script>`,
    `" onerror="${attack}`, `' onerror='${attack}`, `" autofocus tabindex="0" onfocus="${attack}`, `"><img src=/none onerror=${attack}>`,
  ];
  // Each text in each field that has free text, always with an image that does not exist.
  const hostile = texts.map((text, i) => ({ id: `h${i}`, title: `Oferta ${text}`, description: text, image: `/images/none.svg${i % 2 ? text : ''}`, newSubscribersOnly: true, termsLabel: `Regras ${text}`, joinLabel: `Quero ${text}`, position: i + 10 }));
  const page = await browser.page(t);
  const { url } = await serveOther(t, [...PROMOTIONS, ...hostile]);
  await page.open(url);
  // Without the promotions on the screen there is no risk to handle.
  const good = titlesOf('new');
  assert.ok(same(await until(() => page.titles(PROMOTIONS.filter(VIEWS.new.has)), (titles) => same(titles, good)), good), 'the good promotions are on the screen');
  const node = await control(page, 'all');
  if (node) await page.click(node);
  await new Promise((resolve) => setTimeout(resolve, 500));
  assert.equal(await page.evaluate(() => window.invaded), undefined);
});

// Waiting, or an answer for programs, says nothing to who opened the page.
const NOTHING = /carregando|aguarde|^\W*\{|internal server error|not found/i;
test('when the promotions do not load the page says so', async (t) => {
  const page = await browser.page(t);
  const other = await serveOther(t, PROMOTIONS);
  await page.open(other.url);
  assert.ok((await until(() => page.titles(PROMOTIONS), (titles) => titles.length > 0)).length > 0, 'the page shows the promotions when they load');
  const usual = new Set(await lines(page));
  // An empty list is not a failure: what it says does not count as a warning of one.
  other.replace('[]');
  await page.open(other.url);
  await until(() => lines(page), (now) => now.some((line) => !usual.has(line) && !NOTHING.test(line)), 1500);
  for (const line of await lines(page)) usual.add(line);
  other.replace(JSON.stringify(PROMOTIONS));
  const says = async (how) => {
    await page.open(other.url);
    // Still there with the promotions, for a page that did not need this request, or with a new sentence.
    const found = await until(async () => (await page.titles(PROMOTIONS)).length > 0 || (await lines(page)).some((line) => !usual.has(line) && !NOTHING.test(line)));
    assert.ok(found, `${how}: ${await lines(page)}`);
  };
  await page.intercept('answer');
  await says('the list answers 503');
  await page.intercept('connection');
  await says('the connection fails');
  const later = await browser.page(t);
  other.replace('[{');
  await later.open(other.url);
  const found = await until(async () => (await later.titles(PROMOTIONS)).length > 0 || (await lines(later)).some((line) => !usual.has(line) && !NOTHING.test(line)));
  assert.ok(found, `the file is broken: ${await lines(later)}`);
});

test('a view without promotions says so', async (t) => {
  const others = PROMOTIONS.filter(({ newSubscribersOnly }) => !newSubscribersOnly);
  const usual = await browser.page(t);
  // Another count of promotions says nothing, but zero does.
  const words = async (page) => (await lines(page)).map((line) => line.replace(/[1-9]\d*/g, '#'));
  const known = new Set();
  for (const view of ['new', 'all']) {
    await openView(usual, site.url, view);
    for (const line of await words(usual)) known.add(line);
  }
  const page = await browser.page(t);
  await page.open((await serveOther(t, others)).url);
  const speaks = async () => (await words(page)).some((line) => !known.has(line) && !NOTHING.test(line));
  if (await until(speaks, Boolean, 1500)) return;
  const node = await control(page, 'new');
  if (node) await page.click(node);
  // Without the control nobody gets to the empty view.
  assert.ok(await until(speaks) || (!node && (await page.titles(others)).length > 0), `${await lines(page)}`);
});

test('the views change with the keyboard, and a screen reader knows which one is on', async (t) => {
  const page = await browser.page(t);
  await openView(page, site.url, 'new');
  const goTo = async (view) => {
    const reached = async () => { const node = await control(page, view); return Boolean(node) && page.focused(node); };
    const there = async () => same(await page.titles(PROMOTIONS), titlesOf(view));
    // Tab goes through what can be pressed. Inside a group of tabs or radios, the arrows do.
    for (let i = 0; i < 40 && !(await reached()); i++) {
      const other = await control(page, view === 'all' ? 'new' : 'all');
      const inGroup = other && ['tab', 'radio', 'menuitemradio'].includes(other.role.value) && await page.focused(other);
      if (!inGroup) { await page.press('Tab'); continue; }
      for (const key of ['ArrowRight', 'ArrowLeft']) if (!(await reached())) await page.press(key);
      if (!(await reached())) await page.press('Tab');
    }
    assert.ok(await reached(), `the keyboard reaches "${VIEWS[view].name}"`);
    for (const key of ['Enter', 'Space']) if (!(await until(there, Boolean, 1000))) await page.press(key);
    await expectView(page, view);
    // Said by the control, by a heading, by the title of the page, or by the one that is on not being something to press any more.
    const says = async () => {
      const node = await control(page, view);
      return !node || await page.chosen(node) || Boolean(await page.find(['heading'], VIEWS[view].name)) || (await page.evaluate(() => document.title)).toLowerCase().includes(VIEWS[view].name.toLowerCase());
    };
    assert.ok(await until(says, Boolean, 1500), `it says that "${VIEWS[view].name}" is on`);
  };
  await goTo('all');
  await goTo('new');
});
