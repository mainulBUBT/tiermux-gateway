// The setup wizard page, served locally by setup.mjs.
//
// Same design tokens as the panel, so the thing you set up looks like the thing
// you end up using. The layout is the one installers have converged on because
// it works: a fixed dark rail that answers "where am I and what will this cost
// me" for the whole session, and one task at a time in the light column beside
// it. Three tasks: check the machine, pick where it runs, and (on Cloudflare)
// hand over a token and watch the deploy happen.
import { STYLES } from '../panel/styles.js';

const EXTRA = `
/* ---------- shell ----------
   A two-column grid rather than a centred card: the rail carries the progress
   and the requirements permanently, so the working column never has to spend
   space re-explaining where the installer is. */
.setup { display: grid; grid-template-columns: 312px minmax(0, 1fr); min-height: 100vh; }

.aside {
  position: sticky; top: 0; height: 100vh; overflow-y: auto;
  padding: 32px 28px 26px;
  background: var(--rail); color: var(--rail-text);
  background-image: radial-gradient(680px 340px at 0% -8%, rgba(129,140,248,.16), transparent 62%);
  border-right: 1px solid rgba(255,255,255,.07);
  display: flex; flex-direction: column;
}
.aside .brand { padding: 0; margin-bottom: 34px; }
.aside .brand-name { font-size: 19px; }

/* The progress rail. Nodes joined by a hairline that is drawn as a pseudo
   element on each step, so the join always tracks the dot no matter what the
   labels wrap to. */
.steps { display: flex; flex-direction: column; }
.rstep { position: relative; display: grid; grid-template-columns: 26px minmax(0, 1fr); gap: 14px; padding: 9px 0; }
.rstep::before {
  content: ""; position: absolute; left: 13px; top: 37px; bottom: -1px; width: 1px;
  background: rgba(255,255,255,.11); transition: background var(--speed);
}
.rstep:last-child::before { display: none; }
.rstep.done::before { background: rgba(122,224,168,.45); }
.rdot {
  position: relative; z-index: 1;
  width: 26px; height: 26px; border-radius: 50%;
  border: 1px solid rgba(255,255,255,.16); background: rgba(255,255,255,.04);
  color: var(--rail-faint);
  display: flex; align-items: center; justify-content: center;
  font-family: var(--mono); font-size: 11.5px; font-weight: 600;
  transition: background var(--speed), border-color var(--speed), color var(--speed), box-shadow var(--speed);
}
.rstep.active .rdot { background: var(--rail-accent); border-color: var(--rail-accent); color: var(--rail); box-shadow: 0 0 0 4px rgba(129,140,248,.15); }
/* The number gives way to the check without the JS ever touching the dot's
   text — one writer for state, and it is the class name. */
.rstep.done .rdot { background: rgba(122,224,168,.13); border-color: rgba(122,224,168,.5); color: var(--ok); font-size: 0; }
.rstep.done .rdot::after { content: "\\2713"; font-size: 12.5px; }
.rtitle { display: block; font-size: 13.5px; font-weight: 500; color: var(--rail-muted); line-height: 26px; }
.rsub { display: block; font-size: 12px; color: var(--rail-faint); line-height: 1.5; margin-top: -1px; }
.rstep.active .rtitle { color: var(--rail-text); font-weight: 600; }
.rstep.done .rtitle { color: var(--rail-muted); }

.aside-block { margin-top: 34px; padding-top: 22px; border-top: 1px solid rgba(255,255,255,.08); }
.aside-title { font-family: var(--mono); font-size: 10px; letter-spacing: .16em; text-transform: uppercase; color: var(--rail-faint); margin-bottom: 12px; }
.needs { margin: 0; padding: 0; list-style: none; display: flex; flex-direction: column; gap: 10px; }
.needs li { position: relative; padding-left: 18px; font-size: 12.5px; line-height: 1.55; color: var(--rail-muted); }
.needs li::before { content: ""; position: absolute; left: 0; top: 7px; width: 5px; height: 5px; border-radius: 50%; background: var(--rail-accent); opacity: .8; }
.needs strong { color: var(--rail-text); font-weight: 600; }

.aside-foot { margin-top: auto; padding-top: 26px; display: flex; align-items: center; gap: 10px; }
.aside-foot .note { font-size: 11.5px; line-height: 1.5; color: var(--rail-faint); flex: 1 1 auto; }
.aside-foot .ghost { flex: 0 0 auto; }

/* ---------- working column ---------- */
.main { padding: 60px 56px 72px; display: flex; }
.main-inner { width: 100%; max-width: 616px; margin: 0 auto; display: flex; flex-direction: column; }
.whead { margin-bottom: 26px; }
.whead .step-of { font-family: var(--mono); font-size: 10px; letter-spacing: .16em; text-transform: uppercase; color: var(--text-faint); }
.whead h1 { margin: 9px 0 0; font-size: 25px; font-weight: 700; letter-spacing: -.025em; line-height: 1.2; }
.whead p { margin: 10px 0 0; font-size: 13.5px; line-height: 1.65; color: var(--text-muted); max-width: 58ch; }

/* One pane at a time. The fade is short enough to read as a page turn rather
   than as an animation worth watching. */
.pane { display: none; }
.pane.on { display: block; animation: rise 180ms ease-out; }
@keyframes rise { from { opacity: 0; transform: translateY(5px); } to { opacity: 1; transform: none; } }

.block { border: 1px solid var(--border); background: var(--surface); border-radius: var(--radius-lg); box-shadow: var(--shadow-sm); }
.block + .block { margin-top: 14px; }
.block-head { display: flex; align-items: center; gap: 10px; padding: 13px 18px; border-bottom: 1px solid var(--hairline); }
.block-head .eyebrow:first-child { flex: 1 1 auto; }
.block-body { padding: 4px 18px; }
.block-note { padding: 12px 18px; border-top: 1px solid var(--hairline); background: var(--surface-2); font-size: 12.5px; color: var(--text-muted); line-height: 1.6; border-radius: 0 0 var(--radius-lg) var(--radius-lg); }

/* ---------- status icon ----------
   Content-free in the markup: the glyph comes from the class, so a line can be
   promoted from running to done by rewriting one attribute. */
.ico { width: 18px; height: 18px; flex: 0 0 auto; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: 10px; font-weight: 700; line-height: 1; }
.ico.ok { background: var(--ok-soft); color: var(--ok); }
.ico.ok::after { content: "\\2713"; }
.ico.bad { background: var(--danger-soft); color: var(--danger-text); }
.ico.bad::after { content: "\\2715"; }
.ico.warn { background: var(--warn-soft); color: var(--warn); }
.ico.warn::after { content: "!"; }
.ico.wait { background: var(--track); color: var(--text-faint); }
.ico.wait::after { content: "\\00B7"; font-size: 15px; }
.spin { width: 18px; height: 18px; flex: 0 0 auto; border-radius: 50%; border: 1.5px solid var(--track); border-top-color: var(--accent); animation: spin .7s linear infinite; }
@keyframes spin { to { transform: rotate(360deg); } }

/* ---------- environment checks ----------
   A grid, not spans in a row: the name, the detail and the measured value each
   own a cell, so a long detail wraps under itself and the value stays put. */
.check { display: grid; grid-template-columns: 18px minmax(0, 1fr) auto; gap: 13px; align-items: start; padding: 14px 0; }
.check + .check { border-top: 1px solid var(--hairline); }
.check .ico, .check .spin { margin-top: 1px; }
.check-name { display: block; font-size: 13.5px; font-weight: 550; }
.check-detail { display: block; font-size: 12.5px; color: var(--text-muted); margin-top: 3px; line-height: 1.6; }
.check-value { font-family: var(--mono); font-size: 11.5px; color: var(--text-muted); background: var(--bg-sunken); border: 1px solid var(--border); border-radius: var(--radius-pill); padding: 3px 10px; white-space: nowrap; }
.sk { display: block; height: 12px; border-radius: 4px; background: linear-gradient(90deg, var(--track), var(--surface-hover), var(--track)); background-size: 220% 100%; animation: sk 1.3s ease-in-out infinite; }
@keyframes sk { 0% { background-position: 120% 0; } 100% { background-position: -20% 0; } }

/* ---------- install vs update ----------
   Two cards, not a checkbox: the difference decides what the whole screen
   says, so it is a choice made deliberately rather than a box tucked in a
   corner. Detected by default, overridable by hand. */
.modes { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-bottom: 16px; }
@media (max-width: 620px) { .modes { grid-template-columns: 1fr; } }
.mode {
  display: grid; grid-template-columns: 16px minmax(0, 1fr); gap: 11px;
  text-align: left; font: inherit; color: inherit; cursor: pointer;
  border: 1px solid var(--border-strong); background: var(--surface);
  border-radius: var(--radius); padding: 12px 14px;
  transition: border-color var(--speed), background var(--speed), box-shadow var(--speed);
}
.mode:hover { border-color: var(--accent); background: var(--surface-hover); }
.mode:focus-visible { outline: none; box-shadow: var(--ring); }
.mode[aria-pressed="true"] { border-color: var(--accent); background: var(--accent-soft); box-shadow: inset 0 0 0 1px var(--accent); }
.mode .opt-mark { width: 16px; height: 16px; margin-top: 1px; }
.mode[aria-pressed="true"] .opt-mark { border-color: var(--accent); background: var(--accent); }
.mode[aria-pressed="true"] .opt-mark::after { content: ""; position: absolute; inset: 4px; border-radius: 50%; background: var(--on-accent); }
.mode-title { display: block; font-size: 13px; font-weight: 600; }
.mode-sub { display: block; font-size: 12px; color: var(--text-muted); line-height: 1.5; margin-top: 3px; }

/* An update's installer has made a token before; the walkthrough collapses to
   its header rather than disappearing, so it is still there to open. */
.block.folded .block-body, .block.folded .block-note { display: none; }
.block.folded .block-head { border-bottom: none; }

/* ---------- the choice ---------- */
.opts { display: flex; flex-direction: column; gap: 12px; }
.opt {
  position: relative; display: grid; grid-template-columns: 18px minmax(0, 1fr); gap: 14px;
  text-align: left; font: inherit; color: inherit; cursor: pointer;
  border: 1px solid var(--border-strong); background: var(--surface);
  border-radius: var(--radius-lg); padding: 17px 18px;
  transition: border-color var(--speed), background var(--speed), box-shadow var(--speed);
}
.opt:hover { border-color: var(--accent); background: var(--surface-hover); }
.opt:focus-visible { outline: none; box-shadow: var(--ring); }
.opt[aria-pressed="true"] { border-color: var(--accent); background: var(--accent-soft); box-shadow: inset 0 0 0 1px var(--accent); }
.opt-mark { width: 18px; height: 18px; margin-top: 2px; border-radius: 50%; border: 1.5px solid var(--border-strong); position: relative; transition: border-color var(--speed), background var(--speed); }
.opt[aria-pressed="true"] .opt-mark { border-color: var(--accent); background: var(--accent); }
.opt[aria-pressed="true"] .opt-mark::after { content: ""; position: absolute; inset: 4.5px; border-radius: 50%; background: var(--on-accent); }
.opt-title { display: flex; align-items: center; gap: 9px; font-size: 14px; font-weight: 600; letter-spacing: -.01em; }
.opt-sub { display: block; font-size: 12.5px; color: var(--text-muted); line-height: 1.6; margin-top: 5px; }
.opt-facts { display: flex; flex-wrap: wrap; gap: 5px 15px; margin-top: 11px; }
.opt-facts span { display: inline-flex; align-items: center; gap: 7px; font-size: 12px; color: var(--text-faint); }
.opt-facts span::before { content: ""; width: 4px; height: 4px; border-radius: 50%; background: currentColor; opacity: .7; }
.tag { font-family: var(--mono); font-size: 9.5px; font-weight: 600; letter-spacing: .1em; text-transform: uppercase; padding: 3px 8px; border-radius: var(--radius-pill); background: var(--accent-soft); border: 1px solid var(--accent-border); color: var(--accent-text); }

/* ---------- the token instructions ---------- */
.howto { list-style: none; margin: 0; padding: 0; }
.howto li { display: grid; grid-template-columns: 22px minmax(0, 1fr); gap: 13px; padding: 14px 0; font-size: 13.5px; line-height: 1.6; }
.howto li + li { border-top: 1px solid var(--hairline); }
.hn { width: 22px; height: 22px; border-radius: 50%; background: var(--bg-sunken); border: 1px solid var(--border); color: var(--text-muted); font-family: var(--mono); font-size: 11px; font-weight: 600; display: flex; align-items: center; justify-content: center; margin-top: 1px; }
/* Three permissions, one row each. A table is read down a column; the same
   three facts written inline get read as prose and mis-set. */
.perms { display: block; margin-top: 11px; border: 1px solid var(--border); border-radius: var(--radius); overflow: hidden; }
.perm { display: grid; grid-template-columns: 84px minmax(0, 1fr) auto; gap: 12px; align-items: center; padding: 9px 12px; font-family: var(--mono); font-size: 12px; }
.perm + .perm { border-top: 1px solid var(--hairline); }
.perm.hd { background: var(--surface-2); font-size: 9.5px; letter-spacing: .14em; text-transform: uppercase; color: var(--text-faint); padding: 7px 12px; }
.perm .scope { color: var(--text-faint); }
.perm .lvl { font-family: var(--font); font-size: 11px; font-weight: 600; padding: 2px 9px; border-radius: var(--radius-pill); background: var(--accent-soft); color: var(--accent-text); }

/* The verdict under a field: whether the name just typed is free, taken, or
   about to overwrite something. Sits between the field and the preview, where
   it is read before the button is pressed rather than after. */
.fnote { display: grid; grid-template-columns: 15px minmax(0, 1fr); gap: 10px; align-items: start; margin-top: 10px; font-size: 12.5px; line-height: 1.55; color: var(--text-muted); }
.fnote .ico { width: 15px; height: 15px; font-size: 9px; margin-top: 1px; }
.fnote.is-warn { color: var(--warn); }
.fnote b { color: var(--text); font-family: var(--mono); font-size: 12px; font-weight: 600; }
.fnote.is-warn b { color: inherit; }

/* A button that reads as a link: the way into an option most people should not
   take, offered without a button's weight. */
.linkish { border: none; background: none; padding: 0; font: inherit; color: var(--accent); cursor: pointer; text-decoration: underline; text-underline-offset: 2px; }
.linkish:hover { color: var(--accent-hover); }
.linkish:focus-visible { outline: none; box-shadow: var(--ring); border-radius: 3px; }

/* The address preview: the exact promise of this screen, so it gets the
   weight of a result rather than of a hint. */
.addr { margin-top: 14px; border: 1px solid var(--border); background: var(--bg-sunken); border-radius: var(--radius); padding: 12px 14px; }
.addr .eyebrow { display: block; margin-bottom: 6px; }
.addr code { font-family: var(--mono); font-size: 13.5px; color: var(--text); word-break: break-all; }
.addr code b { font-weight: 600; color: var(--accent-text); }

.fields { display: flex; flex-wrap: wrap; gap: 14px; }
.fields > label.field { flex: 1 1 220px; }
.fields.solo > label.field { flex: 1 1 100%; }

/* ---------- the deploy log ---------- */
.log { padding: 2px 18px; }
.log-line { display: grid; grid-template-columns: 18px minmax(0, 1fr); gap: 13px; align-items: start; padding: 12px 0; font-size: 13px; }
.log-line + .log-line { border-top: 1px solid var(--hairline); }
.log-line .spin, .log-line .ico { margin-top: 1px; }
.log-line .log-row { display: flex; align-items: baseline; gap: 12px; }
.log-msg { flex: 1 1 auto; min-width: 0; }
.log-pct { font-family: var(--mono); font-size: 11.5px; color: var(--text-muted); font-variant-numeric: tabular-nums; }

/* ---------- database sync ----------
   The same numbers the CLI prints, as a table: a row per changed table, with
   zeroes dimmed so the eye lands on what will actually be written. */
.dbrows { width: 100%; border-collapse: collapse; font-size: 12.5px; margin-top: 12px; }
.dbrows th, .dbrows td { padding: 7px 0; text-align: right; border-top: 1px solid var(--hairline); }
.dbrows th { border-top: none; font-family: var(--mono); font-size: 9.5px; letter-spacing: .12em; text-transform: uppercase; color: var(--text-faint); font-weight: 600; }
.dbrows th:first-child, .dbrows td:first-child { text-align: left; font-weight: 550; }
.dbrows td.n { font-family: var(--mono); font-variant-numeric: tabular-nums; }
.dbrows td.z { color: var(--text-faint); }
.dbactions { display: flex; flex-wrap: wrap; gap: 10px; padding: 0 18px 16px; }
/* Determinate, because it measures real bytes rather than guessing. The bar is
   a span: display:block is not cosmetic, an inline element ignores height and
   the whole bar renders invisible. */
.bar { display: block; height: 3px; border-radius: 2px; background: var(--track); overflow: hidden; margin-top: 9px; }
.bar-fill { display: block; height: 100%; background: var(--accent); border-radius: 2px; transition: width 120ms linear; }

/* ---------- the finish ---------- */
.finish { margin-top: 16px; border: 1px solid var(--accent-border); background: var(--surface); border-radius: var(--radius-lg); overflow: hidden; box-shadow: var(--shadow-sm); }
.finish-top { padding: 22px 20px 20px; display: grid; grid-template-columns: 38px minmax(0, 1fr); gap: 15px; align-items: start; }
.finish-check { width: 38px; height: 38px; border-radius: 50%; background: var(--ok-soft); color: var(--ok); display: flex; align-items: center; justify-content: center; font-size: 17px; font-weight: 700; }
.finish-title { display: block; font-size: 16px; font-weight: 650; letter-spacing: -.015em; }
.finish-sub { display: block; font-size: 12.5px; color: var(--text-muted); margin-top: 4px; line-height: 1.6; }
.url { display: flex; align-items: center; gap: 9px; margin-top: 14px; }
.url code { flex: 1 1 auto; min-width: 0; font-family: var(--mono); font-size: 12.5px; color: var(--text); background: var(--bg-sunken); border: 1px solid var(--border); border-radius: var(--radius-sm); padding: 9px 11px; word-break: break-all; }
.finish-foot { padding: 14px 20px; border-top: 1px solid var(--hairline); background: var(--surface-2); font-size: 12.5px; line-height: 1.65; color: var(--text-muted); }
.finish-foot strong { color: var(--text); font-weight: 600; }
.cd { font-family: var(--mono); font-variant-numeric: tabular-nums; }

/* ---------- the action bar ----------
   Same place on every screen: back on the left, the one thing to do next on
   the right, and the reason it is disabled between them. */
.actions { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; margin-top: 26px; padding-top: 20px; border-top: 1px solid var(--border); }
.actions .grow { flex: 1 1 auto; }
.actions .hint { font-size: 12.5px; }
.actions button.primary { padding: 10px 22px; font-size: 13.5px; }
.actions button.secondary { padding: 9px 16px; font-size: 13.5px; }

/* ---------- narrow ----------
   The rail turns into a header strip and the steps lie down: the progress is
   still the first thing on the page, it just runs across instead of down. */
@media (max-width: 940px) {
  .setup { display: block; }
  .aside { position: static; height: auto; padding: 20px 20px 18px; border-right: none; border-bottom: 1px solid rgba(255,255,255,.08); }
  .aside .brand { margin-bottom: 20px; }
  .steps { flex-direction: row; }
  .rstep { flex: 1 1 0; grid-template-columns: minmax(0, 1fr); justify-items: center; text-align: center; gap: 9px; padding: 0; }
  .rstep::before { left: calc(50% + 21px); right: calc(-50% + 21px); top: 13px; bottom: auto; width: auto; height: 1px; }
  .rtitle { line-height: 1.4; font-size: 12.5px; }
  .rsub, .aside-block, .aside-foot { display: none; }
  .main { padding: 32px 20px 56px; }
  .whead h1 { font-size: 22px; }
}
@media (max-width: 560px) {
  .check { grid-template-columns: 18px minmax(0, 1fr); }
  .check .check-value { grid-column: 2; justify-self: start; white-space: normal; overflow-wrap: anywhere; margin-top: 8px; }
  /* Three labels will not fit beside each other; the column header would wrap
     into two lines of shouting, so the rows carry their own meaning instead. */
  .perm.hd { display: none; }
  .perm { grid-template-columns: minmax(0, 1fr) auto; }
  .perm .scope { grid-column: 1 / -1; }
  .actions > button { flex: 1 1 100%; }
  .actions .grow { display: none; }
}
`;

