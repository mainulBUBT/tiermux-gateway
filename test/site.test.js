// The public site, read the way a browser reads it.
//
// These pages are built as one string with no build step, so the things that
// break them are invisible to a compiler: a nav link whose class attribute is
// never closed (the browser swallows the label), a count in the copy that a
// parked key makes untrue, a grid child that will not shrink under a <pre> and
// pushes the page wider than a phone. The tests below read the markup and the
// stylesheet the way the browser does, so a regression fails here instead of
// on a phone.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { rmSync, mkdirSync } from 'node:fs';

import { createApp } from '../src/app.js';
import { createSqliteStore } from '../src/store/sqlite-store.js';
import { resetConfigCache } from '../src/config.js';
import * as repo from '../src/store/repo.js';

const DIR = './test/.tmp-site';
const FORM = { 'content-type': 'application/x-www-form-urlencoded' };
const PAGES = ['/', '/models', '/docs', '/login'];
let app, store;

before(async () => {
  rmSync(DIR, { recursive: true, force: true });
  mkdirSync(DIR, { recursive: true });
  store = createSqliteStore(DIR + '/site.db');
  app = createApp({ createStore: () => store });
  resetConfigCache();

  const install = await app.request('http://t/panel/install', {
    method: 'POST', headers: FORM, body: new URLSearchParams({ username: 'admin', password: 'password1234' })
  });
  assert.equal(install.status, 303);

  // The mode this install runs in: a private gateway, one name to offer.
  await repo.setSetting(store, 'own_models_only', '1');
  await repo.putConfig(store, {
    version: 1,
    generated_at: new Date().toISOString(),
    providers: [
      { provider_id: 'acme', base_url: 'https://acme.test/v1', keyless: true,
        models: [{ model_id: 'acme-1', key: 'acme-1', free: true, tools: true }] },
      { provider_id: 'bulk', base_url: 'https://bulk.test/v1', keyless: true,
        models: [{ model_id: 'bulk-1', key: 'bulk-1', free: false, tools: true }] }
    ],
    aliases: []
  });
  resetConfigCache();
});

async function page(path) {
  const res = await app.request('http://t' + path, { headers: { accept: 'text/html,application/xhtml+xml' } });
  assert.equal(res.status, 200, path + ' answers a browser');
  return res.text();
}

test('every page names the phone as its viewport, so a browser lays it out at the device width', async () => {
  for (const path of PAGES) {
    const html = await page(path);
    assert.match(html, /<meta name="viewport" content="width=device-width,initial-scale=1">/, path + ' carries the viewport meta');
  }
});

test('a nav link the page is on keeps its label, with one closed class attribute', async () => {
  for (const [path, label] of [['/models', 'Models'], ['/docs', 'Docs']]) {
    const html = await page(path);
    const nav = html.slice(html.indexOf('<nav class="top">'), html.indexOf('</nav>'));
    assert.ok(nav.includes('>' + label + '</a>'), path + ' still shows its own name in the nav');
    assert.match(nav, new RegExp('<a href="[^"]*" class="on">' + label + '</a>'),
      path + ' marks the current link with a class attribute that is closed');
    assert.ok(!/class="on[^"]/.test(nav), 'no class attribute is left open for the browser to swallow the label into');
  }
});

test('the nav still offers Models and Docs on a phone', async () => {
  const html = await page('/');
  const nav = html.slice(html.indexOf('<nav class="top">'), html.indexOf('</nav>'));
  // Only the landing anchor is dropped on a narrow screen: the two pages a
  // reader can navigate to stay. A hidden link is `hide-sm`.
  assert.match(nav, /<a href="\/models">Models<\/a>/i, 'Models is not hidden on a phone');
  assert.match(nav, /<a href="\/docs">Docs<\/a>/i, 'Docs is not hidden on a phone');
  assert.match(nav, /<a href="#how" class="hide-sm">How it works<\/a>/, 'only the landing anchor is hidden');
  assert.ok(html.includes('@media(max-width:560px){header.site .wrap{gap:10px}'),
    'a narrow header has its own tighter spacing');
  assert.ok(html.includes('@media(max-width:420px){header.site .wrap{flex-wrap:wrap'),
    'under 420 the nav drops to a second line instead of pushing the page wider');
});

test('no page puts a provider or model count in front of a visitor', async () => {
  // The count moves with every key that is parked, so a number here is a
  // promise the gateway cannot keep. One name (`prism`) is what it offers.
  for (const path of PAGES) {
    const html = await page(path);
    const text = html.slice(html.indexOf('<body'), html.indexOf('</body>')).replace(/<script[\s\S]*?<\/script>/g, '');
    const counts = text.match(/\b\d[\d,]* (?:providers?|models?)\b/g) || [];
    assert.deepEqual(counts, [], path + ' names no count: ' + counts.join(', '));
  }
});

test('the layout keeps a long code line from widening the page on a phone', async () => {
  const html = await page('/');
  const css = html.slice(html.indexOf('<style>'), html.indexOf('</style>'));

  // A grid child defaults to min-width:auto (its content's min-content width),
  // so one long <pre> line would hold the whole page wider than the phone.
  assert.match(css, /\.hero-grid>\*,\s*\.split>\*,\s*\.doc-layout>\*,\s*\.acct>\*,\s*\.flow>\*,\s*\.cards>\*\{min-width:0\}/,
    'grid children are allowed to shrink');
  assert.match(css, /\.term\{[^}]*min-width:0;max-width:100%/, 'the terminal frame is bounded by its column');
  assert.match(css, /\.term pre\{[^}]*overflow:auto/, 'a long line scrolls inside the terminal frame');
  assert.match(css, /@media\(max-width:520px\)\{\.wrap\{padding:0 18px\}\}/, 'the page gutter narrows with the screen');

  // The breakpoints a phone actually hits: 360, 390, 430 points are all inside
  // the small end of each of these.
  for (const width of [520, 560, 640, 720, 860, 900, 920, 980]) {
    assert.ok(css.includes('@media(max-width:' + width + 'px)') || css.includes('@media(max-width:' + width + 'px),'),
      'a breakpoint at ' + width + 'px');
  }
});

test('one model on the page is a card, not four table columns squeezed onto a phone', async () => {
  const html = await page('/models');
  assert.match(html, /class="pcard"/, 'prism is a card when it is the only entry on the page');
  assert.equal((html.match(/class="mrow"/g) || []).length, 0, 'no catalogue rows in a private install');
  assert.ok(html.includes('data-copy="prism"'), 'the name is still copyable');
  assert.match(html, /\.pcard \.facts\{display:flex;gap:34px;flex-wrap:wrap/, 'its facts wrap on a phone');

  const css = html.slice(html.indexOf('<style>'), html.indexOf('</style>'));
  assert.match(css, /table\.mtable\{min-width:560px\}/, 'the catalogue table scrolls rather than crushing its columns');
});

test('a footer link is a tap target, not a 15px line of text', async () => {
  const html = await page('/');
  const css = html.slice(html.indexOf('<style>'), html.indexOf('</style>'));
  assert.match(css, /footer\.site ul a,footer\.site ul li\{display:inline-block;padding:5px 0\}/,
    'footer links carry their own padding');
  assert.ok(!/font-size:9\.8px/.test(css), 'no label is smaller than 10px');
});

test('the pages load nothing from another origin', async () => {
  for (const path of PAGES) {
    const html = await page(path);
    assert.ok(!/<link[^>]+href="https?:\/\//.test(html), path + ' links no external stylesheet');
    assert.ok(!/<script[^>]+src="https?:\/\//.test(html), path + ' loads no external script');
  }
});
