// The delivered site, and a real browser to look at it: Microsoft Edge without a window, through the DevTools protocol. Nothing here knows how the page was written:
// it reads the text and the places on the screen, the accessibility tree, and what the mouse and the keyboard do.
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { start } from './in-time.mjs';

const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const root = fileURLToPath(new URL('../', import.meta.url));
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// The last value of `read`, as soon as it is good. While the page changes, reading it can fail.
export async function until(read, good = Boolean, ms = 3000) {
  const end = Date.now() + ms;
  for (;;) {
    let value;
    let failure;
    try { value = await read(); } catch (error) { failure = error; }
    if (!failure && good(value)) return value;
    if (Date.now() > end) { if (failure) throw failure; return value; }
    await sleep(50);
  }
}
const remove = (folder) => rmSync(folder, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 });

// Starts the delivery with this list, by the command of its package.json. `replace` changes what is in the file.
export async function serve(promotions) {
  const folder = mkdtempSync(join(tmpdir(), 'promotions-'));
  const file = join(folder, 'promotions.json');
  const replace = (text) => writeFileSync(file, text);
  replace(JSON.stringify(promotions));
  const port = await new Promise((resolve) => {
    const probe = createServer().listen(0, 'localhost', () => { const { port: free } = probe.address(); probe.close(() => resolve(free)); });
  });
  const { NODE_TEST_CONTEXT, NODE_OPTIONS, ...env } = process.env;
  const script = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).scripts.start;
  const simple = /^node( [\w./-]+)+$/.test(script);
  const site = start(simple ? [process.execPath, ...script.split(' ').slice(1)] : script, { cwd: root, env: { ...env, PORT: String(port), PROMOTIONS_FILE: file } });
  const stop = async () => { await site.stop(); remove(folder); };
  const url = `http://localhost:${port}`;
  let over = false;
  site.exited.then(() => { over = true; });
  try {
    await until(async () => over || (await fetch(url, { signal: AbortSignal.timeout(2000) })).status, Boolean, 10_000);
    if (over) throw new Error('the site ended as soon as it started');
  } catch (error) {
    await stop();
    throw error;
  }
  return { url, replace, stop };
}

export async function openBrowser() {
  if (!existsSync(EDGE)) throw new Error(`these tests need Microsoft Edge in ${EDGE}`);
  const profile = mkdtempSync(join(tmpdir(), 'edge-'));
  const edge = start([EDGE, '--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check',
    '--disable-background-networking', '--disable-component-update', '--disable-sync', '--disable-extensions', '--lang=pt-BR',
    '--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE localhost', 'about:blank']);
  let socket;
  let number = 0;
  const waiting = new Map();
  const listeners = new Map(); // by session
  const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
    const id = ++number;
    const timer = setTimeout(() => { waiting.delete(id); reject(new Error(`the browser did not answer ${method}`)); }, 10_000);
    waiting.set(id, ({ error, result }) => { clearTimeout(timer); if (error) reject(new Error(`${method}: ${error.message}`)); else resolve(result); });
    socket.send(JSON.stringify({ id, method, params, sessionId }));
  });
  const close = async () => {
    let closed = false;
    edge.exited.then(() => { closed = true; });
    try { await send('Browser.close'); } catch { /* ended below */ }
    await until(() => closed, Boolean, 5000);
    await edge.stop({ all: !closed });
    remove(profile);
  };
  try {
    const [port, path] = await until(() => readFileSync(join(profile, 'DevToolsActivePort'), 'utf8').split('\n'), (lines) => lines.length > 1, 20_000);
    socket = new WebSocket(`ws://127.0.0.1:${port}${path}`);
    await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = () => reject(new Error('no connection to the browser')); });
    socket.onmessage = ({ data }) => {
      const message = JSON.parse(data);
      if (message.id) { waiting.get(message.id)?.(message); waiting.delete(message.id); } else listeners.get(message.sessionId)?.(message);
    };
  } catch (error) {
    await close();
    throw error;
  }
  return { close, page: (t, options) => newPage({ send, listeners }, t, options) };
}

