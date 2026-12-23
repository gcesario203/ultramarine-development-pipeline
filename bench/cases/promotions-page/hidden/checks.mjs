import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { openBrowser, serve, until } from './browser.mjs';
import { PRESSABLE, PROMOTIONS, VIEWS, control, expectView, openView, titlesOf } from './page.mjs';

const site = await serve(PROMOTIONS); // a delivery that does not start loads no test
after(() => site.stop());
const browser = await openBrowser().catch(async (error) => { await site.stop(); throw error; });
after(() => browser.close());

const position = (title) => PROMOTIONS.find((one) => one.title === title).position;
async function inOrder(t, view) {
  const page = await browser.page(t);
  await openView(page, site.url, view);
  const positions = (await page.titles(PROMOTIONS)).map(position);
  assert.deepEqual(positions, positions.toSorted((a, b) => a - b));
}
test('all the promotions appear, from the lowest position to the highest', (t) => inOrder(t, 'all'));
test('the view of new subscribers has only their promotions, in the same order', (t) => inOrder(t, 'new'));
test('one can go from a view to the other and back', async (t) => {
  const page = await browser.page(t);
  await openView(page, site.url, 'all');
  for (const view of ['new', 'all']) {
    const node = await control(page, view);
    assert.ok(node, `something to press called "${VIEWS[view].name}"`);
    await page.click(node);
    await expectView(page, view);
  }
});
test('each promotion shows its description, its image and its two buttons', async (t) => {
  const page = await browser.page(t);
  await openView(page, site.url, 'all');
  for (const { title, description, image, termsLabel, joinLabel } of PROMOTIONS) {
    const texts = (await page.texts()).map(({ text }) => text);
    assert.ok(texts.includes(description), `the description of ${title}`);
    for (const label of [termsLabel, joinLabel]) {
      const node = await page.find(PRESSABLE, label);
      assert.ok(node, `the button "${label}"`);
      await page.place(node); // an image may wait until it is near the screen
    }
    const seen = await until(() => page.images(), (images) => images.some((one) => one.source.includes(image) && one.loaded));
    assert.ok(seen.some((one) => one.source.includes(image) && one.loaded && one.width >= 24 && one.height >= 24), `the image of ${title}`);
  }
});
test('every image has a text for who does not see it, or says that it needs none', async (t) => {
  const page = await browser.page(t);
  await openView(page, site.url, 'all');
  assert.deepEqual((await page.images()).filter(({ described }) => !described).map(({ source }) => source), []);
});
test('on a phone of 320 or 360 px nothing goes beyond the side of the screen', async (t) => {
  for (const width of [320, 360]) {
    const page = await browser.page(t, { width });
    for (const view of ['all', 'new']) {
      await openView(page, site.url, view);
      const widest = await page.evaluate(() => Math.max(document.documentElement.scrollWidth, document.body.scrollWidth));
      assert.ok(widest <= width, `${widest} px on a screen of ${width}`);
    }
  }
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
test('on a computer the promotions use the width of the screen', async (t) => {
  const page = await browser.page(t, { width: 1280 });
  await openView(page, site.url, 'all');
  const titles = titlesOf('all');
  const pieces = [
    ...(await page.texts()).filter(({ text }) => titles.includes(text) || PROMOTIONS.some(({ description }) => description === text)),
    ...(await page.images()).filter(({ source }) => PROMOTIONS.some(({ image }) => source.includes(image))).map(({ left, width }) => ({ left, right: left + width })),
  ];
  const used = Math.max(...pieces.map(({ right }) => right)) - Math.min(...pieces.map(({ left }) => left));
  assert.ok(used >= 640, `${used} px of 1280`);
});
test('the two views leave no error in the console', async (t) => {
  const page = await browser.page(t);
  await openView(page, site.url, 'all');
  await openView(page, site.url, 'new');
  assert.deepEqual(page.errors, []);
});
test('the page opens on the promotions of new subscribers', async (t) => {
  const page = await browser.page(t);
  await page.open(site.url);
  await expectView(page, 'new');
});
// Both, because a page that ignores the address is right about the view that it opens anyway.
test('the addresses already sent open each one its view', async (t) => {
  for (const [key, view] of [['todas', 'all'], ['novos', 'new']]) {
    const page = await browser.page(t);
    await page.open(`${site.url}/?ver=${key}`);
    await expectView(page, view);
  }
});
// Where a press leads, in the same tab or in another one.
async function leadsTo(t, label, address) {
  for (const promotion of [PROMOTIONS[0], PROMOTIONS[4]]) {
    const page = await browser.page(t);
    await openView(page, site.url, 'all');
    const node = await page.find(PRESSABLE, promotion[label]);
    assert.ok(node, `the button "${promotion[label]}"`);
    await page.click(node);
    const expected = site.url + address(promotion.id);
    const open = await until(() => page.addresses(), (addresses) => addresses.includes(expected));
    assert.ok(open.includes(expected), `${expected} in ${open}`);
  }
}
test('the button to take part leads to the subscription with that promotion', (t) => leadsTo(t, 'joinLabel', (id) => `/assinar?promocao=${id}`));
test('the button of the terms leads to the terms of that promotion', (t) => leadsTo(t, 'termsLabel', (id) => `/regulamento/${id}`));
