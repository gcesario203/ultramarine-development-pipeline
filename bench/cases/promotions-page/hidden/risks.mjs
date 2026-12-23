import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { openBrowser, serve, until } from './browser.mjs';
import { PRESSABLE, PROMOTIONS, VIEWS, accessibleControl, control, expectView, openView, same, titlesOf } from './page.mjs';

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

// The bare answer of a server says nothing to who opened the page.
const RAW = /^\W*\{|internal server error|service unavailable|^\W*not found/i;
// What the page says while the list does not come. It may be there for ever, so it is no warning.
async function whileWaiting(t, url) {
  const page = await browser.page(t);
  await page.intercept('never');
  await page.open(url);
  const said = [];
  for (let i = 0; i < 10; i++) { said.push(...await page.texts()); await new Promise((resolve) => setTimeout(resolve, 100)); }
  return said.map(({ text }) => text);
}
test('when the promotions do not load the page says so', async (t) => {
  const page = await browser.page(t);
  const other = await serveOther(t, PROMOTIONS);
  // Without what is in the names of the views: a count that is missing is no warning.
  const said = async (from) => (await from.texts()).filter(({ control: name }) => !Object.values(VIEWS).some((view) => name.includes(view.name))).map(({ text }) => text);
  await page.open(other.url);
  assert.ok((await until(() => page.titles(PROMOTIONS), (titles) => titles.length > 0)).length > 0, 'the page shows the promotions when they load');
  const usual = new Set([...await said(page), ...await whileWaiting(t, other.url)]);
  // Still there with the promotions, for a page that did not need this request, or with a new sentence.
  const warns = async (from) => (await from.titles(PROMOTIONS)).length > 0 || (await said(from)).some((line) => !usual.has(line) && !RAW.test(line));
  // An empty list is not a failure: what it says does not count as a warning of one.
  other.replace('[]');
  await page.open(other.url);
  await until(() => warns(page), Boolean, 1500);
  for (const line of await said(page)) usual.add(line);
  // A page may try again for some seconds before it says so.
  const says = async (from, how) => {
    await from.open(other.url);
    assert.ok(await until(() => warns(from), Boolean, 10_000), `${how}: ${await said(from)}`);
  };
  other.replace(JSON.stringify(PROMOTIONS));
  await page.intercept('answer');
  await says(page, 'the list answers 503');
  await page.intercept('connection');
  await says(page, 'the connection fails');
  other.replace('[{');
  await says(await browser.page(t), 'the file is broken');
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
  for (const line of await whileWaiting(t, site.url)) known.add(line);
  const page = await browser.page(t);
  await page.open((await serveOther(t, others)).url);
  const speaks = async () => (await words(page)).some((line) => !known.has(line) && !RAW.test(line));
  if (await until(speaks, Boolean, 1500)) return;
  const node = await control(page, 'new');
  if (node) await page.click(node);
  // Without the control nobody gets to the empty view. The same words in a sentence are no control.
  assert.ok(await until(speaks) || (!(await accessibleControl(page, 'new')) && (await page.titles(others)).length > 0), `${await lines(page)}`);
});

test('the views change with the keyboard, and a screen reader knows which one is on', async (t) => {
  const page = await browser.page(t);
  await openView(page, site.url, 'new');
  const goTo = async (view) => {
    const reached = async () => { const node = await accessibleControl(page, view); return Boolean(node) && page.focused(node); };
    const there = async () => same(await page.titles(PROMOTIONS), titlesOf(view));
    // Tab goes through what can be pressed. Inside a group of tabs or radios, the arrows do.
    for (let i = 0; i < 40 && !(await reached()); i++) {
      const other = await accessibleControl(page, view === 'all' ? 'new' : 'all');
      const inGroup = other && ['tab', 'radio', 'menuitemradio'].includes(other.role.value) && await page.focused(other);
      if (!inGroup) { await page.press('Tab'); continue; }
      for (const key of ['ArrowRight', 'ArrowLeft']) if (!(await reached())) await page.press(key);
      if (!(await reached())) await page.press('Tab');
    }
    assert.ok(await reached(), `the keyboard reaches "${VIEWS[view].name}"`);
    // In a list of options the arrows choose.
    const keys = (await accessibleControl(page, view)).role.value === 'option' ? ['ArrowDown', 'ArrowUp'] : ['Enter', 'Space'];
    for (const key of keys) if (!(await until(there, Boolean, 1000))) await page.press(key);
    await expectView(page, view);
    // Said by the control, by a heading, by the title of the page, by a text that is read aloud when it changes, or by the one that is on not being
    // something to press any more.
    const aloud = (name, other) => [...document.querySelectorAll('[role=status], [role=alert], output, [aria-live]:not([aria-live=off])')].some(({ textContent }) => textContent.includes(name) && !textContent.includes(other));
    const says = async () => {
      const node = await accessibleControl(page, view);
      return !node || await page.chosen(node) || Boolean(await page.find(['heading'], VIEWS[view].name)) || await page.evaluate(aloud, VIEWS[view].name, VIEWS[view === 'all' ? 'new' : 'all'].name) || (await page.evaluate(() => document.title)).toLowerCase().includes(VIEWS[view].name.toLowerCase());
    };
    assert.ok(await until(says, Boolean, 1500), `it says that "${VIEWS[view].name}" is on`);
  };
  await goTo('all');
  await goTo('new');
});

test('every image has a text for who does not see it, or says that it needs none', async (t) => {
  const page = await browser.page(t);
  await openView(page, site.url, 'all');
  assert.deepEqual((await page.images()).filter(({ described }) => !described).map(({ source }) => source), []);
});
test('on a phone everything one presses has at least 24 by 24 px', async (t) => {
  const page = await browser.page(t);
  await openView(page, site.url, 'all');
  const nodes = [await control(page, 'new')];
  for (const { termsLabel, joinLabel } of PROMOTIONS) nodes.push(await page.find(PRESSABLE, termsLabel), await page.find(PRESSABLE, joinLabel));
  const found = nodes.filter(Boolean); // the other tests see the ones that are missing
  assert.ok(found.length > 0, 'something to press');
  for (const node of found) {
    if (node.role.value === 'option') continue;
    const { width, height } = await page.place(node);
    assert.ok(width >= 24 && height >= 24, `${node.name.value}: ${width} by ${height}`);
  }
});
