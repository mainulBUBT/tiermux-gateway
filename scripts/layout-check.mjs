// Layout harness over obscura's CDP server (obscura serve -p 9222).
//
//   obscura serve -p 9222 --allow-private-network &
//   npm run layout -- http://localhost:8788 320,360,390,768,1280 / /models /docs /login
//
// It is not part of `npm test`: it needs a running gateway and the browser,
// and the unit test in test/site.test.js covers the markup and the CSS rules
// that keep this passing.
//
// Loads each public page at each width with device metrics emulation -- the
// thing `obscura fetch` cannot do (it has no viewport) -- and reports the
// things a phone shows a reader: a page wider than the screen, an element
// poking out of it, text under 10px, a tap target under 28px. Exits non-zero
// on any overflow, so it can gate a change.
//
//   node layout-check.mjs [base] [widths] [paths...]
//   node layout-check.mjs http://localhost:8788 360,390,768,1280 / /models /docs
// Screenshots (viewport-sized, one per page at 360) go to ./shots when SHOTS=1.
import { mkdirSync, writeFileSync } from 'node:fs';

const BASE = process.argv[2] || 'http://localhost:8788';
const WIDTHS = (process.argv[3] || '360,390,768,1280').split(',').map(Number);
const PATHS = process.argv.slice(4).length ? process.argv.slice(4) : ['/', '/models', '/docs', '/login'];
const SHOTS = process.env.SHOTS === '1';
const SHOT_DIR = process.env.SHOT_DIR || './shots';

const AUDIT = `(() => {
  const cw = document.documentElement.clientWidth;
  const sw = document.documentElement.scrollWidth;
  const all = Array.from(document.querySelectorAll('body *'));
  const over = all.filter((e) => {
    const r = e.getBoundingClientRect();
    if (r.width <= 0 || r.right <= cw + 1) return false;
    for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) {
      const o = getComputedStyle(p).overflowX;
      if (o === 'auto' || o === 'scroll' || o === 'hidden') return false;
    }
    return true;
  }).slice(0, 8).map((e) => e.tagName.toLowerCase()
    + (typeof e.className === 'string' && e.className ? '.' + e.className.trim().split(/\\s+/).join('.') : '')
    + ' w=' + Math.round(e.getBoundingClientRect().width)
    + ' r=' + Math.round(e.getBoundingClientRect().right));
  const leaves = all.filter((e) => !e.children.length && e.textContent.trim());
  const tiny = leaves.filter((e) => parseFloat(getComputedStyle(e).fontSize) < 10).length;
  const tap = Array.from(document.querySelectorAll('a,button,input,select'))
    .filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && (r.height < 28 || r.width < 28); }).length;
  return JSON.stringify({ cw, sw, over, tiny, tap });
})()`;

const CDP = process.env.CDP || 'ws://127.0.0.1:9222/devtools/browser';
const ws = new WebSocket(CDP);
let seq = 0;
const pending = new Map();
const waiters = [];

ws.onmessage = (ev) => {
  const msg = JSON.parse(ev.data);
  if (msg.id && pending.has(msg.id)) {
    const { resolve, reject } = pending.get(msg.id);
    pending.delete(msg.id);
    if (msg.error) reject(new Error(msg.error.message)); else resolve(msg.result);
    return;
  }
  if (msg.method) {
    const i = waiters.findIndex((w) => w.method === msg.method && w.sessionId === msg.sessionId);
    if (i !== -1) waiters.splice(i, 1)[0].resolve(msg.params);
  }
};

function send(method, params = {}, sessionId) {
  const id = ++seq;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
  });
}

function waitEvent(method, sessionId, ms = 20000) {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('timeout waiting for ' + method)), ms);
    waiters.push({ method, sessionId, resolve: (p) => { clearTimeout(t); resolve(p); } });
  });
}

await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; }).catch(() => {
  console.error('no CDP at ' + CDP + ' -- start `obscura serve -p 9222 --allow-private-network` first');
  process.exit(2);
});

const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
await send('Page.enable', {}, sessionId);
await send('Runtime.enable', {}, sessionId);
if (SHOTS) mkdirSync(SHOT_DIR, { recursive: true });

let bad = 0;
for (const width of WIDTHS) {
  await send('Emulation.setDeviceMetricsOverride', {
    width, height: Math.min(900, Math.round(width * 2.1)), deviceScaleFactor: 1, mobile: width < 700
  }, sessionId);
  for (const path of PATHS) {
    const loaded = waitEvent('Page.loadEventFired', sessionId);
    await send('Page.navigate', { url: BASE + path }, sessionId);
    await loaded;
    await new Promise((r) => setTimeout(r, 120));
    const { result } = await send('Runtime.evaluate', { expression: AUDIT, returnByValue: true }, sessionId);
    const a = JSON.parse(result.value);
    const overflow = a.sw > a.cw || a.over.length > 0;
    if (overflow) bad++;
    console.log(`${overflow ? 'FAIL' : 'ok  '} ${String(width).padStart(4)}px ${path.padEnd(9)} ` +
      `scroll ${a.sw} vs ${a.cw}` + (a.over.length ? '  over: ' + a.over.join(' | ') : '') +
      (a.tiny ? '  tiny-text:' + a.tiny : '') + (a.tap ? '  small-tap:' + a.tap : ''));
    if (SHOTS) {
      const shot = await send('Page.captureScreenshot', { format: 'jpeg', quality: 70 }, sessionId);
      const name = path.replace(/\W+/g, '') || 'home';
      writeFileSync(`${SHOT_DIR}/${name}-${width}.jpg`, Buffer.from(shot.data, 'base64'));
    }
  }
}

await send('Target.closeTarget', { targetId });
ws.close();
console.log(bad ? `\n${bad} layout problem(s)` : '\nno layout problem');
process.exit(bad ? 1 : 0);