// Runs in the page. Each piece of text that a person can see, with its place. `whole` has the texts of the elements that begin with it, for a sentence with
// a part in <em>; `control` is the text of what one presses, when it is inside one.
function seenTexts() {
  const texts = [];
  const clean = (text) => text.replace(/\s+/g, ' ').trim();
  const hidden = (element) => {
    if (!element.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return true;
    // Text only for screen readers: a box of one pixel.
    for (let one = element; one; one = one.parentElement) {
      const { width, height } = one.getBoundingClientRect();
      if ((width <= 1 || height <= 1) && getComputedStyle(one).overflow !== 'visible') return true;
    }
    return false;
  };
  const walk = (node) => {
    if (node.shadowRoot) walk(node.shadowRoot);
    for (const child of node.childNodes) {
      if (child.nodeType === Node.ELEMENT_NODE) { walk(child); continue; }
      const text = child.nodeType === Node.TEXT_NODE ? clean(child.data) : '';
      const parent = child.parentElement ?? node.host;
      if (!text || !parent || hidden(parent)) continue;
      const range = document.createRange();
      range.selectNodeContents(child);
      const { left, top, width, height, right, bottom } = range.getBoundingClientRect();
      if (width > 1 && height > 1 && right + scrollX > 0 && bottom + scrollY > 0) {
        const whole = [];
        for (let one = parent; one && one !== document.body && clean(one.textContent).startsWith(text) && one.textContent.length < 300; one = one.parentElement) {
          const first = document.createTreeWalker(one, NodeFilter.SHOW_TEXT, (node) => (node.data.trim() ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP)).nextNode();
          if (first !== child) break;
          whole.push(clean(one.textContent));
        }
        const control = clean(parent.closest('button, a, label, select, [role=button], [role=link], [role=tab], [role=radio], [role=menuitem], [role=menuitemradio]')?.textContent ?? '');
        texts.push({ text, whole, control, left: left + scrollX, top: top + scrollY, right: right + scrollX, bottom: bottom + scrollY });
      }
    }
  };
  walk(document.body);
  return texts;
}
// Runs in the page. The images that a person can see: elements, or backgrounds.
function seenImages() {
  const images = [];
  const walk = (node) => {
    for (const element of node.querySelectorAll('*')) {
      if (element.shadowRoot) walk(element.shadowRoot);
      const isImage = element.localName === 'img';
      const source = isImage ? element.currentSrc || element.src : getComputedStyle(element).backgroundImage;
      const { left, width, height } = element.getBoundingClientRect();
      if (source === 'none' || !element.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
      images.push({
        source, left: left + scrollX, width, height, loaded: !isImage || (element.complete && element.naturalWidth > 0),
        described: !isImage || element.hasAttribute('alt') || element.hasAttribute('aria-label') || element.hasAttribute('aria-labelledby') || Boolean(element.closest('[aria-hidden="true"], [role="presentation"], [role="none"]')),
      });
    }
  };
  walk(document);
  return images;
}
// Run in the page, on one element. A radio or checkbox may be only its label for who sees it. The point to press is in the largest piece: the middle of a
// link in two lines can be on what is beside it.
function placeOf() {
  this.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' });
  const boxes = [this, ...(this.labels ?? [])].map((one) => one.getBoundingClientRect()).sort((a, b) => b.width * b.height - a.width * a.height);
  const [{ width, height }] = boxes;
  const pieces = [this, ...(this.labels ?? [])].flatMap((one) => [...one.getClientRects()]).sort((a, b) => b.width * b.height - a.width * a.height);
  const piece = pieces[0] ?? boxes[0];
  return { x: piece.left + piece.width / 2, y: piece.top + piece.height / 2, width, height };
}
function isFocused() {
  let active = document.activeElement;
  while (active?.shadowRoot?.activeElement) active = active.shadowRoot.activeElement;
  return active === this || (active?.localName === 'select' && active === this.closest('select'));
}
function select() {
  const list = this.closest('select');
  list.value = this.value;
  for (const type of ['input', 'change']) list.dispatchEvent(new Event(type, { bubbles: true }));
}
const isCurrent = function () { return this.selected === true || Boolean(this.closest('[aria-current]:not([aria-current="false"])')); };
// Runs in the page. The smallest thing on the screen with this text, a heading only when there is nothing else.
function withText(name) {
  const clean = (text) => text.replace(/\s+/g, ' ').trim().toLowerCase();
  return [...document.querySelectorAll('body *')]
    .filter((one) => one.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && clean(one.textContent).includes(clean(name)))
    .sort((a, b) => /^h\d$/.test(a.localName) - /^h\d$/.test(b.localName) || a.textContent.length - b.textContent.length || b.contains(a) - a.contains(b))[0];
}

const plain = (text) => (text ?? '').replace(/\s+/g, ' ').trim().toLowerCase();
const KEYS = { Tab: 9, Enter: 13, Space: 32, ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40 };

// A tab of its own, with nothing kept from the others, closed with the test. A narrow one behaves like a phone.
async function newPage({ send, listeners }, t, { width = 360 } = {}) {
  const { browserContextId } = await send('Target.createBrowserContext');
  t.after(() => send('Target.disposeBrowserContext', { browserContextId }));
  const { targetId } = await send('Target.createTarget', { url: 'about:blank', browserContextId });
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
  const call = (method, params) => send(method, params, sessionId);
  const errors = [];
  let answer; // for the requests of the list
  listeners.set(sessionId, ({ method, params }) => {
    if (method === 'Runtime.exceptionThrown') errors.push(params.exceptionDetails.exception?.description ?? params.exceptionDetails.text);
    if (method === 'Runtime.consoleAPICalled' && params.type === 'error') errors.push(params.args.map(({ value, description }) => value ?? description).join(' '));
    if (method === 'Log.entryAdded' && params.entry.level === 'error' && !/\/favicon\.ico/.test(params.entry.url)) errors.push(`${params.entry.text} ${params.entry.url}`);
    if (method === 'Fetch.requestPaused') answer(params.requestId).catch(() => {}); // the tab may be closing
  });
  for (const domain of ['Page', 'Runtime', 'Log', 'DOM', 'Accessibility']) await call(`${domain}.enable`);
  await call('Emulation.setDeviceMetricsOverride', { width, height: 740, deviceScaleFactor: 1, mobile: width < 600 });
  await call('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });

  const evaluate = async (work, ...args) => {
    const { result, exceptionDetails } = await call('Runtime.evaluate', { expression: `(${work})(...${JSON.stringify(args)})`, returnByValue: true, awaitPromise: true });
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
    return result.value;
  };
  const on = async ({ backendDOMNodeId }, work) => {
    const { object } = await call('DOM.resolveNode', { backendNodeId: backendDOMNodeId });
    return (await call('Runtime.callFunctionOn', { objectId: object.objectId, functionDeclaration: String(work), returnByValue: true })).result.value;
  };
  // What a screen reader finds with one of these roles and this text in the name. The shortest name first: a whole card can be a link too.
  const find = async (roles, name) => (await call('Accessibility.getFullAXTree')).nodes
    .filter((node) => !node.ignored && node.backendDOMNodeId && roles.includes(node.role?.value) && plain(node.name?.value).includes(plain(name)))
    .sort((a, b) => a.name.value.length - b.name.value.length)[0];
  const page = {
    errors, evaluate, find,
    open: async (address) => {
      const { errorText } = await call('Page.navigate', { url: address });
      if (errorText) throw new Error(`${address}: ${errorText}`);
      await until(() => evaluate(() => document.readyState), (state) => state === 'complete');
    },
    // What a mouse finds, when a screen reader finds nothing.
    findText: async (name) => {
      const { result } = await call('Runtime.evaluate', { expression: `(${withText})(${JSON.stringify(name)})` });
      if (!result.objectId) return undefined;
      const { node } = await call('DOM.describeNode', { objectId: result.objectId });
      return { backendDOMNodeId: node.backendNodeId, role: { value: 'text' }, name: { value: name } };
    },
    texts: () => evaluate(seenTexts),
    images: () => evaluate(seenImages),
    // The titles on the screen, in the order of who reads: from top to bottom, then from left to right.
    titles: async (promotions) => (await evaluate(seenTexts))
      .map((seen) => ({ ...seen, title: promotions.map(({ title }) => title).find((title) => [seen.text, ...seen.whole].some((text) => plain(text) === plain(title))) }))
      .filter(({ title }) => title).sort((a, b) => (Math.abs(a.top - b.top) > 4 ? a.top - b.top : a.left - b.left)).map(({ title }) => title),
    place: (node) => on(node, placeOf),
    click: async (node) => {
      if (node.role.value === 'option') return on(node, select);
      const { x, y } = await on(node, placeOf);
      for (const type of ['mousePressed', 'mouseReleased']) await call('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 });
    },
    press: async (key) => {
      const text = { Enter: '\r', Space: ' ' }[key];
      const params = { key: key === 'Space' ? ' ' : key, code: key, windowsVirtualKeyCode: KEYS[key] };
      await call('Input.dispatchKeyEvent', { type: text ? 'keyDown' : 'rawKeyDown', text, ...params });
      await call('Input.dispatchKeyEvent', { type: 'keyUp', ...params });
    },
    focused: (node) => on(node, isFocused),
    // What tells a screen reader that this is the chosen one.
    chosen: async (node) => (node.properties ?? []).some(({ name, value }) => ['selected', 'checked', 'pressed', 'disabled'].includes(name) && String(value.value) === 'true') || on(node, isCurrent),
    // Every address open in this tab and in the ones it opened.
    addresses: async () => (await send('Target.getTargets')).targetInfos.filter((one) => one.browserContextId === browserContextId).map(({ url }) => url),
    // From now on the browser answers the requests of the list by itself, or never does.
    intercept: async (fail) => {
      answer = async (requestId) => (fail === 'never' ? undefined : fail === 'connection'
        ? call('Fetch.failRequest', { requestId, errorReason: 'ConnectionRefused' })
        : call('Fetch.fulfillRequest', { requestId, responseCode: 503, body: Buffer.from('<h1>x</h1>').toString('base64') }));
      await call('Fetch.enable', { patterns: [{ urlPattern: '*/api/promotions*' }] });
    },
  };
  return page;
}