export function setupPage() {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<script>
try {
  var t = localStorage.getItem('tmxg-theme');
  if (t === 'light' || t === 'dark') document.documentElement.setAttribute('data-theme', t);
} catch (e) {}
</script>
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="dark light">
<title>Set up TierMux Gateway</title>
<style>${STYLES}${EXTRA}</style>
</head>
<body>
<div class="setup">

  <aside class="aside">
    <div class="brand">
      <div class="brand-eyebrow">TIERMUX</div>
      <div class="brand-name">Gateway</div>
    </div>

    <nav class="steps" id="steps" aria-label="Setup progress">
      <div class="rstep active" id="rs1">
        <span class="rdot">1</span>
        <span><span class="rtitle">Check</span><span class="rsub">This computer</span></span>
      </div>
      <div class="rstep" id="rs2">
        <span class="rdot">2</span>
        <span><span class="rtitle">Choose</span><span class="rsub">Where it runs</span></span>
      </div>
      <div class="rstep" id="rs3">
        <span class="rdot">3</span>
        <span><span class="rtitle">Deploy</span><span class="rsub">Go live</span></span>
      </div>
    </nav>

    <div class="aside-block">
      <div class="aside-title">What you need</div>
      <ul class="needs">
        <li><strong>Node v22.5.0 or newer</strong> — already installed if this page opened</li>
        <li><strong>A Cloudflare account</strong> — free tier is enough, and only for the Cloudflare option</li>
        <li><strong>Nothing else.</strong> No credit card, no provider keys to start, no command line</li>
      </ul>
    </div>

    <div class="aside-foot">
      <span class="note">Runs on 127.0.0.1. Your token is held in memory for the deploy and never written to disk.</span>
      <button class="ghost icon-btn" id="themeBtn" type="button" title="Switch theme" aria-label="Switch theme">◐</button>
    </div>
  </aside>

  <main class="main">
    <div class="main-inner">
      <header class="whead">
        <div class="step-of" id="stepOf">Step 1 of 3</div>
        <h1 id="stepTitle">Check this computer</h1>
        <p id="stepLede">One endpoint for 336 models, running on your own infrastructure. Takes about two minutes.</p>
      </header>

      <!-- 1 ................................................................ -->
      <section class="pane on" id="pane1">
        <div class="block">
          <div class="block-head">
            <span class="eyebrow">Requirements</span>
            <span class="eyebrow" id="envNote">checking…</span>
          </div>
          <div class="block-body" id="envBody">
            <div class="check"><span class="spin"></span><span><span class="sk" style="width:38%"></span><span class="sk" style="width:66%;margin-top:9px"></span></span><span></span></div>
            <div class="check"><span class="spin"></span><span><span class="sk" style="width:46%"></span><span class="sk" style="width:54%;margin-top:9px"></span></span><span></span></div>
            <div class="check"><span class="spin"></span><span><span class="sk" style="width:30%"></span><span class="sk" style="width:60%;margin-top:9px"></span></span><span></span></div>
          </div>
          <div class="block-note">About 30 models answer with no provider key at all, so you can test the gateway before adding any.</div>
        </div>
        <div class="actions">
          <span class="hint grow" id="hint1">Checking this computer…</span>
          <button class="primary" id="btnNext1" disabled>Continue</button>
        </div>
      </section>

      <!-- 2 ................................................................ -->
      <section class="pane" id="pane2">
        <div class="opts">
          <button class="opt" id="optCloud" aria-pressed="false" type="button">
            <span class="opt-mark"></span>
            <span>
              <span class="opt-title">Cloudflare <span class="tag">Recommended</span></span>
              <span class="opt-sub">Deployed to your own Cloudflare account as a Worker with a D1 database. Reachable from anywhere, and it stays up when this computer does not.</span>
              <span class="opt-facts"><span>Free tier</span><span>Always on</span><span>Public HTTPS address</span></span>
            </span>
          </button>
          <button class="opt" id="optLocal" aria-pressed="false" type="button">
            <span class="opt-mark"></span>
            <span>
              <span class="opt-title">This computer</span>
              <span class="opt-sub">Runs here on SQLite for as long as this window stays open. The quickest way to try it; you can deploy to Cloudflare later without losing anything.</span>
              <span class="opt-facts"><span>No account needed</span><span>Local only</span><span>Stops with this window</span></span>
            </span>
          </button>
        </div>
        <div class="actions">
          <button class="secondary" id="btnBack2" type="button">Back</button>
          <span class="grow"></span>
          <button class="primary" id="btnNext2" disabled>Continue</button>
        </div>
      </section>

      <!-- 3 ................................................................ -->
      <section class="pane" id="pane3"></section>
    </div>
  </main>
</div>
<div id="toasts"></div>
<script>${CLIENT}</script>
</body>
</html>`;
}

const CLIENT = String.raw`
(function () {
  var env = null;
  var accounts = [];

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function el(id) { return document.getElementById(id); }
  function toast(text, bad) {
    var box = el('toasts');
    var d = document.createElement('div');
    d.className = 'toast ' + (bad ? 'error' : 'ok');
    d.textContent = text;
    box.appendChild(d);
    d.onclick = function () { d.remove(); };
    setTimeout(function () { d.remove(); }, bad ? 8000 : 4000);
  }
  function api(path, body) {
    return fetch(path, {
      method: body ? 'POST' : 'GET',
      headers: body ? { 'content-type': 'application/json' } : {},
      body: body ? JSON.stringify(body) : undefined
    }).then(function (r) {
      return r.json().then(function (j) {
        if (!r.ok) throw new Error(j.error || ('HTTP ' + r.status));
        return j;
      });
    });
  }

  /* ---------- theme ---------- */

  el('themeBtn').onclick = function () {
    var root = document.documentElement;
    var dark = root.getAttribute('data-theme') === 'dark' ||
      (!root.getAttribute('data-theme') && !window.matchMedia('(prefers-color-scheme: light)').matches);
    var next = dark ? 'light' : 'dark';
    root.setAttribute('data-theme', next);
    try { localStorage.setItem('tmxg-theme', next); } catch (e) {}
  };

  /* ---------- the screens and the rail ---------- */

  // The heading is written by the wizard rather than sitting static in three
  // panes: one screen at a time means one title at a time, and the third screen
  // has two of them depending on what was chosen.
  // install | update. Detected from the address, overridable by hand -- once
  // the installer has said which it is, nothing may quietly change it back.
  var mode = 'install';
  var userPickedMode = false;

  var HEADS = {
    1: ['Check this computer',
        'One endpoint for 336 models, running on your own infrastructure. Takes about two minutes.'],
    2: ['Choose where it runs',
        'Both options are free and both give you the same gateway. Nothing here is permanent — you can move it later.'],
    cloud: ['Connect Cloudflare',
        'Create a token scoped to the three permissions below. The wizard uses it once, from this machine, to deploy the Worker and its database.'],
    'cloud-update': ['Update your gateway',
        'Point this at the gateway you already run. Only the Worker code is replaced — its database, admin account and keys stay exactly as they are.'],
    local: ['Start the gateway',
        'It runs here on SQLite, for as long as the window this wizard opened from stays open.'],
    'local-update': ['Update the gateway here',
        'The database beside this folder is kept. Starting it again runs the new code against the data you already have.']
  };

  // One writer for the whole rail, so the nodes and the lines between them can
  // never disagree. current = the screen the user is on (0-2); finished lights
  // every node at once, after a deploy has gone through.
  function setSteps(current, finished) {
    [1, 2, 3].forEach(function (i) {
      var idx = i - 1;
      el('rs' + i).className = 'rstep ' +
        (finished || idx < current ? 'done' : (idx === current ? 'active' : ''));
    });
  }

  function showScreen(n, target) {
    [1, 2, 3].forEach(function (i) {
      el('pane' + i).className = 'pane' + (i === n ? ' on' : '');
    });
    var head = HEADS[n === 3 ? headKey(target || step3Target) : n];
    el('stepOf').textContent = 'Step ' + n + ' of 3';
    el('stepTitle').textContent = head[0];
    el('stepLede').textContent = head[1];
    setSteps(n - 1, false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  // The deploy is not done until an admin account exists on the panel, so the
  // wizard walks the installer there itself. The page it opens locks forever
  // once the first account exists — hence the hurry in the wording.
  function finish(heading, sub, url) {
    var target = url + '/panel';
    el('pane3').insertAdjacentHTML('beforeend',
      '<div class="finish">' +
      '<div class="finish-top"><span class="finish-check">✓</span>' +
      '<span><span class="finish-title">' + esc(heading) + '</span>' +
      '<span class="finish-sub">' + esc(sub) + '</span>' +
      '<span class="url"><code id="doneUrl">' + esc(url) + '</code>' +
      '<button class="secondary" id="btnCopy" type="button">Copy</button></span></span></div>' +
      '<div class="finish-foot" id="finishFoot">' +
      (mode === 'update'
        ? 'Opening the panel in <strong class="cd" id="cd">10</strong>s — or <a href="' + esc(target) + '">go now</a>. ' +
          'Sign in with the account you already use; nothing about it changed.'
        : 'Opening the admin setup in <strong class="cd" id="cd">10</strong>s — or <a href="' + esc(target) + '">go now</a>. ' +
          'Claim the username and password quickly: that page closes for good once an account exists, and until then ' +
          'anyone who reaches the URL can claim it.') +
      '</div></div>');

    el('btnCopy').onclick = function () {
      navigator.clipboard.writeText(url).then(function () { toast('Address copied'); },
        function () { toast('Could not copy — select the address instead', true); });
    };
    var left = 10;
    var timer = setInterval(function () {
      left--;
      var n = el('cd');
      if (!n) { clearInterval(timer); return; }
      n.textContent = left;
      if (left <= 0) { clearInterval(timer); window.location.href = target; }
    }, 1000);

    // A deploy often ends in "and now fix the data" -- so the countdown can be
    // stopped rather than opened in another tab and raced. Only on the
    // Cloudflare path, where there is a database to sync.
    if (step3Target === 'cloud') {
      el('finishFoot').insertAdjacentHTML('beforeend',
        '<div style="margin-top:8px"><button class="linkish" id="btnStay" type="button">Stay here to sync the database</button></div>');
      el('btnStay').onclick = function () {
        clearInterval(timer);
        el('finishFoot').innerHTML = 'Staying on this page. Sync the database above, then open ' +
          '<a href="' + esc(target) + '">the panel</a> when you are done.';
        bring(el('cfDb'));
      };
    }
  }

  /* ---------- step 1 ---------- */

  function check(ok, name, value, detail) {
    return '<div class="check"><span class="ico ' + (ok ? 'ok' : 'bad') + '"></span>' +
      '<span><span class="check-name">' + esc(name) + '</span>' +
      '<span class="check-detail">' + detail + '</span></span>' +
      '<span class="check-value">' + esc(value) + '</span></div>';
  }

  api('/api/env').then(function (e) {
    env = e;
    var html = check(e.nodeOk, 'Node runtime', 'v' + e.nodeVersion,
      'Needs v22.5.0 or newer — the gateway stores data through Node\'s built-in SQLite, added in v22.5.0.' +
      (e.nodeOk ? ' Yours is newer.'
        : ' <a href="https://nodejs.org/en/download" target="_blank" rel="noreferrer">Download Node</a>, then run this setup again.'));
    html += check(e.bundleOk, 'Gateway bundle', e.bundleOk ? e.bundleSize + ' KB' : 'missing',
      e.bundleOk ? 'Pre-built and ready to deploy — no build step, no wrangler.' : 'The download is incomplete. Get the zip again.');
    if (e.bundleOk && e.bundleStale) {
      html += check(false, 'Bundle is out of date', 'stale',
        'src/ has changed since this bundle was built. Run <code>npm run build</code>, then start the setup again — otherwise the deploy would ship the previous build.');
    }
    html += check(e.online, 'Network', e.online ? 'reachable' : 'offline',
      e.online ? 'The Cloudflare API answers from here.' : 'Cloudflare is unreachable. You can still run the gateway on this computer.');
    var ready = e.nodeOk && e.bundleOk && !e.bundleStale;
    el('envBody').innerHTML = html;
    el('envNote').textContent = ready ? 'ready' : 'needs attention';
    el('btnNext1').disabled = !ready;
    el('hint1').textContent = !ready
      ? (!e.nodeOk ? 'Update Node to v22.5.0 or newer, then run this setup again.'
        : e.bundleStale ? 'Run npm run build, then start the setup again.'
        : 'The download is incomplete — get the zip again.')
      : (!e.online ? 'No internet — only the Cloudflare option needs it.' : 'Everything checks out.');
  }).catch(function (err) {
    el('envBody').innerHTML = '<div class="check"><span class="ico bad"></span>' +
      '<span><span class="check-name">Could not run the checks</span>' +
      '<span class="check-detail">' + esc(err.message) + '</span></span><span></span></div>';
    el('hint1').textContent = 'Restart the setup and try again.';
  });

  el('btnNext1').onclick = function () { showScreen(2); };

  /* ---------- step 2 ---------- */

  var picked = null;
  var step3Target = null;

  // Which of the four headings applies: where it runs, crossed with whether
  // this is a first install or an update of something already there.
  function headKey(target) {
    return (target || 'cloud') + (mode === 'update' ? '-update' : '');
  }

  el('optCloud').onclick = function () { pick('cloud'); };
  el('optLocal').onclick = function () { pick('local'); };
  el('btnBack2').onclick = function () { showScreen(1); };
  el('btnNext2').onclick = function () { if (picked) showStep3(picked); };

  // Selecting only marks the card; Continue is what moves the wizard forward,
  // so the choice can be reconsidered before anything is asked for.
  function pick(which) {
    picked = which;
    el('optCloud').setAttribute('aria-pressed', which === 'cloud');
    el('optLocal').setAttribute('aria-pressed', which === 'local');
    el('btnNext2').disabled = false;
  }

  function showStep3(target) {
    // The local target knows the answer before anything is asked: a database
    // beside this folder means an update. Cloudflare has to go and look, which
    // it can only do once there is an address to look at.
    if (!userPickedMode) mode = (target === 'local' && env && env.dataExists) ? 'update' : 'install';
    var first = step3Target !== target;
    step3Target = target;
    showScreen(3, target);
    // Back-and-forth must not wipe a half-typed token or an account the
    // installer already verified, so the pane renders once per target.
    if (!first) return;
    if (target === 'cloud') showCloudflare(); else showLocal();
  }

  // One writer for everything the choice changes: the heading, the button, and
  // how much of the token walkthrough is worth showing to someone who has
  // already been through it once.
  function setMode(next, byUser) {
    if (byUser) userPickedMode = true;
    if (mode === next) { paintMode(); return; }
    mode = next;
    paintMode();
  }

  function paintMode() {
    var head = HEADS[headKey(step3Target)];
    if (head) {
      el('stepTitle').textContent = head[0];
      el('stepLede').textContent = head[1];
    }
    var strip = el('modeStrip');
    if (strip) {
      el('modeInstall').setAttribute('aria-pressed', mode === 'install');
      el('modeUpdate').setAttribute('aria-pressed', mode === 'update');
    }
    // An installer updating has made a token before; the three-step
    // walkthrough is noise to them, so it folds away with a way back.
    var howto = el('cfHowto');
    if (howto && howto.style.display !== 'none') {
      // Folded for an update, because that installer made a token last time.
      // Folded, not gone: the link in the header opens it, and once opened it
      // stays open -- a mode flip must not swallow what someone asked to see.
      if (!howtoOpened) howto.classList.toggle('folded', mode === 'update');
      var t = el('btnHowto');
      if (t) t.hidden = !howto.classList.contains('folded');
    }
    var b = el('btnVerify');
    if (b && (b.textContent === 'Deploy' || b.textContent === 'Update')) {
      b.textContent = mode === 'update' ? 'Update' : 'Deploy';
    }
    var nameEl = el('cfScriptName');
    if (nameEl && !nameTouched) {
      var want = defaultName();
      // A select can only hold what it lists: suggest the prefill when the
      // list has it, keep the current selection when it does not.
      if (nameEl.tagName !== 'SELECT' || Array.prototype.some.call(nameEl.options, function (o) { return o.value === want; })) {
        nameEl.value = want;
      }
    }
    var lb = el('btnLocal');
    if (lb && !lb.disabled) {
      lb.textContent = mode === 'update' ? 'Start the updated gateway' : 'Start the gateway';
    }
    if (el('addrPreview')) refresh();
  }

  // The strip that makes the choice explicit rather than merely detected.
  function modeStrip() {
    return '<div class="modes" id="modeStrip">' +
      '<button type="button" class="mode" id="modeInstall" aria-pressed="true">' +
      '<span class="opt-mark"></span><span><span class="mode-title">Fresh install</span>' +
      '<span class="mode-sub">Create a new gateway and its database.</span></span></button>' +
      '<button type="button" class="mode" id="modeUpdate" aria-pressed="false">' +
      '<span class="opt-mark"></span><span><span class="mode-title">Update existing</span>' +
      '<span class="mode-sub">New code, same database, admin account and keys.</span></span></button>' +
      '</div>';
  }

  function wireModeStrip() {
    el('modeInstall').onclick = function () { setMode('install', true); };
    el('modeUpdate').onclick = function () { setMode('update', true); };
    paintMode();
  }

  /* ---------- local ---------- */

  function showLocal() {
    // Both facts come from the server's own environment: the port and the data
    // directory are overridable, and a screen that states them has to state the
    // ones the gateway will actually use. Neutral marks, not ticks -- nothing
    // has happened yet.
    var localUrl = 'http://localhost:' + ((env && env.gatewayPort) || 8788);
    var dataFile = ((env && env.dataDir) || './data').replace(/^\.\//, '').replace(/\/$/, '') + '/gateway.db';
    el('pane3').innerHTML =
      modeStrip() +
      '<div class="block">' +
      '<div class="block-head"><span class="eyebrow">This computer</span></div>' +
      '<div class="block-body">' +
      '<div class="check"><span class="ico wait"></span><span><span class="check-name">Address</span>' +
      '<span class="check-detail">Reachable from this machine only.</span></span>' +
      '<span class="check-value">' + esc(localUrl) + '</span></div>' +
      '<div class="check"><span class="ico wait"></span><span><span class="check-name">Storage</span>' +
      '<span class="check-detail">A SQLite file beside the gateway. Nothing is sent anywhere.</span></span>' +
      '<span class="check-value">' + esc(dataFile) + '</span></div>' +
      '</div>' +
      '<div class="block-note">' +
      ((env && env.dataExists)
        ? 'An existing database was found, so this is an update: your admin account, API keys and provider keys are kept, and every change ships with the deploy — schema changes apply themselves on the first request, data updates (scripts/data) during the deploy itself.'
        : 'The gateway stops when the window this wizard opened from is closed.') +
      '</div>' +
      '</div>' +
      '<div class="actions"><button class="secondary" id="btnBack3" type="button">Back</button>' +
      '<span class="grow"></span>' +
      '<button class="primary" id="btnLocal" type="button">' +
      ((env && env.dataExists) ? 'Start the updated gateway' : 'Start the gateway') + '</button></div>';

    wireModeStrip();
    el('btnBack3').onclick = function () { showScreen(2); };
    el('btnLocal').onclick = function () {
      var b = el('btnLocal');
      b.disabled = true;
      b.textContent = 'Starting…';
      api('/api/run-local', {}).then(function (r) {
        setSteps(3, true);
        b.style.display = 'none';
        finish(
          mode === 'update' ? 'The updated gateway is running' : 'The gateway is running',
          mode === 'update'
            ? 'New code, and the database that was already here.'
            : 'Serving from this computer for as long as this window stays open.',
          r.url);
        bring(el('pane3').lastElementChild);
      }).catch(function (e) {
        toast(e.message, true);
        b.disabled = false;
        b.textContent = 'Start the gateway';
      });
    };
  }

  /* ---------- cloudflare ---------- */

  var TOKEN_URL = 'https://dash.cloudflare.com/profile/api-tokens';

  function showCloudflare() {
    el('pane3').innerHTML =
      modeStrip() +
      '<div class="block" id="cfHowto">' +
      '<div class="block-head"><span class="eyebrow">Create an API token</span>' +
      '<button type="button" class="linkish" id="btnHowto" hidden>show the steps</button></div>' +
      '<div class="block-body"><ol class="howto">' +
      '<li><span class="hn">1</span><span>Open <a href="' + TOKEN_URL + '" target="_blank" rel="noreferrer">Cloudflare API tokens</a>, then <strong>Create Token</strong> &rarr; <strong>Create Custom Token</strong>.</span></li>' +
      '<li><span class="hn">2</span><span>Add exactly these three permissions:' +
      '<span class="perms">' +
      '<span class="perm hd"><span>Scope</span><span>Resource</span><span>Level</span></span>' +
      '<span class="perm"><span class="scope">Account</span><span>Workers Scripts</span><span class="lvl">Edit</span></span>' +
      '<span class="perm"><span class="scope">Account</span><span>D1</span><span class="lvl">Edit</span></span>' +
      '<span class="perm"><span class="scope">Account</span><span>Account Settings</span><span class="lvl">Read</span></span>' +
      '</span></span></li>' +
      '<li><span class="hn">3</span><span>Create the token and copy it. Cloudflare shows it once.</span></li>' +
      '</ol></div>' +
      '<div class="block-note">The token stays on this computer, is held in memory for the length of the deploy, and is never written to disk.</div>' +
      '</div>' +

      '<div class="block">' +
      '<div class="block-head"><span class="eyebrow">Your account</span></div>' +
      '<div class="block-body" style="padding-top:16px;padding-bottom:18px">' +
      '<div class="fields solo"><label class="field">API token' +
      '<input id="cfToken" type="password" placeholder="Paste the token you just created" autocomplete="off" spellcheck="false"></label></div>' +
      '<div id="cfAccountRow"></div>' +
      '</div></div>' +

      '<div class="block" id="cfDb" hidden>' +
      '<div class="block-head"><span class="eyebrow">Database sync</span>' +
      '<span class="eyebrow" id="dbNote">optional</span></div>' +
      '<div class="block-body" style="padding-top:16px;padding-bottom:16px">' +
      '<div class="fields solo"><label class="field">Worker' +
      '<select id="dbScript"></select></label></div>' +
      '<div id="dbOut"></div>' +
      '</div>' +
      '<div class="dbactions">' +
      '<button class="secondary" id="btnDbPull" type="button">Pull to this computer</button>' +
      '<button class="secondary" id="btnDbDiff" type="button">Show changes</button>' +
      '<button class="primary" id="btnDbPush" type="button" disabled>Push to Cloudflare</button>' +
      '</div>' +
      '<div class="block-note">Copies the deployment\'s data tables into <b>data/gateway.db</b> on this computer so you can edit them, then sends only the changed rows back. Logs and routing state are left out.</div>' +
      '</div>' +

      '<div class="actions"><button class="secondary" id="btnBack3" type="button">Back</button>' +
      '<span class="grow"></span>' +
      '<button class="primary" id="btnVerify" type="button">Verify token</button></div>' +
      '<div id="cfOut"></div>';

    wireModeStrip();
    el('btnHowto').onclick = function () {
      howtoOpened = true;
      el('cfHowto').classList.remove('folded');
      el('btnHowto').hidden = true;
    };
    el('btnVerify').onclick = verify;
    el('btnBack3').onclick = function () { showScreen(2); };
    el('cfToken').onkeydown = function (e) { if (e.key === 'Enter') verify(); };

    // Pull / diff / push, each against the Worker selected above. The buttons
    // are, in order: bring the remote data down, see exactly what changed, then
    // write it back -- so nothing reaches D1 without a diff in between.
    el('dbScript').onchange = function () { el('dbOut').innerHTML = ''; dbPushReset(); };

    el('btnDbPull').onclick = function () {
      var b = el('btnDbPull');
      b.disabled = true;
      b.textContent = 'Pulling…';
      api('/api/db/pull', dbBody()).then(function (r) {
        var names = Object.keys(r.counts || {});
        var rows = names.reduce(function (n, k) { return n + r.counts[k]; }, 0);
        el('dbOut').innerHTML = note('ok', 'Pulled <b>' + rows + '</b> row' + (rows === 1 ? '' : 's') +
          ' from <b>' + names.length + '</b> table' + (names.length === 1 ? '' : 's') +
          ' into <b>' + esc(r.file) + '</b>. Edit them, then Show changes.');
        dbPushReset();
        toast('Database pulled');
      }).catch(function (e) { toast(e.message, true); })
        .then(function () { b.disabled = false; b.textContent = 'Pull again'; });
    };

    el('btnDbDiff').onclick = function () {
      var b = el('btnDbDiff');
      b.disabled = true;
      b.textContent = 'Comparing…';
      api('/api/db/diff', dbBody()).then(function (r) {
        var push = el('btnDbPush');
        if (!r.changes) {
          el('dbOut').innerHTML = note('ok', 'Local and remote already match — nothing to push.');
          push.disabled = true;
          push.textContent = 'Push to Cloudflare';
        } else {
          el('dbOut').innerHTML = dbTable(r.rows);
          push.disabled = false;
          push.textContent = 'Push ' + r.changes + ' change' + (r.changes === 1 ? '' : 's');
        }
      }).catch(function (e) { toast(e.message, true); })
        .then(function () { b.disabled = false; b.textContent = 'Show changes'; });
    };

    el('btnDbPush').onclick = function () {
      var b = el('btnDbPush');
      b.disabled = true;
      b.textContent = 'Pushing…';
      api('/api/db/push', dbBody()).then(function (r) {
        el('dbOut').innerHTML = note('ok', 'Applied <b>' + r.applied + '</b> statement' +
          (r.applied === 1 ? '' : 's') + ' to <b>' + esc(r.url) + '</b>.');
        b.textContent = 'Push to Cloudflare';
        toast('Changes applied');
      }).catch(function (e) {
        toast(e.message, true);
        b.disabled = false;
        b.textContent = 'Try push again';
      });
    };
  }

  // Everything the deploy needs to know about the CHOSEN account: its
  // workers.dev address (fixed once Cloudflare has one) and the Worker names it
  // already holds. Re-read on every account change -- the dropdown's second
  // entry has its own address and its own workers, and showing the first
  // account's was how a deploy could land somewhere nobody expected.
  // renaming = the installer has asked to change an address the account already
  // has. Kept in state so a redraw does not drop them back to the read-only
  // line with what they typed thrown away.
  var cfState = { subdomain: '', scripts: [], accountId: '', renaming: false };
  // What each candidate address currently answers with, so typing back and
  // forth does not re-ask the same question.
  var probed = {};
  var probeTimer = null;
  // Set the moment the installer types a worker name: after that the prefill
  // has no business rewriting it, whatever the mode does.
  var nameTouched = false;
  var howtoOpened = false;

  // The server's rule for a legal name, mirrored so the preview shows exactly
  // what will be registered.
  function slug(s) {
    return String(s || '').trim().toLowerCase()
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/-{2,}/g, '-')
      .replace(/^-+|-+$/g, '');
  }

  function verify() {
    var token = el('cfToken').value.trim();
    if (!token) { toast('Paste your API token first', true); return; }
    var b = el('btnVerify');
    b.disabled = true;
    b.textContent = 'Checking…';
    api('/api/verify', { token: token }).then(function (r) {
      accounts = r.accounts || [];
      if (!accounts.length) throw new Error('That token has no account attached to it.');
      cfState = { subdomain: r.subdomain || '', scripts: r.scripts || [], accountId: accounts[0].id, renaming: false };
      renderAccount();
      dbWorkers(token);
      b.textContent = 'Deploy';
      b.disabled = false;
      b.onclick = deploy;
      toast('Token accepted');
    }).catch(function (e) {
      toast(e.message, true);
      b.disabled = false;
      b.textContent = 'Verify token';
    });
  }

  // Redrawn whenever the account changes, so anything already typed is carried
  // across rather than silently reset.
  function renderAccount() {
    var keepName = el('cfScriptName') ? el('cfScriptName').value : '';
    var keepSub = el('cfSubdomain') ? el('cfSubdomain').value : '';
    var defName = defaultName();
    var options = accounts.map(function (a) {
      return '<option value="' + esc(a.id) + '"' + (a.id === cfState.accountId ? ' selected' : '') + '>' +
        esc(a.name) + '</option>';
    }).join('');

    var nameField = (mode === 'update' && cfState.scripts.length)
      // An update can only land on a Worker this account already has, so a free
      // text field invites a typo that creates a brand-new gateway instead of
      // updating the old one. Offer exactly what exists -- nothing else.
      ? '<label class="field">Worker to update<select id="cfScriptName">' +
        cfState.scripts.map(function (s) {
          return '<option value="' + esc(s) + '"' + (s === (keepName || defName) ? ' selected' : '') + '>' + esc(s) + '</option>';
        }).join('') + '</select></label>'
      : '<label class="field">Worker name<input id="cfScriptName" value="' + esc(keepName || defName) + '" autocomplete="off" spellcheck="false"></label>';

    el('cfAccountRow').innerHTML =
      '<div class="fields" style="margin-top:14px">' +
      '<label class="field">Account<select id="cfAccount">' + options + '</select></label>' +
      nameField +
      '</div>' +
      '<div id="nameNote"></div>' +
      // Three situations: an account with an address (stated, with a way in), an
      // account claiming its first one, and an installer who asked to change
      // one that exists — which Cloudflare will probably refuse, so the field
      // says so before the deploy does.
      (cfState.subdomain && !cfState.renaming
        ? '<div class="fnote" id="subNote"><span class="ico wait"></span><span>This account\'s workers.dev name is ' +
          '<b>' + esc(cfState.subdomain) + '</b> — the second label of every address in it. ' +
          '<button type="button" class="linkish" id="btnRename">Change it</button></span></div>'
        : '<div class="fields solo" style="margin-top:14px"><label class="field">' +
          (cfState.renaming ? 'New workers.dev name for this account' : 'Your workers.dev name') +
          '<input id="cfSubdomain" value="' + esc(keepSub || (cfState.renaming ? cfState.subdomain : '')) + '" placeholder="e.g. tiermux-gateway — becomes tiermux-gateway.workers.dev" autocomplete="off" spellcheck="false"></label></div>' +
          '<div id="subNote"></div>') +
      '<div class="addr"><span class="eyebrow">Your endpoint will be</span>' +
      '<code>https://<b id="addrPreview"></b></code></div>' +
      '<div id="liveNote"></div>';

    el('cfAccount').onchange = switchAccount;
    // The name control is an input on a fresh install and a select of existing
    // Workers on an update; both signal an explicit choice the same way.
    var nameControl = el('cfScriptName');
    var picked = function () { nameTouched = true; refresh(); };
    if (nameControl.tagName === 'SELECT') nameControl.onchange = picked;
    else nameControl.oninput = picked;
    if (el('cfSubdomain')) el('cfSubdomain').oninput = refresh;
    if (el('btnRename')) el('btnRename').onclick = function () { cfState.renaming = true; renderAccount(); };
    refresh();
  }

  // The account label is the SECOND half of the address, so a worker with the
  // same name reads "tiermux-gateway.tiermux-gateway.workers.dev". The first
  // candidate that avoids that -- and that no Worker in the account already
  // holds -- wins; a package deployed several times per account (free,
  // open-router, ...) is the normal case, not the exception.
  function defaultName() {
    var base = slug((env && env.scriptName) || 'tiermux-gateway');
    // An update wants the name that EXISTS; an install wants one that does
    // not. Same field, opposite rule, so the prefill has to follow the mode --
    // otherwise update mode opens by suggesting a worker nobody has.
    if (mode === 'update') {
      if (cfState.scripts.indexOf(base) !== -1) return base;
      if (cfState.scripts.length === 1) return cfState.scripts[0];
      return base;
    }
    var tried = [base, 'free', 'gateway', 'api'];
    for (var i = 0; i < tried.length; i++) {
      var c = tried[i];
      if (c && c !== cfState.subdomain && cfState.scripts.indexOf(c) === -1) return c;
    }
    return base;
  }

  // "Is one of mine already there?" -- asked of the address itself, because
  // that is the only thing that can answer it. A Worker with the right name
  // might be anybody's; one that answers /api/hello as tiermux-gateway is this
  // product, and deploying over it is an UPDATE that keeps its database, admin
  // account and keys.
  function liveNote(url) {
    var box = el('liveNote');
    if (!box) return;
    if (!url) { box.innerHTML = ''; return; }
    if (probed[url] !== undefined) { paintLive(url); return; }

    box.innerHTML = note('wait', 'Checking whether a gateway already answers there…');
    clearTimeout(probeTimer);
    probeTimer = setTimeout(function () {
      api('/api/probe', { url: url }).then(function (r) {
        probed[url] = r.found ? (r.version || 'unknown') : null;
        // The address may have moved on while the probe was in flight.
        if (currentAddress() !== url) return;
        if (!userPickedMode) setMode(probed[url] ? 'update' : 'install');
        paintLive(url);
        refresh();
      }).catch(function () { box.innerHTML = ''; });
    }, 450);
  }

  function currentAddress() {
    var n = el('addrPreview');
    return n ? 'https://' + n.textContent : '';
  }

  function paintLive(url) {
    var box = el('liveNote');
    var b = el('btnVerify');
    var version = probed[url];
    if (version) {
      box.innerHTML = note('ok', 'A TierMux gateway (version <b>' + esc(version) + '</b>) answers at this address. ' +
        'Only its code is replaced — the database, your admin account, your API keys and your provider keys are kept, ' +
        'and schema changes apply themselves on the first request.');
    } else if (mode === 'update') {
      // The installer says update, the address says otherwise. Their answer
      // stands -- it may simply not be deployed yet -- but the disagreement is
      // worth one line, because "update" here would create rather than replace.
      box.innerHTML = note('warn', 'Nothing answers at this address yet, so this would create a new gateway rather than ' +
        'update one. Check the worker name if you meant an existing one.');
    } else {
      box.innerHTML = '';
    }
    if (b && (b.textContent === 'Deploy' || b.textContent === 'Update')) {
      b.textContent = mode === 'update' ? 'Update' : 'Deploy';
    }
  }

  function switchAccount() {
    var id = el('cfAccount').value;
    if (id === cfState.accountId) return;
    cfState.accountId = id;
    cfState.subdomain = '';
    cfState.scripts = [];
    cfState.renaming = false;
    renderAccount();
    api('/api/account', { token: el('cfToken').value.trim(), accountId: id }).then(function (r) {
      // Ignore an answer for an account the user has already moved on from.
      if (el('cfAccount').value !== id) return;
      cfState.subdomain = r.subdomain || '';
      cfState.scripts = r.scripts || [];
      renderAccount();
      dbWorkers(el('cfToken').value.trim());
    }).catch(function (e) { toast(e.message, true); });
  }

  function note(kind, text) {
    return '<div class="fnote' + (kind === 'warn' ? ' is-warn' : '') + '">' +
      '<span class="ico ' + (kind === 'warn' ? 'warn' : kind === 'ok' ? 'ok' : 'wait') + '"></span><span>' + text + '</span></div>';
  }

  // The preview is the whole promise of this screen -- the exact address the
  // deploy will produce -- so both halves rewrite it, and both say whether the
  // name is actually free. Uploading to a name that already exists is an
  // UPDATE as far as Cloudflare is concerned, not an error, so the only place
  // it can be caught is here, before the button is pressed.
  function refresh() {
    var name = slug(el('cfScriptName').value);
    var subEl = el('cfSubdomain');
    var sub = (subEl ? slug(subEl.value) : '') || (cfState.renaming ? '' : cfState.subdomain);
    el('addrPreview').textContent = (name || 'name') + '.' + (sub || 'yourname') + '.workers.dev';

    var taken = name && cfState.scripts.indexOf(name) !== -1;
    el('nameNote').innerHTML = !name
      ? note('warn', 'Give the worker a name — letters, numbers and dashes.')
      : name && name === sub
        ? note('warn', 'That repeats the account label: <b>' + esc(name) + '.' + esc(sub) +
            '.workers.dev</b>. The worker name is what separates one deploy in this account from the next — ' +
            'free, open-router, and so on.')
        : taken
        ? (mode === 'update'
            ? note('ok', '<b>' + esc(name) + '</b> exists in this account — that is what will be updated.')
            : note('warn', 'This account already has a Worker called <b>' + esc(name) +
                '</b>. Deploying will replace it — pick another name to keep both.'))
        : (mode === 'update'
            ? note('warn', 'No Worker called <b>' + esc(name) + '</b> in this account. An update needs the name of the ' +
                'one you already have — or switch to Fresh install.')
            : note('ok', '<b>' + esc(name) + '</b> is free in this account.'));

    liveNote(name && sub ? 'https://' + name + '.' + sub + '.workers.dev' : '');

    if (subEl) {
      var typed = subEl.value.trim();
      el('subNote').innerHTML = !typed
        ? note('warn', 'Pick any name you like. It is free, claimed once for the whole account, and shared by every Worker in it.')
        : !sub
          ? note('warn', 'That name has no usable letters or digits in it.')
          : cfState.renaming
            ? (sub === cfState.subdomain
                ? note('wait', 'This is the name the account already has. Change it, or go back to deploying as it stands.')
                : note('warn', 'Cloudflare sets an account\'s workers.dev name once. The wizard will try to change <b>' +
                    esc(cfState.subdomain) + '</b> to <b>' + esc(sub) + '</b>, and if Cloudflare refuses the deploy stops there — ' +
                    'before anything is created. A new Cloudflare account is the reliable way to get a specific name.'))
            : note('wait', 'The wizard claims <b>' + esc(sub) + '.workers.dev</b> during the deploy. Names are global, so if someone else holds it you will be asked for another.');
    }
  }

  /* ---------- database sync ---------- */

  // Every Worker in the verified account, with the D1 database behind it.
  // Reloaded whenever the account changes, because the list belongs to the
  // account, not to the page. The token is read from the field per request and
  // never kept in a variable of its own.
  function dbWorkers(token) {
    var box = el('cfDb');
    if (!box) return;
    api('/api/db/list', { token: token, accountId: cfState.accountId }).then(function (r) {
      var usable = (r.workers || []).filter(function (w) { return w.databaseId && w.url; });
      el('dbScript').innerHTML = usable.length
        ? usable.map(function (w) {
            return '<option value="' + esc(w.url) + '">' + esc(w.name) +
              (w.databaseName ? '  —  ' + esc(w.databaseName) : '') + '</option>';
          }).join('')
        : '<option value="">No Worker with a database yet</option>';
      el('dbNote').textContent = usable.length + ' worker' + (usable.length === 1 ? '' : 's');
      box.hidden = false;
      // Start on the Worker this screen is already pointed at.
      var want = slug(el('cfScriptName') ? el('cfScriptName').value : '');
      var match = usable.filter(function (w) { return w.name === want; })[0];
      if (match) el('dbScript').value = match.url;
    }).catch(function (e) { toast(e.message, true); });
  }

  function dbBody() {
    return {
      token: el('cfToken').value.trim(),
      accountId: cfState.accountId,
      url: el('dbScript').value
    };
  }

  function dbCell(n) {
    return '<td class="n' + (n ? '' : ' z') + '">' + (n || '·') + '</td>';
  }

  function dbTable(rows) {
    var shown = rows.filter(function (r) { return r.inserts || r.updates || r.deletes; });
    if (!shown.length) return '';
    return '<table class="dbrows"><thead><tr><th>Table</th><th>Inserts</th><th>Updates</th><th>Deletes</th></tr></thead><tbody>' +
      shown.map(function (r) {
        return '<tr><td>' + esc(r.table) + '</td>' + dbCell(r.inserts) + dbCell(r.updates) + dbCell(r.deletes) + '</tr>';
      }).join('') + '</tbody></table>';
  }

  function dbPushReset() {
    el('btnDbPush').disabled = true;
    el('btnDbPush').textContent = 'Push to Cloudflare';
  }

  function bring(node) {
    if (node && node.scrollIntoView) node.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  function deploy() {
    // The field only exists when verify found no address on the account.
    var subEl = el('cfSubdomain');
    var subdomain = subEl ? subEl.value.trim() : '';
    if (subEl && !subdomain) {
      toast('Pick a name for your workers.dev address first', true);
      subEl.focus();
      return;
    }
    var b = el('btnVerify');
    b.disabled = true;
    b.textContent = 'Deploying…';
    // The instructions have done their job; folding them away keeps the log
    // and the address on one screen. An error puts them back, because a
    // rejected token is usually a permission that was missed.
    el('cfHowto').style.display = 'none';
    el('cfOut').innerHTML =
      '<div class="block" style="margin-top:16px"><div class="block-head"><span class="eyebrow">Deploying</span></div>' +
      '<div class="log" id="log"></div></div>';
    bring(el('cfOut'));

    var body = {
      token: el('cfToken').value.trim(),
      accountId: el('cfAccount').value,
      subdomain: subdomain,
      scriptName: el('cfScriptName') ? el('cfScriptName').value.trim() : ''
    };
    // Streamed rather than a spinner: three network round trips against
    // someone else's account can take a while, and silence looks like a hang.
    fetch('/api/deploy', {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body)
    }).then(function (res) {
      var reader = res.body.getReader();
      var dec = new TextDecoder();
      var buf = '';
      (function pump() {
        reader.read().then(function (r) {
          if (r.done) return;
          buf += dec.decode(r.value, { stream: true });
          var lines = buf.split('\n');
          buf = lines.pop();
          // One bad line must cost one line, not the stream: a throwing handler
          // here silently stopped every later update, done box included.
          lines.filter(Boolean).forEach(function (l) {
            try { handle(l); } catch (_) {}
          });
          pump();
        });
      })();
    }).catch(function (e) { toast(e.message, true); b.disabled = false; b.textContent = 'Deploy'; });
  }

  // The one number an installer can sanity-check against the zip: how much is
  // actually being sent.
  function label(msg) {
    return (msg.step === 'upload' && env && env.bundleSize) ? msg.message + ' (' + env.bundleSize + ' KB)' : msg.message;
  }
  // One renderer for a step line, shared by the create and update paths: the
  // gauge is rendered from scratch each time, so a line first announced without
  // a percent simply gains one. The update path used to reach for a span the
  // first line never had — a null dereference that killed the reader loop and
  // froze the log mid-deploy, looking exactly like a hang.
  function lineHTML(text, percent) {
    return '<span><span class="log-row"><span class="log-msg">' + esc(text) + '</span>' +
      (percent != null ? '<span class="log-pct">' + percent + '%</span>' : '') + '</span>' +
      (percent != null ? '<span class="bar"><span class="bar-fill" style="width:' + percent + '%"></span></span>' : '') +
      '</span>';
  }

  function handle(line) {
    var msg;
    try { msg = JSON.parse(line); } catch (_) { return; }
    var log = el('log');

    if (msg.type === 'step') {
      // A step that reports percent updates its own line rather than adding a
      // new one every 32 KB.
      var current = log.lastElementChild;
      if (msg.percent != null && current && current.dataset.step === msg.step) {
        current.innerHTML = '<span class="spin"></span>' + lineHTML(label(msg), msg.percent);
        // Bytes hitting 100 is not Cloudflare being done: the server still
        // builds the Worker version, which can outlast the send many times
        // over. Saying so is the difference between "working" and "hung".
        if (msg.percent >= 100) {
          current.querySelector('.log-msg').textContent = 'Sent — Cloudflare is still processing the upload…';
        }
        return;
      }
      var prev = log.querySelector('.spin');
      if (prev) prev.className = 'ico ok';
      log.insertAdjacentHTML('beforeend',
        '<div class="log-line" data-step="' + esc(msg.step) + '"><span class="spin"></span>' +
        lineHTML(label(msg), msg.percent) + '</div>');
    } else if (msg.type === 'done') {
      var s = log.querySelector('.spin');
      if (s) s.className = 'ico ok';
      setSteps(3, true);
      el('btnVerify').style.display = 'none';
      // The deploy may have created the Worker (and its database), so the
      // sync list is stale the moment the log says done.
      dbWorkers(el('cfToken').value.trim());
      finish(
        mode === 'update' ? 'Your gateway is updated' : 'Your gateway is live',
        mode === 'update'
          ? 'New code is running' +
            (msg.seedsApplied ? ', and ' + msg.seedsApplied + ' data update' + (msg.seedsApplied === 1 ? ' is' : 's are') + ' applied' : '') +
            '. The database, your admin account and every key are untouched.'
          : 'Deployed to Cloudflare with its own D1 database.',
        msg.url);
      bring(el('pane3').lastElementChild);
    } else if (msg.type === 'error') {
      var sp = log.querySelector('.spin');
      if (sp) sp.className = 'ico bad';
      log.insertAdjacentHTML('beforeend',
        '<div class="log-line"><span class="ico bad"></span><span>' + esc(msg.message) + '</span></div>');
      el('cfHowto').style.display = '';
      el('btnVerify').disabled = false;
      el('btnVerify').textContent = 'Try again';
      bring(log);
    }
  }
})();
`;
