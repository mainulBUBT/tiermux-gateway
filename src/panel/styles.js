// Panel stylesheet.
//
// The accent is the TierMux admin's indigo, so the two products read as one
// family. The neutrals deliberately do not match: the admin is a light
// blue-slate CRUD surface, this is a dark monitoring surface that sits open on
// a second monitor. Data is set in mono, status is carried by a single mark
// rather than a badge on every row, and the accent is reserved for state --
// never decoration.
//
// No webfont. A gateway whose whole pitch is "the only outbound request is the
// catalog fetch" has no business fetching a typeface from a third party, so the
// type system rides the system stacks: tight tracking on display numerals,
// mono for every identifier, wide-tracked uppercase for micro-labels.
//
// Shipped as a JS string rather than a .css file because Workers has no
// filesystem and Node has no text-import loader -- a module is the one shape
// that bundles identically on both targets with no build step.
export const STYLES = `
*, *::before, *::after { box-sizing: border-box; }

:root {
  /* Dark-first, on a warm near-black neutral ramp rather than the admin's
     blue-slate: this is a monitoring surface that sits open on a second
     monitor, and a near-black ground lets the accent carry state without
     competing with a tinted background. Light is the opt-in, not the default.
     The ACCENT is the admin's indigo, so the two products still read as one
     family -- the neutrals differ, the brand colour does not. */
  color-scheme: dark;

  --bg: #0c0c0d;
  --bg-sunken: #09090a;
  --surface: #131315;
  --surface-2: #17171a;
  --surface-hover: #1a1a1e;
  --text: #ededf0;
  --text-muted: #8a8a94;
  --text-faint: #5c5c66;
  --border: #1e1e22;
  --border-strong: #2e2e34;
  --hairline: #191a1d;
  --track: #1a1a1e;

  --accent: #818cf8;
  --on-accent: #0c0c0d;
  --accent-hover: #a5b4fc;
  --accent-soft: #1b1a33;
  --accent-border: #3b3866;
  --accent-text: #c7d2fe;

  --ok: #7ae0a8;
  --ok-soft: #0f2418;
  --warn: #f0c46a;
  --warn-soft: #2a2109;
  --danger: #f2786a;
  --danger-soft: #2a1513;
  --danger-text: #f4a29a;
  --danger-surface: #1c100f;

  --rail: #0a0a0b;
  --rail-text: #ededf0;
  --rail-muted: #8a8a94;
  --rail-faint: #5c5c66;
  --rail-hover: #17171a;
  --rail-accent: #a5b4fc;

  --shadow-sm: 0 1px 2px rgba(0,0,0,.5);
  --shadow: 0 1px 3px rgba(0,0,0,.55);
  --shadow-lg: 0 14px 36px rgba(0,0,0,.62);
  --ring: 0 0 0 3px rgba(129,140,248,.35);

  --radius-sm: 6px;
  --radius: 10px;
  --radius-lg: 12px;
  --radius-pill: 999px;
  --font: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
  --mono: ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, "Liberation Mono", monospace;
  --speed: 120ms;
  --rail-width: 224px;
}

/* Light applies when the OS asks for it and the toggle has not forced dark,
   and whenever the toggle has forced light regardless of the OS. */
@media (prefers-color-scheme: light) {
  :root:not([data-theme="dark"]) { color-scheme: light; --bg:#f6f7f9; --bg-sunken:#eef0f4; --surface:#ffffff; --surface-2:#f8fafc; --surface-hover:#f1f5f9; --text:#0f172a; --text-muted:#64748b; --text-faint:#8a93a3; --border:#e2e8f0; --border-strong:#cbd5e1; --hairline:#edf0f4; --accent:#4f46e5; --on-accent:#ffffff; --accent-hover:#4338ca; --accent-soft:#eef2ff; --accent-border:#c7d2fe; --accent-text:#3730a3; --ok:#15803d; --ok-soft:#dcfce7; --warn:#b45309; --warn-soft:#fef3c7; --danger:#dc2626; --danger-soft:#fee2e2; --danger-text:#b91c1c; --danger-surface:#fef2f2; --rail:#111318; --rail-text:#f4f4f6; --rail-muted:#9a9aa4; --rail-faint:#6c6c78; --rail-hover:#1e1f26; --rail-accent:#a5b4fc; --track:#e7eaf0; --shadow-sm:0 1px 2px rgba(15,23,42,.06); --shadow:0 1px 3px rgba(15,23,42,.08); --shadow-lg:0 12px 32px rgba(15,23,42,.14); --ring:0 0 0 3px rgba(79,70,229,.28); }
}
:root[data-theme="light"] { color-scheme: light; --bg:#f6f7f9; --bg-sunken:#eef0f4; --surface:#ffffff; --surface-2:#f8fafc; --surface-hover:#f1f5f9; --text:#0f172a; --text-muted:#64748b; --text-faint:#8a93a3; --border:#e2e8f0; --border-strong:#cbd5e1; --hairline:#edf0f4; --accent:#4f46e5; --on-accent:#ffffff; --accent-hover:#4338ca; --accent-soft:#eef2ff; --accent-border:#c7d2fe; --accent-text:#3730a3; --ok:#15803d; --ok-soft:#dcfce7; --warn:#b45309; --warn-soft:#fef3c7; --danger:#dc2626; --danger-soft:#fee2e2; --danger-text:#b91c1c; --danger-surface:#fef2f2; --rail:#111318; --rail-text:#f4f4f6; --rail-muted:#9a9aa4; --rail-faint:#6c6c78; --rail-hover:#1e1f26; --rail-accent:#a5b4fc; --track:#e7eaf0; --shadow-sm:0 1px 2px rgba(15,23,42,.06); --shadow:0 1px 3px rgba(15,23,42,.08); --shadow-lg:0 12px 32px rgba(15,23,42,.14); --ring:0 0 0 3px rgba(79,70,229,.28); }

body { margin:0; background:var(--bg); color:var(--text); font-family:var(--font); font-size:14px; line-height:1.55; -webkit-font-smoothing:antialiased; }
a { color:var(--accent); text-decoration:none; }
a:hover { color:var(--accent-hover); text-decoration:underline; }

/* Micro-label: the wide-tracked uppercase that names a column or a figure. */
.eyebrow { font-family:var(--mono); font-size:10px; font-weight:500; letter-spacing:.14em; color:var(--text-faint); text-transform:uppercase; }
.mono { font-family:var(--mono); font-size:12.5px; }
.num { font-family:var(--mono); font-variant-numeric:tabular-nums; }
.muted { color:var(--text-muted); }
.faint { color:var(--text-faint); }

/* ---------- shell ---------- */
.shell { display:flex; min-height:100vh; }
.rail { width:236px; flex:0 0 auto; background:var(--rail); color:var(--rail-text); display:flex; flex-direction:column; position:sticky; top:0; height:100vh; overflow-y:auto; border-right:1px solid var(--border); }
.brand { padding:20px 16px 16px; display:flex; align-items:center; gap:11px; border-bottom:1px solid rgba(255,255,255,.05); margin-bottom:8px; }
.brand-mark { width:32px; height:32px; flex:0 0 auto; border-radius:9px; background:linear-gradient(135deg, #6366f1 0%, #818cf8 100%); color:#ffffff; display:flex; align-items:center; justify-content:center; font-weight:800; font-size:15px; letter-spacing:-.03em; box-shadow:0 4px 12px rgba(99,102,241,.35); }
.brand-copy { display:flex; flex-direction:column; gap:1px; min-width:0; }
.brand-eyebrow { font-family:var(--mono); font-size:9.5px; letter-spacing:.16em; color:var(--rail-accent); font-weight:600; }
.brand-name { font-size:16px; font-weight:700; letter-spacing:-.02em; line-height:1.15; }
.nav { padding:6px 10px 12px; display:flex; flex-direction:column; gap:10px; }
.nav-section { display:flex; flex-direction:column; gap:2px; }
.nav-group { padding:6px 10px 4px; font-family:var(--mono); font-size:9.5px; font-weight:600; letter-spacing:.15em; text-transform:uppercase; color:var(--rail-faint); }
.nav button { position:relative; display:flex; align-items:center; gap:10px; width:100%; padding:8.5px 11px; border:none; background:transparent; cursor:pointer; font:inherit; font-size:13.5px; text-align:left; color:var(--rail-muted); border-radius:8px; transition:color var(--speed), background var(--speed); }
.nav button:hover { color:var(--rail-text); background:var(--rail-hover); }
.nav button.active { color:var(--rail-text); background:rgba(129,140,248,.13); font-weight:600; }
.nav button.active::before { content:""; position:absolute; left:0; top:7px; bottom:7px; width:3px; border-radius:0 3px 3px 0; background:var(--rail-accent); }
.nav button.active svg { color:var(--rail-accent); }
.nav button:focus-visible { outline:none; box-shadow:var(--ring); }
.nav svg { width:16px; height:16px; flex:0 0 auto; color:currentColor; opacity:.9; }
.nav .tally { margin-left:auto; font-family:var(--mono); font-size:10.5px; color:var(--rail-faint); font-variant-numeric:tabular-nums; padding:1px 6px; border-radius:999px; background:rgba(255,255,255,.04); }
.nav .tally:empty { display:none; }
.nav button.active .tally { color:var(--rail-accent); background:rgba(129,140,248,.16); }
.rail-foot { margin-top:auto; padding:14px 16px 18px; border-top:1px solid rgba(255,255,255,.06); display:flex; flex-direction:column; gap:10px; }
.rail-user { display:flex; align-items:center; gap:9px; min-width:0; }
.rail-avatar { width:26px; height:26px; flex:0 0 auto; border-radius:7px; background:var(--rail-accent); color:var(--rail); display:flex; align-items:center; justify-content:center; font-weight:700; font-size:12px; text-transform:uppercase; }
.rail-name { font-size:13px; font-weight:500; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.rail-actions { display:flex; gap:6px; }
.ghost { background:transparent; color:var(--rail-muted); border:1px solid var(--rail-hover); padding:6px 12px; border-radius:var(--radius-sm); cursor:pointer; font:inherit; font-size:12.5px; white-space:nowrap; transition:color var(--speed), background var(--speed), border-color var(--speed); }
.ghost:hover { background:var(--rail-hover); color:var(--rail-text); }
.icon-btn { width:29px; height:29px; padding:0; display:inline-flex; align-items:center; justify-content:center; font-size:14px; line-height:1; }
.conn { display:inline-flex; align-items:center; gap:7px; font-family:var(--mono); font-size:10px; letter-spacing:.1em; color:var(--rail-faint); }
.conn .dot { width:6px; height:6px; border-radius:50%; background:var(--rail-faint); }
.conn.live .dot { background:#4ade80; }
.conn.poll .dot { background:#fbbf24; }

.content { flex:1 1 auto; min-width:0; display:flex; flex-direction:column; }

/* ---------- page header: full-bleed strip, not a card ---------- */
.phead { padding:24px 32px 20px; border-bottom:1px solid var(--border); display:flex; align-items:flex-end; gap:28px; flex-wrap:wrap; }
.phead-main { flex:1 1 320px; min-width:0; }
.phead h1 { margin:0; font-size:21px; font-weight:700; letter-spacing:-.02em; }
.phead p { margin:6px 0 0; font-size:13px; color:var(--text-muted); max-width:72ch; }
.phead-side { flex:0 0 auto; display:flex; gap:30px; align-items:flex-end; }

/* Endpoint line: the one question worth answering first. */
.endpoint { display:flex; align-items:center; gap:11px; flex-wrap:wrap; }
.endpoint code { font-family:var(--mono); font-size:19px; font-weight:500; letter-spacing:-.01em; word-break:break-all; }

.state-pill { display:inline-flex; align-items:center; gap:7px; padding:3px 11px; border-radius:var(--radius-pill); font-family:var(--mono); font-size:10.5px; letter-spacing:.1em; background:var(--ok-soft); color:var(--ok); }
.state-pill.down { background:var(--danger-soft); color:var(--danger-text); }
.state-pill .dot { width:6px; height:6px; border-radius:50%; background:currentColor; }

.body { flex:1 1 auto; min-width:0; padding:22px 32px 40px; display:flex; flex-direction:column; gap:20px; }

/* ---------- panels ---------- */
.panel { background:var(--surface); border:1px solid var(--border); border-radius:var(--radius-lg); box-shadow:var(--shadow-sm); }
.panel-pad { padding:18px 20px; }
.panel-head { display:flex; align-items:baseline; justify-content:space-between; flex-wrap:wrap; gap:14px; padding:16px 20px 13px; }
.panel-head h3 { margin:0; font-size:14px; font-weight:600; letter-spacing:-.01em; }
.map-editor-heading { flex:1 1 280px; min-width:0; }
.map-editor-mode { display:inline-flex; align-items:center; border:1px solid var(--border); border-radius:999px;
  padding:3px 8px; font-size:9.5px; font-weight:700; letter-spacing:.07em; text-transform:uppercase; }
.map-editor-mode.edit { color:var(--accent-text); background:var(--accent-soft); border-color:color-mix(in srgb, var(--accent) 45%, transparent); }
.map-editor-mode.new { color:var(--ok); background:color-mix(in srgb, var(--ok) 10%, transparent); border-color:color-mix(in srgb, var(--ok) 40%, transparent); }
.map-editor-heading h3 { margin:5px 0 0; }
.map-editor-heading p { margin:4px 0 0; color:var(--text-muted); font-size:12px; line-height:1.45; }
.map-editor-close { flex:0 0 auto; align-self:flex-start; margin-left:auto; }
.map-editor-actions { display:flex; justify-content:flex-end; align-items:center; gap:8px;
  margin-top:18px; padding-top:14px; border-top:1px solid var(--hairline); }
.split { display:grid; grid-template-columns:2fr 1fr; gap:18px; }
/* Grid items also refuse to shrink below content unless told: without this a
   wide code block inside a panel widens the whole grid instead of scrolling. */
.split > * { min-width:0; }
@media (max-width: 1040px) { .split { grid-template-columns:1fr; } }

/* ---------- charts ---------- */
.chart { width:100%; height:118px; display:block; }
.chart .track { fill:var(--track); }
.chart .bar { fill:var(--accent); }
.chart .bar.fail { fill:var(--danger); }
.chart-axis { display:flex; justify-content:space-between; margin-top:9px; }
.chart-empty { height:118px; display:flex; align-items:center; justify-content:center; color:var(--text-faint); font-size:13px; background:var(--bg-sunken); border-radius:var(--radius-sm); }
.pctl { display:grid; grid-template-columns:34px 1fr 62px; gap:11px; align-items:center; margin-bottom:14px; }
.pctl:last-child { margin-bottom:0; }
.pctl-label { font-family:var(--mono); font-size:11.5px; color:var(--text-muted); }
.pctl-track { height:6px; border-radius:3px; background:var(--track); overflow:hidden; }
.pctl-fill { display:block; height:100%; border-radius:3px; background:var(--accent); }
.pctl-fill.warn { background:var(--warn); }
.pctl-fill.bad { background:var(--danger); }
.pctl-value { font-family:var(--mono); font-size:13px; text-align:right; font-variant-numeric:tabular-nums; }

/* ---------- dense rows (the house table) ----------
   A grid, not a <table>: the columns have to collapse to a stacked card on a
   phone, and grid does that without duplicating the markup. */
.rows { display:flex; flex-direction:column; }
.row-head, .row { display:grid; align-items:center; gap:0; padding:11px 20px; }
.row-head { border-top:1px solid var(--border); border-bottom:1px solid var(--border); background:var(--surface-2); }
.row { border-bottom:1px solid var(--hairline); }
/* Grid items refuse to shrink below their min-content by default, so one
   unbreakable model id or a fixed column beside a narrow panel pushes the
   whole row past the panel edge. Let every cell shrink and wrap instead. */
.row > *, .row-head > * { min-width:0; overflow-wrap:anywhere; }
.rows .row:last-child { border-bottom:none; }
.row:hover { background:var(--surface-hover); }
.row.dim { opacity:.55; }
.row.dim:hover { background:transparent; }
.mark { width:7px; height:7px; border-radius:50%; background:var(--text-faint); }
.mark.ok { background:var(--ok); }
.mark.warn { background:var(--warn); }
.mark.bad { background:var(--danger); }
.cell-name { font-weight:500; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.cell-sub { font-family:var(--mono); font-size:11.5px; color:var(--text-faint); overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }

/* ---------- activity ----------
   A request is a card, not a table row. The two facts an operator opens this
   page for -- which name the client asked for, and which model actually
   answered -- have to read as one sentence; nine columns of 11px type cannot
   say that on any screen narrower than a desk. The card puts them on one line,
   the measurements underneath, and the whole record opens on click. */
.act-stats { display:grid; grid-template-columns:repeat(4,minmax(0,1fr)); gap:11px; }
.act-stat { display:flex; flex-direction:column; gap:2px; padding:12px 15px; background:var(--surface); border:1px solid var(--border); border-radius:var(--radius-lg); box-shadow:var(--shadow-sm); }
.act-stat b { font-family:var(--mono); font-size:20px; font-weight:600; letter-spacing:-.02em; font-variant-numeric:tabular-nums; }
.act-stat b.ok { color:var(--ok); }
.act-stat b.bad { color:var(--danger-text); }
.act-stat em { font-style:normal; font-family:var(--mono); font-size:10.5px; color:var(--text-faint); white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
@media (max-width:820px) { .act-stats { grid-template-columns:repeat(2,minmax(0,1fr)); } }

.act-list { display:flex; flex-direction:column; }
.act { display:grid; grid-template-columns:9px minmax(0,1fr) auto; gap:12px; align-items:start; padding:12px 18px; border-top:1px solid var(--hairline); cursor:pointer; }
.act:first-child { border-top:none; }
.act:hover { background:var(--surface-hover); }
.act:focus-visible { outline:none; box-shadow:inset 0 0 0 2px var(--accent); }
.act.open { background:var(--surface-2); }
.act-mark { width:8px; height:8px; border-radius:50%; margin-top:6px; background:var(--text-faint); }
.act-mark.ok { background:var(--ok); }
.act-mark.bad { background:var(--danger); }
.act-main { min-width:0; display:flex; flex-direction:column; gap:5px; }
.act-flow { display:flex; align-items:center; flex-wrap:wrap; gap:7px; min-width:0; }
.act-req { font-family:var(--mono); font-size:13px; font-weight:600; color:var(--text); overflow-wrap:anywhere; }
.act-req.dim { color:var(--text-muted); font-weight:500; }
.act-arrow { color:var(--text-faint); font-size:12px; flex:0 0 auto; }
.act-served { font-family:var(--mono); font-size:12.5px; color:var(--text-muted); overflow-wrap:anywhere; }
.act-chip { display:inline-flex; align-items:center; padding:2px 7px; border-radius:var(--radius-pill); border:1px solid var(--border); background:var(--surface-2); color:var(--text-faint); font-family:var(--mono); font-size:10px; letter-spacing:.03em; white-space:nowrap; }
.act-chip.via { border-color:var(--accent-border); background:var(--accent-soft); color:var(--accent-text); }
.act-meta { display:flex; flex-wrap:wrap; gap:3px 13px; font-family:var(--mono); font-size:11px; color:var(--text-faint); }
.act-meta span { white-space:nowrap; }
.act-meta b { font-weight:500; color:var(--text-muted); }
.act-reason { font-size:11.5px; color:var(--danger-text); overflow-wrap:anywhere; }
.act-client { font-family:var(--mono); font-size:10.5px; color:var(--text-faint); overflow-wrap:anywhere; }
.act-side { display:flex; flex-direction:column; align-items:flex-end; gap:3px; text-align:right; }
.act-status { font-family:var(--mono); font-size:13px; font-weight:600; font-variant-numeric:tabular-nums; }
.act-status.ok { color:var(--ok); }
.act-status.bad { color:var(--danger-text); }
.act-side .eyebrow { font-size:9px; letter-spacing:.1em; }
.act-detail { grid-column:1 / -1; display:grid; grid-template-columns:repeat(auto-fit,minmax(180px,1fr)); gap:11px 20px;
  margin:9px 0 2px 21px; padding:12px 14px; background:var(--bg-sunken); border:1px solid var(--border); border-radius:var(--radius); cursor:default; }
.act-detail div { min-width:0; display:flex; flex-direction:column; gap:1px; }
.act-detail .eyebrow { font-size:9px; }
.act-detail .v { font-family:var(--mono); font-size:11.5px; color:var(--text); overflow-wrap:anywhere; }
.act-detail .v.bad { color:var(--danger-text); }
@media (max-width:560px) {
  .act { grid-template-columns:8px minmax(0,1fr); padding:12px 14px; }
  .act-side { grid-column:2; flex-direction:row; align-items:center; justify-content:flex-start; gap:10px; text-align:left; }
  .act-detail { margin-left:0; }
}

/* ---------- service cards ----------
   The header is a plain row, NOT a button: the caret and the switch are each
   their own control. An interactive element nested inside another is invalid
   HTML and browsers reflow it unpredictably -- which is exactly what made the
   previous version of this page render wrong. */
.svc-group { display:flex; align-items:center; gap:8px; margin:18px 2px 9px; }
.svc-group:first-child { margin-top:0; }
.svc-group .eyebrow { color:var(--text-faint); }
.svc-group .tally { margin-left:auto; font-family:var(--mono); font-size:11px; color:var(--text-faint); }
.svc { background:var(--surface); border:1px solid var(--border); border-radius:var(--radius-lg); box-shadow:var(--shadow-sm); margin-bottom:8px; overflow:hidden; transition:border-color var(--speed); }
.svc:hover { border-color:var(--border-strong); }
.svc.open { border-color:var(--accent-border); }
.svc.off { opacity:.6; }
.svc-head { display:flex; align-items:center; gap:12px; padding:12px 16px 10px 12px; }
.svc-caret { width:26px; height:26px; flex:0 0 auto; display:flex; align-items:center; justify-content:center; border:none; background:transparent; border-radius:var(--radius-sm); cursor:pointer; color:var(--text-faint); padding:0; }
.svc-caret:hover { background:var(--surface-hover); color:var(--text); }
.svc-caret:focus-visible { outline:none; box-shadow:var(--ring); }
.svc-caret svg { width:12px; height:12px; transition:transform var(--speed); }
.svc.open .svc-caret svg { transform:rotate(90deg); }
.avatar { width:36px; height:36px; flex:0 0 auto; border-radius:10px; background:var(--accent-soft); color:var(--accent-text); display:flex; align-items:center; justify-content:center; font-size:12.5px; font-weight:700; letter-spacing:.02em; text-transform:uppercase; }
.avatar.ok { background:var(--ok-soft); color:var(--ok); }
.avatar.warn { background:var(--warn-soft); color:var(--warn); }
.avatar.bad { background:var(--danger-soft); color:var(--danger-text); }
.svc-id { flex:1 1 auto; min-width:0; cursor:pointer; }
.svc-name { font-size:14.5px; font-weight:600; letter-spacing:-.01em; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.svc-tag { display:inline-block; margin-left:6px; padding:1px 6px; border:1px solid var(--hairline); border-radius:999px; font-size:9.5px; font-weight:600; letter-spacing:.06em; text-transform:uppercase; color:var(--text-muted); vertical-align:middle; }
/* Provider names outside the Services tab open that service's key pool — styled
   to read as plain text (they sit inside table rows) but behave as buttons. */
.svc-link { border:none; background:transparent; padding:0; font:inherit; font-size:inherit; letter-spacing:inherit; color:inherit; cursor:pointer; text-align:left; }
.svc-link:hover { text-decoration:underline; text-underline-offset:3px; }
.svc-link:focus-visible { outline:none; box-shadow:var(--ring); border-radius:4px; }
.svc-url { margin-top:1px; font-family:var(--mono); font-size:11.5px; color:var(--text-faint); overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
/* Right cluster of the header: state and the switch, nothing else. Actions
   moved to the strip so a long name or a long error never squeezes them. */
.svc-right { display:flex; align-items:center; gap:13px; flex:0 0 auto; }
.quota-badge { display:inline-flex; align-items:center; padding:2px 8px; border:1px solid var(--border); border-radius:999px;
  background:var(--surface); color:var(--text-muted); font:10.5px var(--mono); white-space:nowrap; }
.quota-badge.warn { color:var(--warn); border-color:color-mix(in srgb, var(--warn) 35%, transparent); background:var(--warn-soft); }
.quota-badge.bad { color:var(--danger-text); border-color:color-mix(in srgb, var(--danger) 35%, transparent); background:var(--danger-soft); }
.svc-state { display:flex; align-items:center; gap:6px; font-size:12.5px; color:var(--text-muted); white-space:nowrap; }
.svc-state.ok { color:var(--text-muted); }
.svc-state.warn { color:var(--warn); }
.svc-state.bad { color:var(--danger-text); }
/* Facts strip: one quiet line under the header, aligned with the service
   name. Carries the counts, quota badge, last error and the row's actions. */
.svc-strip { display:flex; align-items:center; justify-content:space-between; gap:6px 14px; flex-wrap:wrap;
  padding:7px 14px 7px 86px; border-top:1px solid var(--hairline); background:var(--surface-2); }
.svc-facts { display:flex; align-items:center; flex-wrap:wrap; gap:4px 0; min-width:0; font-size:12px; color:var(--text-muted); }
.svc-fact { display:inline-flex; align-items:baseline; gap:4px; white-space:nowrap; }
.svc-fact + .svc-fact::before { content:"·"; margin:0 8px; color:var(--text-faint); }
.svc-fact b { font-family:var(--mono); font-size:11.5px; font-weight:600; color:var(--text); }
.svc-fact.warn { color:var(--warn); }
.svc-fact.bad { color:var(--danger-text); }
.svc-fact.bad b { color:var(--danger-text); }
.svc-err { margin-left:10px; max-width:38ch; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;
  font-family:var(--mono); font-size:11px; color:var(--warn); }
.svc-actions { display:flex; align-items:center; gap:2px; margin-left:auto; flex:0 0 auto; }
.svc-act { display:inline-flex; align-items:center; gap:5px; height:26px; padding:0 8px; border:1px solid transparent; border-radius:var(--radius-sm);
  background:transparent; color:var(--text-muted); font:inherit; font-size:12px; font-weight:500; cursor:pointer; white-space:nowrap;
  transition:background var(--speed), color var(--speed), border-color var(--speed); }
.svc-act svg { width:13px; height:13px; flex:0 0 auto; }
.svc-act:hover { background:var(--surface-hover); color:var(--text); border-color:var(--border); }
.svc-act.del:hover { color:var(--danger-text); background:var(--danger-soft); border-color:transparent; }
.svc-body { border-top:1px solid var(--hairline); padding:16px; display:flex; flex-direction:column; gap:18px; }
.divider { width:1px; height:16px; background:var(--border); flex:0 0 auto; }

/* Switch: a real control with its own focus ring, never inside a button. */
.switch { width:38px; height:21px; flex:0 0 auto; position:relative; border:none; border-radius:var(--radius-pill); background:var(--border-strong); cursor:pointer; padding:0; transition:background var(--speed); }
.switch::after { content:""; position:absolute; top:2.5px; left:2.5px; width:16px; height:16px; border-radius:50%; background:var(--surface); box-shadow:var(--shadow-sm); transition:transform var(--speed); }
.switch[aria-checked="true"] { background:var(--accent); }
.switch[aria-checked="true"]::after { transform:translateX(17px); }
.switch:focus-visible { outline:none; box-shadow:var(--ring); }

/* ---------- chips ---------- */
.chips { display:flex; flex-wrap:wrap; gap:7px; align-items:center; }
.chip { display:inline-flex; align-items:center; gap:7px; padding:5px 10px; border-radius:7px; border:1px solid var(--border); background:var(--surface-2); font-family:var(--mono); font-size:12px; max-width:100%; }
.chip.off { opacity:.55; }
.chip .flag { font-family:var(--font); font-size:9.5px; font-weight:700; letter-spacing:.06em; color:var(--accent-text); }
.chip .flag.free { color:var(--ok); }
/* The five catalog bands. Colour carries the ladder -- frontier reads as the
   strongest claim, small as the quietest -- so a long model list can be skimmed
   for quality without reading a single name. */
.chip .flag.tier.frontier { color:var(--ok); }
.chip .flag.tier.strong { color:var(--accent-text); }
.chip .flag.tier.mid { color:var(--text-muted); }
.chip .flag.tier.small { color:var(--text-faint); }
.keychip { display:inline-flex; align-items:center; gap:8px; padding:5px 7px 5px 12px; border-radius:var(--radius-pill); border:1px solid var(--border); background:var(--surface-2); font-family:var(--mono); font-size:12px; }
.keychip.parked { border-color:var(--warn); background:var(--warn-soft); color:var(--warn); }
/* Off is not "waiting its turn" — it is out of rotation until the installer
   says otherwise, and the chip has to read that way from across the room. */
.keychip.off { border-color:var(--danger); background:var(--danger-soft); color:var(--danger-text); }
.keychip .keylabel { width:9ch; min-width:4ch; border:1px solid transparent; background:transparent; color:inherit; font:inherit; font-family:var(--font); font-size:11.5px; font-weight:600; padding:1px 4px; border-radius:5px; }
.keychip .keylabel::placeholder { color:var(--text-faint); font-weight:400; }
.keychip .keylabel:hover, .keychip .keylabel:focus { border-color:var(--border-strong); background:var(--surface-hover); outline:none; }
.keychip .keystate { font-family:var(--font); font-size:10.5px; font-weight:700; letter-spacing:.04em; text-transform:uppercase; }
.keychip button { border:none; background:transparent; color:var(--text-faint); cursor:pointer; font-size:14px; line-height:1; padding:1px 4px; border-radius:4px; }
.keychip button:hover { color:var(--danger-text); background:var(--danger-soft); }
.keychip button.keytoggle { font-family:var(--font); font-size:10px; font-weight:700; letter-spacing:.06em; text-transform:uppercase; border:1px solid var(--border); color:var(--text-muted); }
.keychip button.keytoggle:hover { border-color:var(--danger); color:var(--danger-text); background:var(--danger-soft); }
.keychip.off button.keytoggle:hover { border-color:var(--ok); color:var(--ok); background:var(--ok-soft); }
.keyoff { color:var(--danger-text); }
.chip-add { display:inline-flex; align-items:center; gap:7px; padding:5px 12px; border-radius:var(--radius-pill); border:1px dashed var(--border-strong); background:transparent; color:var(--text-muted); font:inherit; font-size:12.5px; cursor:pointer; }
.chip-add:hover { border-color:var(--accent); color:var(--accent); }

/* ---------- buttons & fields ---------- */
/* .button: a link or label that must look like a button (the Export link,
   the Import file picker). Same rules as the real thing. */
a.button, label.button { display:inline-flex; align-items:center; text-decoration:none; line-height:normal; }
button.primary, button.secondary, button.danger, .button.secondary { font:inherit; font-size:13px; font-weight:500; border-radius:var(--radius-sm); cursor:pointer; white-space:nowrap; transition:background var(--speed), border-color var(--speed), color var(--speed), box-shadow var(--speed); }
button:focus-visible { outline:none; box-shadow:var(--ring); }
button:disabled { opacity:.55; cursor:not-allowed; }
button.primary { background:var(--accent); color:var(--on-accent); border:1px solid transparent; padding:8px 14px; }
button.primary:hover:not(:disabled) { background:var(--accent-hover); }
button.secondary, .button.secondary { background:var(--surface); color:var(--text); border:1px solid var(--border-strong); padding:7px 12px; }
button.secondary:hover:not(:disabled), .button.secondary:hover { background:var(--surface-hover); }
button.danger { background:transparent; color:var(--danger-text); border:1px solid var(--border-strong); padding:7px 12px; }
button.danger:hover:not(:disabled) { background:var(--danger); border-color:var(--danger); color:#fff; }
input, select, textarea { padding:8px 11px; border:1px solid var(--border-strong); border-radius:var(--radius-sm); font:inherit; font-size:13.5px; background:var(--surface); color:var(--text); width:100%; transition:border-color var(--speed), box-shadow var(--speed); }
input::placeholder { color:var(--text-faint); }
input:focus, select:focus, textarea:focus { outline:none; border-color:var(--accent); box-shadow:var(--ring); }
label.field { display:flex; flex-direction:column; gap:5px; font-size:12.5px; font-weight:500; color:var(--text-muted); flex:1 1 200px; min-width:0; }
.row-form { display:flex; gap:11px; align-items:flex-end; flex-wrap:wrap; }
.hint { margin:0; font-size:12.5px; color:var(--text-muted); line-height:1.6; }
.hint.tight { margin-top:9px; }

/* ---------- account token caps (Settings -> Access) ----------
   Four windows side by side, each a switch and a ceiling. A window that is
   lifted keeps its card and its number but reads as inactive: it is off, not
   deleted, so the operator can put it back without retyping the figure. */
.capgrid { display:grid; grid-template-columns:repeat(4, minmax(0, 1fr)); gap:11px; }
@media (max-width:1100px){ .capgrid { grid-template-columns:repeat(2, minmax(0, 1fr)); } }
@media (max-width:560px){ .capgrid { grid-template-columns:1fr; } }
.capcell { border:1px solid var(--border-strong); border-radius:var(--radius-lg); padding:12px 13px; background:var(--surface); transition:opacity var(--speed), border-color var(--speed), background var(--speed); }
.capcell.off { background:var(--surface-sunken, transparent); border-style:dashed; opacity:.72; }
.capcell.off:focus-within { opacity:1; }
.caprow { display:flex; align-items:center; gap:8px; cursor:pointer; font-size:12.5px; font-weight:600; color:var(--text); }
.caprow input { width:auto; flex:0 0 auto; }
.capname { letter-spacing:-.01em; }
.capcell label.field { margin-top:10px; }
.capcell label.field input { font-family:var(--mono); font-size:13px; }
.capnow { font-size:11.5px; color:var(--text-faint); font-family:var(--mono); letter-spacing:.01em; }

/* ---------- toolbar (search + filters) ---------- */
.toolbar { display:flex; align-items:center; gap:8px; flex-wrap:wrap; }
.search { display:flex; align-items:center; gap:9px; padding:0 12px; border:1px solid var(--border-strong); border-radius:8px; background:var(--surface); flex:1 1 260px; max-width:380px; }
.search:focus-within { border-color:var(--accent); box-shadow:var(--ring); }
.search svg { width:14px; height:14px; flex:0 0 auto; color:var(--text-faint); }
.search input { border:none; background:transparent; padding:9px 0; font-family:var(--mono); font-size:13px; }
.search input:focus { outline:none; box-shadow:none; }
.filter { padding:8px 13px; border-radius:8px; border:1px solid var(--border-strong); background:var(--surface); color:var(--text-muted); font:inherit; font-size:12.5px; cursor:pointer; white-space:nowrap; }
select.filter { padding:7px 10px; font-family:inherit; }
.filter:hover { background:var(--surface-hover); }
.filter[aria-pressed="true"] { background:var(--accent-soft); border-color:var(--accent-border); color:var(--accent-text); font-weight:500; }
.toolbar .tally { margin-left:auto; }
/* The Models filters' selects sit beside chips, not in a form: sized to their
   content so one toolbar stays one row. Scoped to the Models toolbars
   (.mmt-*) on purpose -- a global .toolbar select rule shrank the form selects
   in Services, the provider sheet and the tab bar too. */
.mmt-primary select, .mmt-secondary select { width:auto; flex:0 1 200px; padding:8px 11px; font-size:12.5px; color:var(--text-muted); }
.mmt-primary select:focus, .mmt-secondary select:focus { color:var(--text); }

/* ---------- notices ---------- */
.notice { display:flex; gap:12px; padding:14px 16px; border-radius:var(--radius-lg); border:1px solid var(--warn); background:var(--warn-soft); color:var(--warn); font-size:13px; line-height:1.6; }
.notice svg { width:17px; height:17px; flex:0 0 auto; margin-top:1px; }
.notice.bad { border-color:var(--danger); background:var(--danger-surface); color:var(--danger-text); }
.notice.info { border-color:var(--border-strong); background:var(--surface); color:var(--text); }
.notice.info a { color:var(--accent-text); }
.notice strong { font-weight:600; }
code.inline { font-family:var(--mono); font-size:12px; background:var(--bg-sunken); padding:1px 5px; border-radius:4px; color:var(--text); }

/* ---------- code blocks ---------- */
.snip { margin-bottom:16px; }
.snip:last-child { margin-bottom:0; }
.snip-head { display:flex; align-items:center; justify-content:space-between; gap:10px; margin-bottom:9px; }
.snip-title { font-size:13.5px; font-weight:600; }
.snip-title span { font-weight:400; color:var(--text-muted); }
pre.code { margin:0; background:var(--bg-sunken); border:1px solid var(--border); border-radius:var(--radius); padding:14px 16px; font-family:var(--mono); font-size:12.5px; line-height:1.8; overflow-x:auto; white-space:pre; color:var(--text); }
.reveal { border:1px solid var(--accent-border); background:var(--accent-soft); border-radius:var(--radius); padding:13px 15px; margin-bottom:14px; }
.reveal-title { font-size:12.5px; font-weight:600; color:var(--accent-text); margin-bottom:9px; }
.reveal-row { display:flex; align-items:center; gap:9px; }
.reveal-row code { flex:1 1 auto; font-family:var(--mono); font-size:11.5px; word-break:break-all; background:var(--surface); border:1px solid var(--border); border-radius:var(--radius-sm); padding:8px 10px; }

/* ---------- connect ----------
   Three numbered steps, each named by an icon: endpoint, key, client. A
   summary strip repeats the same three facts, so the page answers "am I
   connected?" before anyone scrolls. */
.cx-summary { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:12px; }
.cx-sum-item { display:flex; align-items:center; gap:12px; min-width:0; padding:13px 16px; background:var(--surface); border:1px solid var(--border); border-radius:var(--radius-lg); box-shadow:var(--shadow-sm); }
.cx-sum-ico { width:34px; height:34px; flex:0 0 auto; border-radius:9px; display:flex; align-items:center; justify-content:center; background:var(--accent-soft); color:var(--accent-text); }
.cx-sum-ico.ok { background:var(--ok-soft); color:var(--ok); }
.cx-sum-ico.warn { background:var(--warn-soft); color:var(--warn); }
.cx-sum-body { min-width:0; display:flex; flex-direction:column; gap:2px; }
.cx-sum-body b { font-size:13px; font-weight:600; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.cx-sum-body b.mono { font-size:12.5px; }
@media (max-width:820px) { .cx-summary { grid-template-columns:1fr; } }

.cx-head { display:flex; align-items:flex-start; gap:13px; padding:17px 20px 14px; border-bottom:1px solid var(--hairline); }
.cx-badge { width:34px; height:34px; flex:0 0 auto; border-radius:9px; display:flex; align-items:center; justify-content:center; background:var(--accent-soft); color:var(--accent-text); }
.cx-headtext { flex:1 1 auto; min-width:0; }
.cx-headtext h3 { margin:3px 0 0; font-size:14.5px; font-weight:600; letter-spacing:-.01em; }
.cx-headtext p { margin:3px 0 0; max-width:74ch; color:var(--text-muted); font-size:12.5px; line-height:1.5; }
.cx-side { flex:0 0 auto; align-self:center; }
.cx-pill { display:inline-flex; align-items:center; padding:4px 11px; border-radius:var(--radius-pill); border:1px solid var(--border); background:var(--surface-2); color:var(--text-muted); font-family:var(--mono); font-size:11px; white-space:nowrap; }
.cx-pill.ok { border-color:color-mix(in srgb, var(--ok) 40%, transparent); background:var(--ok-soft); color:var(--ok); }
.cx-pill.warn { border-color:color-mix(in srgb, var(--warn) 42%, transparent); background:var(--warn-soft); color:var(--warn); }
@media (max-width:560px) { .cx-head { flex-wrap:wrap; } .cx-side { width:100%; display:flex; justify-content:flex-end; } }

.cx-ep-grid { display:grid; grid-template-columns:repeat(auto-fit,minmax(220px,1fr)); gap:11px; }
.cx-ep { display:flex; flex-direction:column; gap:7px; min-width:0; padding:13px 14px; border:1px solid var(--border); border-radius:var(--radius); background:var(--bg-sunken); }
.cx-ep.primary { border-color:var(--accent-border); background:var(--accent-soft); }
.cx-ep-top { display:flex; align-items:center; gap:9px; }
.cx-ep-ico { width:26px; height:26px; flex:0 0 auto; border-radius:7px; display:flex; align-items:center; justify-content:center; background:var(--surface); border:1px solid var(--border); color:var(--text-muted); }
.cx-ep.primary .cx-ep-ico { border-color:var(--accent-border); color:var(--accent-text); }
.cx-ep-name { flex:1 1 auto; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; font-size:12.5px; font-weight:600; }
.cx-ep-val { font-family:var(--mono); font-size:11.5px; word-break:break-all; color:var(--text); }
.cx-ep-note { color:var(--text-faint); font-size:11.5px; line-height:1.5; }
.cx-notice { margin-top:14px; }

.cx-stack { display:flex; flex-direction:column; gap:14px; }
.cx-keys { display:flex; flex-direction:column; overflow:hidden; border:1px solid var(--border); border-radius:var(--radius); }
.cx-key { display:grid; grid-template-columns:32px minmax(0,1fr) auto auto; gap:12px; align-items:center; padding:10px 12px; }
.cx-key + .cx-key { border-top:1px solid var(--hairline); }
.cx-key:hover { background:var(--surface-hover); }
.cx-key-ico { width:32px; height:32px; flex:0 0 auto; border-radius:8px; display:flex; align-items:center; justify-content:center; background:var(--accent-soft); color:var(--accent-text); }
.cx-key-id { min-width:0; display:flex; flex-direction:column; gap:1px; }
.cx-key-id b { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; font-size:13px; font-weight:600; }
.cx-key-stats { display:flex; gap:18px; }
.cx-key-stats span { display:flex; flex-direction:column; gap:1px; text-align:right; }
.cx-key-stats b { font-family:var(--mono); font-size:12px; font-weight:500; }
.cx-key-stats em { font-style:normal; color:var(--text-faint); font-family:var(--mono); font-size:9.5px; letter-spacing:.08em; text-transform:uppercase; }
.cx-icon-btn { width:30px; height:30px; flex:0 0 auto; display:inline-flex; align-items:center; justify-content:center; padding:0; border:1px solid var(--border-strong); border-radius:var(--radius-sm); background:var(--surface); color:var(--text-faint); cursor:pointer; }
.cx-icon-btn:hover { border-color:var(--danger); background:var(--danger-soft); color:var(--danger-text); }
.cx-icon-btn:focus-visible { outline:none; box-shadow:var(--ring); }
.cx-none { display:flex; align-items:flex-start; gap:11px; padding:14px 15px; border:1px dashed var(--border-strong); border-radius:var(--radius); color:var(--text-muted); font-size:12.5px; line-height:1.55; }
.cx-none-ico { color:var(--warn); flex:0 0 auto; margin-top:1px; }
.cx-none > div { display:flex; flex-direction:column; gap:2px; min-width:0; }
.cx-none b { display:block; color:var(--text); font-size:13px; margin-bottom:1px; }

.cx-form-card { padding:14px; border:1px solid var(--border); border-radius:var(--radius); background:var(--surface-2); }
.cx-form-card.soft { border-style:dashed; background:transparent; }
.cx-form-head { display:flex; align-items:center; gap:9px; flex-wrap:wrap; margin-bottom:11px; }
.cx-form-ico { width:24px; height:24px; flex:0 0 auto; display:flex; align-items:center; justify-content:center; border:1px solid var(--border); border-radius:6px; background:var(--surface); color:var(--text-muted); }
.cx-form-head b { font-size:13px; font-weight:600; }
.cx-form-head .hint { margin-left:auto; font-size:11.5px; }
.cx-btn { display:inline-flex; align-items:center; gap:6px; white-space:nowrap; }
.cx-btn svg { flex:0 0 auto; }

.cx-agents { display:grid; grid-template-columns:repeat(auto-fill,minmax(146px,1fr)); gap:8px; margin-bottom:18px; }
.cx-agent { display:flex; align-items:center; gap:9px; min-width:0; padding:9px 11px; border:1px solid var(--border-strong); border-radius:var(--radius); background:var(--surface); color:var(--text); font:inherit; font-size:12.5px; text-align:left; cursor:pointer; transition:background var(--speed), border-color var(--speed), color var(--speed); }
.cx-agent:hover { background:var(--surface-hover); }
.cx-agent:focus-visible { outline:none; box-shadow:var(--ring); }
.cx-agent[aria-pressed="true"] { border-color:var(--accent); background:var(--accent-soft); color:var(--accent-text); font-weight:600; }
.cx-agent-ico { width:24px; height:24px; flex:0 0 auto; display:flex; align-items:center; justify-content:center; border-radius:6px; background:var(--bg-sunken); color:var(--text-muted); }
.cx-agent[aria-pressed="true"] .cx-agent-ico { background:var(--surface); color:var(--accent); }
.cx-agent-name { min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }

/* A numbered walkthrough per client. Same shape as the setup wizard's, because
   it is the same job: do this, then this, and here is exactly what to paste. */
.guide { list-style:none; margin:0; padding:0; }
.guide li { display:grid; grid-template-columns:24px minmax(0,1fr); gap:13px; padding:13px 0; font-size:13.5px; line-height:1.65; }
.guide li + li { border-top:1px solid var(--hairline); }
.gn { width:24px; height:24px; border-radius:50%; background:var(--accent-soft); border:1px solid var(--accent-border); color:var(--accent-text); font-family:var(--mono); font-size:11px; font-weight:600; display:flex; align-items:center; justify-content:center; margin-top:1px; }
.guide strong { font-weight:600; }

/* The value to paste: a field, not prose. Copy is an icon; the value beside it
   supplies the rest of the sentence. */
.fieldmap { display:block; margin-top:9px; border:1px solid var(--border); border-radius:var(--radius); overflow:hidden; background:var(--surface); }
.fieldrow { display:grid; grid-template-columns:150px minmax(0,1fr) 27px; gap:12px; padding:8px 12px; font-size:12.5px; align-items:center; }
.fieldrow + .fieldrow { border-top:1px solid var(--hairline); }
.fieldrow:hover { background:var(--surface-hover); }
.fieldrow .fname { color:var(--text-muted); }
.fieldrow .fval { font-family:var(--mono); font-size:12px; word-break:break-all; }
.fcopy { display:inline-flex; align-items:center; justify-content:center; width:27px; height:27px; flex:0 0 auto; padding:0; border:1px solid var(--border-strong); border-radius:var(--radius-sm); background:var(--surface); color:var(--text-muted); cursor:pointer; }
.fcopy:hover { border-color:var(--accent-border); background:var(--surface-hover); color:var(--accent); }
.fcopy:focus-visible { outline:none; box-shadow:var(--ring); }
.fieldmap-foot { display:flex; align-items:center; gap:10px; padding:8px 12px; border-top:1px solid var(--hairline); background:var(--surface-2); }
.fieldmap-foot .hint { flex:1 1 auto; font-size:12px; }
@media (max-width:560px) { .fieldrow { grid-template-columns:minmax(0,1fr) 27px; gap:2px 10px; } .fieldrow .fname { grid-column:1/-1; } }

/* The freshly minted key: the one time it is ever visible. */
.cx-reveal { display:flex; align-items:flex-start; gap:12px; margin-bottom:0; }
.cx-reveal-ico { width:28px; height:28px; flex:0 0 auto; display:flex; align-items:center; justify-content:center; border-radius:7px; background:var(--surface); border:1px solid var(--accent-border); color:var(--accent-text); }
.cx-reveal-body { flex:1 1 auto; min-width:0; }

@media (max-width:620px) {
  .cx-key { grid-template-columns:32px minmax(0,1fr) auto; row-gap:6px; }
  .cx-key-stats { grid-column:2 / -1; grid-row:2; justify-content:flex-start; }
  .cx-key-stats span { text-align:left; }
  .cx-key .cx-icon-btn { grid-column:3; grid-row:1; }
}

/* A screenshot from the client's own documentation. Loaded from their servers,
   which is the one place this panel reaches outside itself -- hence the
   caption saying so, and the graceful collapse when it does not load. */
.shot { display:block; width:100%; margin-top:11px; border:1px solid var(--border); border-radius:var(--radius); background:var(--bg-sunken); }
.shot-cap { display:block; margin-top:6px; font-size:11.5px; color:var(--text-faint); line-height:1.5; }

/* ---------- empty state ---------- */
.empty { text-align:center; padding:34px 20px; color:var(--text-muted); }
.empty-title { font-size:14.5px; font-weight:600; color:var(--text); margin-bottom:6px; }
.empty-hint { max-width:52ch; margin:0 auto; font-size:13px; line-height:1.6; }

/* ---------- toasts ---------- */
#toasts { position:fixed; right:18px; bottom:18px; width:340px; display:flex; flex-direction:column; gap:8px; z-index:90; }
.toast { padding:11px 14px; border-radius:var(--radius); border:1px solid var(--border); background:var(--surface); box-shadow:var(--shadow-lg); font-size:13px; cursor:pointer; animation:toast-in 160ms ease-out; }
.toast.error { background:var(--danger-soft); color:var(--danger-text); border-color:var(--danger); }
.toast.ok { background:var(--ok-soft); color:var(--ok); border-color:transparent; }
.toast.out { opacity:0; transition:opacity 160ms; }
@keyframes toast-in { from { opacity:0; transform:translateY(6px); } to { opacity:1; transform:none; } }

/* ---------- auth pages ---------- */
.auth-wrap { min-height:100vh; display:flex; align-items:center; justify-content:center; padding:24px; }
.auth-card { width:100%; max-width:410px; background:var(--surface); border:1px solid var(--border); border-radius:var(--radius-lg); box-shadow:var(--shadow-lg); padding:28px; }
.auth-brand { margin-bottom:20px; }
.auth-brand .brand-eyebrow { color:var(--text-faint); }
.auth-brand .brand-name { font-size:20px; }
.auth-card h1 { margin:0 0 4px; font-size:17px; font-weight:650; letter-spacing:-.02em; }
.auth-card p.sub { margin:0 0 18px; color:var(--text-muted); font-size:13px; line-height:1.6; }
.auth-card label.field { margin-bottom:14px; flex:1 1 auto; }
.auth-card button.primary { width:100%; padding:10px; }
dialog::backdrop { background:rgba(0,0,0,.55); backdrop-filter:blur(2px); }
dialog.auth-card { margin:auto; border:1px solid var(--border); color:var(--text); }
dialog.custom-dialog { max-width:720px; width:calc(100vw - 32px); padding:22px 24px 24px; max-height:calc(100vh - 32px); overflow:auto; }
dialog.custom-dialog .panel-head { border-bottom:0; padding-top:0; }
dialog.custom-dialog button.primary { width:auto; padding:9px 16px; }
dialog.custom-dialog label.field { margin-bottom:0; }

/* ---------- add / edit a provider: pick, connect, models ----------
   Three numbered steps in one dialog, the shape every router uses for a
   provider add. The model list is a tick list read from the endpoint, so the
   status line under Connect is the only place a failure has to be read. */
.cp-sec { border-top:1px solid var(--hairline); padding-top:15px; margin-top:15px; }
.cp-sec:first-of-type { border-top:0; padding-top:0; margin-top:0; }
.cp-sec-head { display:flex; align-items:center; gap:9px; margin-bottom:10px; }
.cp-n { width:20px; height:20px; flex:0 0 auto; border-radius:50%; border:1px solid var(--border-strong); background:var(--bg-sunken);
  color:var(--text-muted); font-family:var(--mono); font-size:11px; font-weight:600; display:flex; align-items:center; justify-content:center; }
.cp-title { font-size:13px; font-weight:600; letter-spacing:-.01em; }
.cp-sec-note { margin-left:auto; font-size:12px; }
.cp-presets { display:grid; grid-template-columns:repeat(auto-fill,minmax(168px,1fr)); gap:8px; margin-top:9px; max-height:212px; overflow:auto; }
.cp-preset { text-align:left; padding:8px 11px; border:1px solid var(--border-strong); border-radius:var(--radius-sm); background:var(--surface);
  color:var(--text); font:inherit; cursor:pointer; min-width:0; transition:background var(--speed), border-color var(--speed); }
.cp-preset:hover { background:var(--surface-hover); }
.cp-preset:focus-visible { outline:none; box-shadow:var(--ring); }
.cp-preset[aria-pressed="true"] { border-color:var(--accent); background:var(--accent-soft); }
.cp-preset b { display:block; font-size:13px; font-weight:600; letter-spacing:-.01em; }
.cp-preset span { display:block; margin-top:1px; font-family:var(--mono); font-size:10.5px; color:var(--text-faint); overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.cp-status-row { display:flex; align-items:center; gap:12px; flex-wrap:wrap; margin-top:9px; min-height:18px; }
.cp-status { font-size:12.5px; color:var(--text-muted); }
.cp-status.ok { color:var(--ok); }
.cp-status.bad { color:var(--danger-text); }
.cp-models { max-height:210px; overflow:auto; border:1px solid var(--border); border-radius:var(--radius); background:var(--bg-sunken); }
.cp-model { display:flex; align-items:center; gap:9px; padding:6px 11px; border-bottom:1px solid var(--hairline);
  font-family:var(--mono); font-size:12px; cursor:pointer; }
.cp-model:last-child { border-bottom:none; }
.cp-model:hover { background:var(--surface-hover); }
.cp-model input { width:auto; flex:0 0 auto; }
.cp-model span { min-width:0; overflow-wrap:anywhere; }
.cp-model .cp-mid { flex:1 1 auto; font-size:12.5px; }
.cp-model .cp-meta { flex:0 0 auto; font-family:var(--mono); font-size:11px; color:var(--text-muted); white-space:nowrap; }
.cp-model .flag { flex:0 0 auto; font-family:var(--font); font-size:9.5px; font-weight:700; letter-spacing:.06em; }
.cp-model .flag.free { color:var(--ok); }
.cp-empty { padding:16px 12px; font-size:12.5px; color:var(--text-faint); text-align:center; }
.auth-error { background:var(--danger-soft); color:var(--danger-text); border:1px solid var(--danger); border-radius:var(--radius-sm); padding:9px 12px; font-size:13px; margin-bottom:16px; }
.auth-note { margin-top:18px; padding-top:16px; border-top:1px solid var(--border); font-size:12.5px; color:var(--text-muted); line-height:1.6; }

/* ---------- mobile ---------- */
.backdrop { display:none; position:fixed; inset:0; background:rgba(15,23,42,.5); z-index:60; }
.backdrop.visible { display:block; }
.topbar { display:none; }
@media (max-width: 900px) {
  .shell { display:block; }
  .rail { position:fixed; top:0; left:0; height:100vh; transform:translateX(-100%); transition:transform var(--speed) ease-out; z-index:70; box-shadow:var(--shadow-lg); }
  .rail.open { transform:translateX(0); }
  .topbar { display:flex; align-items:center; gap:10px; padding:8px 12px; position:sticky; top:0; z-index:50; background:var(--rail); color:var(--rail-text); }
  .topbar-title { font-size:13.5px; font-weight:600; flex:1 1 auto; }
  .phead-side { gap:22px; }
}
@media (max-width: 720px) {
  .phead { padding:18px 16px 16px; }
  .body { padding:16px; }
  /* A flex column lets a wide child (a code block, an unbreakable URL) push
     the whole page sideways unless its items are allowed to shrink. */
  .body > * { min-width:0; max-width:100%; }
  .panel-pad, .panel-head { padding-left:16px; padding-right:16px; }
  .row-form > * { width:100%; }
  #toasts { left:12px; right:12px; bottom:12px; width:auto; }
  .endpoint code { font-size:15px; }
  /* Grid rows become stacked cards; the column header has nothing to head. */
  .row-head { display:none; }
  .row { grid-template-columns:1fr !important; gap:7px; padding:14px 16px; }
  .row > * { display:flex; align-items:baseline; justify-content:space-between; gap:12px; min-width:0; overflow-wrap:anywhere; }
  .row > *::before { content:attr(data-label); font-size:11.5px; color:var(--text-muted); font-family:var(--font); flex:0 0 auto; }
  .row > .mark { display:none; }
  /* The header is a tight flex row; letting it wrap drops the state and the
     switch to a second line instead of off the right edge. The facts strip
     loses its name indent so it keeps the full width on a phone. */
  .svc-head { flex-wrap:wrap; gap:10px; padding:11px 12px 9px 8px; }
  .svc-right { gap:10px; margin-left:auto; }
  .svc-strip { padding-left:14px; }
  .svc-actions { margin-left:0; }
  .svc-url { white-space:normal; word-break:break-all; }
  .svc-err { max-width:100%; white-space:normal; }
}
@media (prefers-reduced-motion: reduce) { * { animation-duration:.01ms !important; transition-duration:.01ms !important; } }

/* ---- My models: map one name of yours onto many providers ---- */

/* The picker is a long list of 300+ catalog rows beside an ordered chain, so it
   scrolls inside a fixed box rather than turning the page into a wall. */
.map-filter-toolbar { display:grid; gap:8px; margin:8px 0; }
.map-filter-chips { display:flex; flex-wrap:wrap; gap:8px; }
.map-filter-controls { display:grid; grid-template-columns:repeat(4,minmax(0,1fr)) auto; gap:8px; align-items:center; }
.map-filter-controls select { width:100%; min-width:0; padding:7px 10px; font-size:12px; }
.map-filter-controls .tally { justify-self:end; white-space:nowrap; }
.map-list { max-height:420px; overflow:auto; border:1px solid var(--border); border-radius:var(--radius); background:var(--bg-sunken); }
.map-list-head { position:sticky; top:0; z-index:2; display:grid; grid-template-columns:16px minmax(0,1fr) auto;
  gap:10px; padding:8px 12px; border-bottom:1px solid var(--border); background:var(--surface-2);
  color:var(--text-muted); font-size:10px; font-weight:700; letter-spacing:.07em; text-transform:uppercase; }
.map-list-head .map-columns { display:grid; grid-template-columns:minmax(0,1fr) minmax(140px,.7fr); gap:14px; }
.map-list-head > span:last-child { text-align:right; }
.map-model-group { border-bottom:1px solid var(--hairline); }
.map-model-group:last-child { border-bottom:none; }
.map-group-toggle { width:100%; display:grid; grid-template-columns:minmax(170px,.8fr) minmax(280px,1.25fr) auto;
  align-items:center; gap:12px; padding:10px 12px; border:0; background:var(--surface); color:var(--text);
  font:inherit; text-align:left; cursor:pointer; }
.map-group-toggle:hover { background:var(--surface-hover); }
.map-group-identity { display:flex; flex-direction:column; gap:3px; min-width:0; }
.map-group-name { overflow:hidden; color:var(--text); font-size:13px; font-weight:650; text-overflow:ellipsis; white-space:nowrap; }
.map-group-identity code { overflow:hidden; color:var(--text-faint); font-family:var(--mono); font-size:10.5px; text-overflow:ellipsis; white-space:nowrap; }
.map-group-health { display:flex; flex-wrap:wrap; align-items:center; gap:4px; min-width:0; }
.map-group-keys { color:var(--text-muted); font-size:10px; }
.map-group-count { display:flex; align-items:center; gap:8px; color:var(--text-muted); font-size:11px; white-space:nowrap; }
.map-group-chevron { display:inline-flex; color:var(--text-faint); }
.map-group-rows { border-top:1px solid var(--hairline); }
.map-item { display:grid; grid-template-columns:auto minmax(0,1fr) auto; gap:10px; align-items:center;
  padding:9px 12px; font-size:12.5px; border-bottom:1px solid var(--hairline); cursor:pointer; }
.map-item:last-child { border-bottom:none; }
.map-item:hover { background:var(--surface-hover); }
.map-item:focus-within { outline:2px solid var(--accent); outline-offset:-2px; }
.map-item input { width:auto; flex:0 0 auto; }
.map-item .mm { display:grid; grid-template-columns:minmax(0,1fr) minmax(140px,.7fr); gap:3px 14px; align-items:center; min-width:0; }
.map-identity, .map-provider { display:flex; flex-direction:column; gap:2px; min-width:0; }
.map-model-name, .map-provider-name { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.map-model-name { color:var(--text); font-size:13px; font-weight:600; }
.map-model-id, .map-provider code { overflow:hidden; color:var(--text-faint); font-family:var(--mono); font-size:10.5px; text-overflow:ellipsis; white-space:nowrap; }
.map-provider-name { color:var(--text-muted); font-size:11.5px; }
.map-facts { grid-column:1 / -1; color:var(--text-faint); font-size:11px; line-height:1.5; }
.map-statuses { display:flex; flex-wrap:wrap; justify-content:flex-end; gap:4px; max-width:300px; min-width:0; }
.map-state { border:1px solid var(--border); border-radius:999px; padding:3px 7px; color:var(--text-muted);
  font-size:10px; font-weight:650; line-height:1.2; white-space:nowrap; }
.map-state.on { color:var(--ok); border-color:color-mix(in srgb, var(--ok) 45%, transparent); }
.map-state.off { color:var(--warn); border-color:color-mix(in srgb, var(--warn) 45%, transparent); }
.map-state.neutral, .map-state.unknown { color:var(--text-muted); }
@media (max-width:900px) {
  .map-filter-controls { grid-template-columns:repeat(2,minmax(0,1fr)); }
  .map-filter-controls .tally { grid-column:1 / -1; }
  .map-group-toggle { grid-template-columns:minmax(0,1fr) auto; gap:7px; }
  .map-group-health { grid-column:1 / -1; grid-row:2; }
  .map-group-count { grid-column:2; grid-row:1; justify-self:end; }
}
/* Already in the chain: the row keeps its place at a glance while the filters
   move the list under it. */
.map-item.pinned { background:var(--accent-soft); }
.map-item.pinned .map-model-name { color:var(--accent); }
/* A hint that is also a control ("3 places carry it", "back to every
   service"): reads as a word, acts as a button. */
.linkish { font:inherit; font-size:inherit; color:var(--accent); background:none; border:none; padding:0;
  cursor:pointer; text-decoration:none; }
.linkish:hover { color:var(--accent-hover); text-decoration:underline; }
/* One box size per chain: equal tracks, so every provider in a chain reads
   as the same-sized tile however long its name or id is. The serving-order
   chips carry controls, so their tile is wider. */
.map-chain { display:grid; grid-template-columns:repeat(auto-fill,minmax(132px,1fr)); gap:7px; }
.map-chain.serve { grid-template-columns:repeat(auto-fill,minmax(308px,1fr)); }
.map-chain .map-chip { height:100%; box-sizing:border-box; }
.map-chain.eq { grid-template-columns:repeat(auto-fill,minmax(172px,1fr)); gap:8px; }
.map-chain.eq .prov { white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
.map-chain.eq code { display:-webkit-box; -webkit-line-clamp:2; -webkit-box-orient:vertical; overflow:hidden; }
/* ---- A mapped name: one header line, the chain under it ---- */
.rrow { border-bottom:1px solid var(--hairline); }
.rrow:last-child { border-bottom:none; }
.rrow:hover { background:var(--surface-hover); }
.rrow.open { background:var(--surface-2); }
.rhead { display:flex; align-items:center; gap:10px; padding:10px 16px 10px 10px; }
.rchev { flex:0 0 auto; display:inline-flex; align-items:center; justify-content:center; width:26px; height:26px;
  padding:0; border:0; border-radius:7px; background:none; color:var(--text-faint); cursor:pointer; line-height:0; }
.rchev:hover { background:var(--surface-hover); color:var(--text); }
.rname { flex:1 1 auto; min-width:0; }
.rline { display:flex; align-items:baseline; gap:9px; min-width:0; }
.ralias { font-size:13px; color:var(--text); overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.rtitle { font-size:11.5px; color:var(--text-faint); overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.rmeta { font-size:11.5px; color:var(--text-faint); margin-top:2px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.rstate { flex:0 0 auto; font-size:10.5px; font-weight:600; letter-spacing:.04em; text-transform:uppercase;
  border:1px solid var(--border); border-radius:999px; padding:2px 8px; color:var(--text-muted); white-space:nowrap; }
.rstate.ok { color:var(--ok); border-color:color-mix(in srgb, var(--ok) 45%, transparent); }
.rstate.warn { color:var(--warn); border-color:color-mix(in srgb, var(--warn) 45%, transparent); }
.racts { flex:0 0 auto; display:flex; align-items:center; gap:2px; }
.ricon { display:inline-flex; align-items:center; justify-content:center; width:28px; height:28px; padding:0;
  border:0; border-radius:7px; background:none; color:var(--text-faint); cursor:pointer; line-height:0; }
.ricon:hover { background:var(--surface-hover); color:var(--text); }
.ricon.del:hover { color:var(--danger-text); }
.rbody { padding:2px 16px 14px 46px; }
.rfetch { margin:0 16px 12px 46px; padding:11px 13px; border:1px solid var(--border); border-radius:10px; background:var(--surface); }
.rfetch-h { font-size:12.5px; margin-bottom:7px; }
.rfetch-list { display:grid; grid-template-columns:repeat(auto-fill,minmax(300px,1fr)); gap:2px 14px; }
.rfetch-i { display:flex; gap:8px; align-items:center; padding:3px 0; font-size:12.5px; min-width:0; }
.rfetch-i input { width:auto; flex:0 0 auto; }
.rfetch-i code { font-size:11.5px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.rfetch-i .faint { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.rfetch-f { display:flex; gap:6px; margin-top:9px; }
@media (max-width:640px) {
  .rbody { padding-left:16px; }
  .rfetch { margin-left:16px; }
  .rmeta, .rstate { display:none; }
}
/* Model form: fields in one compact grid; explanations live behind an info
   icon next to the label they belong to, opened on click. */
.form-grid { display:grid; grid-template-columns:repeat(6,1fr); gap:10px 14px; }
@media (max-width:640px) { .form-grid { grid-template-columns:1fr; } .form-grid > * { grid-column:auto !important; } }
.info-btn { display:inline-flex; align-items:center; padding:2px; background:none; border:0; color:var(--text-faint); cursor:pointer; line-height:0; border-radius:50%; flex:0 0 auto; }
.info-btn:hover { color:var(--text); }
.row-form .info-btn { width:auto; }
.info-pop { display:block; font-size:12px; line-height:1.55; color:var(--muted); max-width:640px; }
.info-pop[hidden] { display:none; }
.map-chip { display:inline-flex; align-items:center; gap:6px; border:1px solid var(--border); border-radius:10px;
  padding:7px 10px; font-size:12px; background:var(--surface); max-width:100%;
  transition:border-color var(--speed), background var(--speed); }
.map-chip:hover { border-color:var(--border-strong); }
.map-chip.no-key { border-style:dashed; }
.map-chip.no-key .prov { color:var(--text-muted); }
/* The id and the facts under it, both whole: an ellipsis here used to hide the
   one thing the row exists to show (which model, on which service). */
.map-chip .mc { display:flex; flex-direction:column; min-width:0; gap:1px; flex:1 1 auto; }
.map-chip code { font-family:var(--mono); font-size:12px; white-space:normal; overflow-wrap:anywhere; }
.map-chip .mp { font-family:var(--font); font-size:10.5px; color:var(--text-faint); line-height:1.4; white-space:normal; }
/* A chain tile: the provider on top, the facts on a second line, and the
   order as a quiet index so "first one answers" is readable at a glance. */
.map-chain.eq .map-chip { padding:8px 10px 8px 9px; gap:8px; align-items:flex-start; }
.map-chain.eq .map-chip .idx { flex:0 0 auto; min-width:16px; font-family:var(--mono); font-size:10px; line-height:16px;
  text-align:center; color:var(--text-faint); border:1px solid var(--border); border-radius:5px; margin-top:1px; }
.map-chain.eq .map-chip .mp { display:block; margin-top:2px; font-size:10.5px; }
/* Provider-first chips: when every pair carries the same model, the repeated
   id is noise — the provider leads and the id sits small underneath. */
.map-chip .prov { font-weight:600; font-size:12px; color:var(--text); line-height:1.35; }
.map-chip code.mdl { font-size:11px; color:var(--text-faint); }
.map-chip[data-chip] { cursor:pointer; }
/* Click a chain chip: the provider behind it, its cost, and whether it can
   answer right now — the facts the chip itself is too small to show. */
.pop-veil { position:fixed; inset:0; background:rgba(0,0,0,.55); display:flex; align-items:center; justify-content:center; z-index:999; padding:16px; }
.pop-card { background:var(--surface); border:1px solid var(--border-strong); border-radius:14px; max-width:520px; width:100%; padding:18px 20px; box-shadow:0 18px 50px rgba(0,0,0,.45); max-height:calc(100vh - 40px); overflow:auto; }
.pop-head { display:flex; justify-content:space-between; align-items:center; margin-bottom:10px; }
.pop-head .prov { font-weight:600; font-size:15px; }
.pop-x { border:none; background:transparent; color:var(--text-faint); cursor:pointer; font-size:15px; padding:4px 8px; border-radius:8px; }
.pop-x:hover { color:var(--text); background:var(--surface-hover); }
.pop-row { display:flex; gap:12px; padding:5px 0; font-size:13px; border-top:1px solid var(--border); }
.pop-k { flex:0 0 104px; color:var(--text-faint); }
.pop-v { min-width:0; overflow-wrap:anywhere; }
.map-chip .ord { color:var(--text-faint); font-size:10.5px; font-family:var(--mono); }
.map-chip button { border:none; background:transparent; color:var(--text-faint); cursor:pointer; font:inherit;
  line-height:1; padding:3px 5px; border-radius:6px; }
.map-chip button:hover:not(:disabled) { background:var(--surface-hover); color:var(--text); }
.map-chip button:disabled { opacity:.3; cursor:default; }
.map-chip button:focus-visible { outline:none; box-shadow:var(--ring); }

@media (max-width:560px) {
  .map-list-head { display:none; }
  .map-item { grid-template-columns:auto minmax(0,1fr); gap:8px; }
  .map-item .mm { grid-template-columns:minmax(0,1fr); gap:5px; }
  .map-statuses { grid-column:2; justify-content:flex-start; max-width:none; }
}
/* A pair switched off inside a mapping: kept, and visibly out of the chain. */
.map-chip.is-off { opacity:.55; border-style:dashed; text-decoration:line-through; }
.map-chip button.map-on { font-family:var(--font); font-size:9.5px; font-weight:700; letter-spacing:.06em;
  text-transform:uppercase; border:1px solid var(--border); border-radius:999px; color:var(--text-muted); padding:1px 7px; }
.map-chip button.map-on[aria-pressed="true"] { color:var(--ok); border-color:var(--ok); }

/* ---- Get serving: the Overview checklist ---- */
.step-mark { width:20px; height:20px; border-radius:50%; border:1px solid var(--border-strong);
  display:flex; align-items:center; justify-content:center; font-size:11px; color:var(--text-faint); }
.step-mark.done { border-color:var(--ok); background:var(--ok-soft); color:var(--ok); }

/* ---- Overview dashboard ----
   A monitoring surface, not a setup wizard: the first screen answers "is it
   working, what did it do, where is the value" before anything else. Numbers
   are mono and tabular so they line up, and the accent stays reserved for
   state -- the cards carry a thin state rail instead of a coloured card. */
.ov-phead { align-items:center; }
.ov-meta { display:flex; align-items:center; gap:9px; font-family:var(--mono); font-size:11px; color:var(--text-faint); white-space:nowrap; }
.ov-meta .live { width:7px; height:7px; border-radius:50%; background:var(--ok); box-shadow:0 0 0 3px var(--ok-soft); }

.status-banner { display:flex; align-items:center; gap:14px; padding:15px 18px; border-radius:var(--radius-lg);
  border:1px solid var(--border-strong); background:var(--surface); flex-wrap:wrap; }
.status-banner .sb-mark { width:34px; height:34px; flex:0 0 auto; border-radius:10px; display:flex; align-items:center;
  justify-content:center; background:var(--surface-2); color:var(--text-muted); }
.status-banner .sb-mark svg { width:18px; height:18px; }
.status-banner .sb-body { flex:1 1 320px; min-width:0; }
.status-banner .sb-title { font-size:14px; font-weight:600; letter-spacing:-.01em; }
.status-banner .sb-sub { margin-top:2px; font-size:12.5px; color:var(--text-muted); line-height:1.6; }
.status-banner.ok { border-color:var(--ok); background:var(--ok-soft); }
.status-banner.ok .sb-mark { background:var(--ok-soft); color:var(--ok); }
.status-banner.ok .sb-sub { color:var(--ok); }
.status-banner.warn { border-color:var(--warn); background:var(--warn-soft); }
.status-banner.warn .sb-mark { background:var(--warn-soft); color:var(--warn); }
.status-banner.bad { border-color:var(--danger); background:var(--danger-surface); }
.status-banner.bad .sb-mark { background:var(--danger-soft); color:var(--danger-text); }
.status-banner.bad .sb-title { color:var(--danger-text); }

.kpi-grid { display:grid; grid-template-columns:repeat(auto-fit,minmax(178px,1fr)); gap:14px; }
.kpi { position:relative; min-width:0; background:var(--surface); border:1px solid var(--border);
  border-radius:var(--radius-lg); box-shadow:var(--shadow-sm); padding:15px 17px 14px; overflow:hidden; }
.kpi::before { content:""; position:absolute; top:0; bottom:0; left:0; width:2px; background:var(--accent); opacity:0; }
.kpi.ok::before { background:var(--ok); opacity:1; }
.kpi.warn::before { background:var(--warn); opacity:1; }
.kpi.bad::before { background:var(--danger); opacity:1; }
.kpi-top { display:flex; align-items:center; gap:9px; }
.kpi-icon { width:27px; height:27px; flex:0 0 auto; border-radius:8px; display:flex; align-items:center; justify-content:center;
  background:var(--accent-soft); color:var(--accent-text); }
.kpi-icon svg { width:15px; height:15px; }
.kpi-icon.ok { background:var(--ok-soft); color:var(--ok); }
.kpi-icon.warn { background:var(--warn-soft); color:var(--warn); }
.kpi-icon.bad { background:var(--danger-soft); color:var(--danger-text); }
.kpi-label { font-family:var(--mono); font-size:10px; font-weight:500; letter-spacing:.12em; color:var(--text-muted); text-transform:uppercase; }
.kpi-value { margin-top:11px; font-family:var(--mono); font-size:28px; font-weight:500; letter-spacing:-.03em;
  line-height:1.1; font-variant-numeric:tabular-nums; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
.kpi-value .unit { margin-left:2px; font-size:14px; color:var(--text-muted); letter-spacing:0; }
.kpi-sub { margin-top:7px; font-size:12px; color:var(--text-muted); line-height:1.5; }
b.good, .kpi-sub b.good { color:var(--ok); font-weight:600; }
b.bad, .kpi-sub b.bad { color:var(--danger-text); font-weight:600; }
.kpi-spark { display:block; width:100%; height:20px; margin-top:9px; overflow:visible; }
.usage-track { display:inline-block; width:44px; height:5px; border-radius:3px; background:var(--track);
  overflow:hidden; margin-right:8px; vertical-align:middle; }
.usage-track span { display:block; height:100%; border-radius:3px; background:var(--accent); }

.legend { display:flex; align-items:center; gap:12px; flex-wrap:wrap; }
.legend span { display:inline-flex; align-items:center; gap:6px; font-size:11.5px; color:var(--text-muted); }
.legend i { width:8px; height:8px; border-radius:2px; background:var(--accent); }
.legend i.fail { background:var(--danger); }

.ov-tabs { display:inline-flex; align-items:center; gap:2px; padding:3px; border:1px solid var(--border-strong);
  border-radius:8px; background:var(--surface-2); }
.ov-tabs button { border:none; background:transparent; color:var(--text-muted); font:inherit; font-size:12px;
  padding:5px 11px; border-radius:6px; cursor:pointer; white-space:nowrap; }
.ov-tabs button:hover { color:var(--text); }
.ov-tabs button[aria-pressed="true"] { background:var(--surface); color:var(--text); font-weight:500; box-shadow:var(--shadow-sm); }
.ov-tabs button:focus-visible { outline:none; box-shadow:var(--ring); }

.ov-foot-grid { display:grid; grid-template-columns:1.4fr 1fr; gap:18px; }
.ov-foot-grid > * { min-width:0; }
@media (max-width:1040px) { .ov-foot-grid { grid-template-columns:1fr; } }
.quick-done { display:flex; align-items:center; gap:12px; padding:18px 20px; }
.quick-done .qd-mark { width:30px; height:30px; flex:0 0 auto; border-radius:50%; background:var(--ok-soft);
  color:var(--ok); display:flex; align-items:center; justify-content:center; }
.quick-done .qd-mark svg { width:17px; height:17px; }
.quick-done .qd-body { flex:1 1 auto; min-width:0; }
.quick-done b { font-size:13.5px; font-weight:600; }
.quick-done p { margin:2px 0 0; font-size:12.5px; color:var(--text-muted); }
.ov-quick { display:flex; align-items:center; gap:8px; flex-wrap:wrap; padding-top:13px; padding-bottom:13px; }
.site-card { padding:18px 20px; }
.site-card .sc-figures { display:flex; gap:26px; margin:14px 0 12px; flex-wrap:wrap; }
.site-card .sc-fig b { display:block; font-family:var(--mono); font-size:22px; font-weight:500; letter-spacing:-.02em; }
.site-card .sc-fig span { font-family:var(--mono); font-size:10px; letter-spacing:.12em; color:var(--text-faint); text-transform:uppercase; }
@media (max-width:720px) {
  .kpi-grid { grid-template-columns:repeat(2,minmax(0,1fr)); }
  .ov-tabs { max-width:100%; overflow:auto; }
}
@media (max-width:460px) { .kpi-grid { grid-template-columns:1fr; } }
.report-tools { display:flex; align-items:flex-end; gap:12px; flex-wrap:wrap; }
.report-tools .field { flex:1 1 280px; max-width:440px; }
.report-tools > .eyebrow { margin:0 0 9px auto; }
.report-tabs { display:flex; width:max-content; max-width:100%; gap:4px; padding:4px; overflow-x:auto;
  border:1px solid var(--border); border-radius:11px; background:var(--surface-2); }
.report-tab { display:inline-flex; flex:0 0 auto; align-items:center; gap:8px; border:0; border-radius:8px;
  padding:7px 10px; background:transparent; color:var(--text-muted); font:inherit; font-size:12.5px; cursor:pointer; white-space:nowrap; }
.report-tab:hover { color:var(--text); background:var(--surface-hover); }
.report-tab.active { color:var(--text); background:var(--surface); box-shadow:var(--shadow-sm); font-weight:600; }
.report-tab span { color:var(--text-faint); font-family:var(--mono); font-size:10.5px; }
.report-panel { overflow:hidden; }
.report-panel .panel-head { align-items:center; }
.report-panel .panel-head .hint { margin-top:4px; }
.report-table-scroll { max-height:min(62vh,680px); overflow:auto; }
.report-table-head { position:sticky; top:0; z-index:2; }
.report-row .cell-name { font-weight:550; }
.report-targets { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.report-status { display:inline-flex; align-items:center; border:1px solid var(--border); border-radius:999px;
  padding:3px 8px; font-size:10.5px; font-weight:650; white-space:nowrap; }
.report-status.operational { color:var(--ok); border-color:color-mix(in srgb, var(--ok) 45%, transparent); background:var(--ok-soft); }
.report-status.degraded { color:var(--warn); border-color:color-mix(in srgb, var(--warn) 45%, transparent); background:var(--warn-soft); }
.report-status.down { color:var(--danger-text); border-color:color-mix(in srgb, var(--danger) 45%, transparent); background:var(--danger-soft); }
.report-status.unknown { color:var(--text-muted); }
.report-alias-trigger { display:inline-flex; align-items:center; gap:4px; padding:0; border:0; background:transparent;
  color:var(--accent-text); font:inherit; cursor:pointer; text-align:left; }
.report-alias-trigger:hover code { text-decoration:underline; text-underline-offset:3px; }
.report-alias-trigger:focus-visible { outline:none; border-radius:4px; box-shadow:var(--ring); }
.report-config-dialog { max-width:760px; }
.report-config-note { margin:0 0 12px; }
.report-config-list { display:grid; gap:7px; max-height:min(65vh,560px); overflow:auto; margin:0; padding:0; list-style:none; }
.report-config-item { display:flex; align-items:center; justify-content:space-between; gap:12px; padding:10px 11px;
  border:1px solid var(--border); border-radius:9px; background:var(--surface-2); }
.report-config-model { display:flex; align-items:flex-start; gap:9px; min-width:0; }
.report-config-order { display:grid; place-items:center; width:22px; height:22px; flex:0 0 auto; border-radius:6px;
  background:var(--surface); color:var(--text-faint); font:11px var(--mono); }
.report-config-model > div { display:grid; gap:3px; min-width:0; }
.report-config-model strong { font-size:12px; font-weight:600; overflow-wrap:anywhere; }
.report-config-model code { color:var(--text-muted); font-size:10.5px; overflow-wrap:anywhere; }
.report-config-stats { color:var(--text-faint); font:10.5px var(--mono); overflow-wrap:anywhere; }
.report-config-states { display:flex; justify-content:flex-end; gap:5px; flex-wrap:wrap; }
.report-config-badge { display:inline-flex; align-items:center; padding:3px 7px; border:1px solid var(--border);
  border-radius:999px; color:var(--text-muted); font-size:10px; white-space:nowrap; }
.report-config-badge.ready { color:var(--ok); border-color:color-mix(in srgb, var(--ok) 35%, transparent); background:var(--ok-soft); }
.report-config-badge.off { color:var(--danger-text); border-color:color-mix(in srgb, var(--danger) 30%, transparent); background:var(--danger-soft); }
.report-config-badge.unknown { color:var(--warn); border-color:color-mix(in srgb, var(--warn) 35%, transparent); background:var(--warn-soft); }
@media (max-width:720px) {
  .report-tools > .eyebrow { margin:0 0 4px; }
  .report-panel .panel-head { align-items:flex-start; }
  .report-config-item { align-items:flex-start; flex-direction:column; }
  .report-config-states { justify-content:flex-start; padding-left:31px; }
}

/* ---- Playground ---- */
textarea { resize:vertical; min-height:96px; line-height:1.6; font-family:var(--font); }
.play-out { white-space:pre-wrap; }
/* ---- Aliases on the Models page: the chain behind each name ---- */
.alist { display:flex; flex-direction:column; gap:10px; }
.alist-head { display:flex; align-items:baseline; gap:12px; flex-wrap:wrap; }
.alist-head h2 { font-size:14px; font-weight:600; letter-spacing:-.01em; }
.alias-tools { display:flex; align-items:flex-end; gap:12px; flex-wrap:wrap; }
.alias-tools .field:first-child { flex:2 1 280px; }
.alias-tools .field:nth-child(2) { flex:0 1 220px; }
.alias-count { align-self:center; margin-left:auto; }
.alias-sort-note { margin-top:-5px; }
.acard { border:1px solid var(--border); border-radius:var(--radius); background:var(--surface); padding:12px 14px;
  display:flex; flex-direction:column; gap:8px; box-shadow:var(--shadow-sm); }
.acard.off { opacity:.65; }
.acard-top { display:flex; align-items:center; gap:9px; flex-wrap:wrap; }
.acard-top .racts { gap:1px; margin-left:auto; }
.acard-top .ricon { width:26px; height:26px; }
.acard-top .racts + .acard-tag, .acard-top .acard-tag + .racts { margin-left:auto; }
.acard-alias { font-family:var(--mono,ui-monospace,monospace); font-size:13px; font-weight:600; color:var(--accent-text); }
.acard-tag { font-size:9.5px; font-weight:700; letter-spacing:.06em; text-transform:uppercase; color:var(--text-faint);
  border:1px solid var(--border); border-radius:var(--radius-pill); padding:1px 8px; }
.acard-tag.ok { color:var(--ok); border-color:var(--ok); }
.acard-tag.warn { color:var(--warn); border-color:color-mix(in srgb, var(--warn) 45%, transparent); }
.acard-tag.key-summary { text-transform:none; letter-spacing:0; font-weight:500; }
.chain-toggle { display:inline-flex; align-items:center; gap:5px; padding:4px 8px; border:1px solid var(--border);
  border-radius:var(--radius-pill); background:var(--surface-2); color:var(--text-muted); font:inherit; font-size:11px; cursor:pointer; }
.chain-toggle:hover { border-color:var(--border-strong); color:var(--text); background:var(--surface-hover); }
.chain-toggle span { display:inline-flex; }
.achain-wrap { border:1px solid var(--border); border-radius:9px; overflow:hidden; background:var(--bg-sunken); }
.achain-head, .achain li { display:grid; grid-template-columns:52px minmax(150px,.8fr) minmax(0,1.2fr) minmax(250px,1.4fr);
  gap:10px; align-items:center; }
.achain-head { position:sticky; top:0; z-index:1; padding:8px 10px; border-bottom:1px solid var(--border);
  background:var(--surface-2); color:var(--text-muted); font-size:10px; font-weight:700; letter-spacing:.06em; text-transform:uppercase; }
.achain { list-style:none; max-height:360px; overflow:auto; margin:0; padding:0; }
.achain li { padding:7px 10px; border-bottom:1px solid var(--hairline); font-size:12px; }
.achain li:last-child { border-bottom:none; }
.achain li:hover { background:var(--surface-hover); }
.achain li.off { opacity:.55; }
.adot { width:7px; height:7px; border-radius:50%; flex:0 0 7px; }
.adot.live { background:var(--ok); }
.adot.dead { background:var(--text-faint); }
.achain-order { display:flex; align-items:center; gap:8px; }
.an { font-size:10px; color:var(--text-faint); width:20px; text-align:right; font-variant-numeric:tabular-nums; }
.asvc { color:var(--text); font-weight:550; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.amodel-cell { display:flex; flex-direction:column; gap:2px; min-width:0; }
.amodel-title { color:var(--text); overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.amodel-id { color:var(--text-faint); font-family:var(--mono); font-size:10.5px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.achain-meta { display:flex; align-items:center; gap:6px; flex-wrap:wrap; }
.achain-status { border:1px solid var(--border); border-radius:999px; padding:2px 7px; color:var(--text-muted);
  font-size:9.5px; font-weight:650; line-height:1.3; white-space:nowrap; }
.achain-status.on { color:var(--ok); border-color:color-mix(in srgb, var(--ok) 45%, transparent); }
.achain-status.off { color:var(--warn); border-color:color-mix(in srgb, var(--warn) 45%, transparent); }
.achain-status.unknown { color:var(--text-muted); }
@media (max-width:720px) {
  .achain-head, .achain li { grid-template-columns:42px minmax(0,1fr) minmax(0,1.2fr); }
  .achain-head span:last-child { display:none; }
  .achain-meta { grid-column:2 / -1; }
}
@media (max-width:560px) {
  .alias-count { margin-left:0; }
  .achain-head { display:none; }
  .achain li { grid-template-columns:36px minmax(0,1fr); gap:5px 8px; }
  .amodel-cell, .achain-meta { grid-column:2; }
}
.chat-picker { display:flex; align-items:center; gap:8px; flex:1 1 auto; min-width:0; position:relative; }
.chat-model-btn { flex:1 1 auto; min-width:0; display:flex; align-items:center; justify-content:space-between; gap:8px;
  background:var(--surface); border:1px solid var(--border); border-radius:var(--radius-sm); color:var(--text);
  font:inherit; font-size:13.5px; padding:7px 10px; cursor:pointer; text-align:left; }
.chat-model-btn:hover { background:var(--surface-hover); }
.chat-model-label { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.chat-chev { display:inline-flex; color:var(--text-muted); transition:transform .15s ease; }
.chat-picker.open .chat-chev { transform:rotate(180deg); }
.chat-menu { position:absolute; top:calc(100% + 6px); left:0; z-index:60; width:min(340px, calc(100vw - 100px));
  background:var(--surface); border:1px solid var(--border); border-radius:var(--radius); box-shadow:var(--shadow);
  padding:8px; }
.chat-menu input[type="search"] { width:100%; background:var(--bg-sunken); border:1px solid var(--border);
  border-radius:var(--radius-sm); color:var(--text); font:inherit; font-size:13px; padding:7px 9px; }
.chat-menu input[type="search"]:focus { outline:none; border-color:var(--accent-border); box-shadow:var(--ring); }
.chat-menu-list { display:flex; flex-direction:column; gap:2px; margin-top:8px; max-height:280px; overflow-y:auto; }
.chat-opt { display:flex; align-items:center; justify-content:space-between; gap:10px; width:100%; background:none;
  border:0; color:var(--text); font:inherit; font-size:13.5px; text-align:left; padding:8px 10px;
  border-radius:var(--radius-sm); cursor:pointer; }
.chat-opt:hover { background:var(--surface-hover); }
.chat-opt.selected { background:var(--bg-sunken); font-weight:600; }
.chat-opt-check { color:var(--accent-text); font-size:12px; flex:0 0 auto; }
.chat-menu-empty { padding:10px; color:var(--text-muted); font-size:13px; }
.msg-reason { margin-bottom:8px; border-left:2px solid var(--hairline); padding-left:10px; color:var(--text-muted); font-size:12.5px; }
.msg-reason summary { cursor:pointer; font-weight:600; }
.msg-reason p { margin:6px 0 0; white-space:pre-wrap; }

/* ---- Models: cards, not a table ---- */
/* The figure strip reads as one bar, not five cards adrift. Dividers come from
   a 1px gap over a border-coloured backdrop, so they draw in BOTH directions --
   per-cell border-right dangled once the strip wrapped to a second row. */
.mstats { display:flex; flex-wrap:wrap; gap:1px; border:1px solid var(--border); border-radius:var(--radius);
  background:var(--border); box-shadow:var(--shadow-sm); overflow:hidden; }
.mstats > div { flex:1 1 120px; padding:12px 16px; display:flex; flex-direction:column; gap:1px;
  background:var(--surface); min-width:0; }
.mstats b { font-size:20px; font-weight:600; letter-spacing:-.02em; font-variant-numeric:tabular-nums; }
.mstats span { font-size:10.5px; font-weight:600; letter-spacing:.07em; text-transform:uppercase; color:var(--text-faint); }
/* Two filter rows: the primary (search, provider, sort) carries the count on
   the right; the secondary holds the refinements, quieter and closer. */
.mmt-primary { margin-bottom:8px; }
.mmt-primary .search { flex:1 1 320px; max-width:none; }
.mmt-secondary { margin-bottom:14px; }
.mmt-secondary .filter { font-size:12px; padding:6px 11px; }
.mmt-secondary select { padding:6px 10px; }
.rt-policy { display:flex; align-items:center; gap:10px; padding:9px 0; border-bottom:1px solid var(--hairline); }
.rt-policy:last-child { border-bottom:0; }
.rt-rank { display:inline-flex; align-items:center; justify-content:center; width:20px; height:20px; border-radius:6px;
  background:var(--surface-2); color:var(--text-faint); font-size:11px; font-family:var(--mono); flex:0 0 auto; }
.rt-body { flex:1 1 auto; min-width:0; display:flex; flex-direction:column; gap:2px; }
.rt-acts { display:flex; gap:4px; flex:0 0 auto; }
.rt-off { display:flex; flex-wrap:wrap; gap:6px; }
.rt-weights { display:flex; flex-wrap:wrap; gap:8px 14px; font-size:12px; }
.rt-w { display:inline-flex; gap:6px; align-items:center; color:var(--text-muted); }
.rt-trace { border:1px solid var(--hairline); border-radius:var(--radius); padding:10px 12px; margin-bottom:8px; }
.rt-trace-head { display:flex; align-items:center; gap:8px; font-size:12px; margin-bottom:4px; }
.rt-trace-picked { font-size:12px; color:var(--text-muted); }
.rt-trace-top { margin-top:8px; display:flex; flex-direction:column; gap:3px; }
.rt-top-row { display:flex; align-items:center; gap:8px; font-size:12px; }
.rt-score { margin-left:auto; font-family:var(--mono); color:var(--text-faint); }
.mgroups { display:flex; flex-direction:column; gap:18px; }
.mgroup { border:1px solid var(--hairline); border-radius:var(--radius); background:var(--surface); padding:12px 14px 14px; }
.mgroup-head { display:flex; align-items:center; gap:10px; padding-bottom:10px; margin-bottom:12px; border-bottom:1px solid var(--hairline); }
.mgroup-id { min-width:0; flex:1 1 auto; }
.mgroup-name { font-size:13.5px; font-weight:600; letter-spacing:-.01em; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.mgroup-count { font-family:var(--mono); font-size:11px; color:var(--text-faint); overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.mgroup-acts { display:flex; align-items:center; gap:6px; flex:0 0 auto; }
.mcards { display:grid; grid-template-columns:repeat(auto-fill,minmax(268px,1fr)); gap:12px; }
.mcard { border:1px solid var(--border); border-radius:var(--radius); background:var(--surface); padding:13px 14px;
  display:flex; flex-direction:column; gap:9px; box-shadow:var(--shadow-sm);
  transition:border-color var(--speed), box-shadow var(--speed), transform var(--speed); }
.mcard:hover { border-color:var(--border-strong); box-shadow:var(--shadow); }
.mcard.off { opacity:.6; }
.mcard-top { display:flex; align-items:flex-start; gap:10px; justify-content:space-between; }
.mcard-id { flex:1 1 auto; min-width:0; text-align:left; font-family:var(--mono,ui-monospace,monospace); font-size:12.5px;
  font-weight:600; color:var(--text); background:transparent; border:none; cursor:pointer; overflow-wrap:anywhere;
  line-height:1.35; padding:0; }
.mcard-id:hover { color:var(--accent-text); }
.mcard-meta { display:flex; align-items:center; gap:8px; justify-content:space-between; }
.mcard-svc { display:inline-flex; align-items:center; gap:7px; font-size:11.5px; color:var(--text-muted);
  background:transparent; border:none; cursor:pointer; padding:0; font-family:inherit; }
.mcard-svc:hover { color:var(--text); }
.mcard-tier { font-size:9px; font-weight:700; letter-spacing:.07em; text-transform:uppercase; color:var(--text-faint);
  border:1px solid var(--border); border-radius:var(--radius-pill); padding:1px 7px; }
.mcard-facts { display:flex; gap:12px; margin:0; flex-wrap:wrap; row-gap:6px; }
.mcard-facts > div { min-width:0; }
.mcard-facts dt { font-size:9.5px; font-weight:600; letter-spacing:.06em; text-transform:uppercase; color:var(--text-faint); }
.mcard-facts dd { margin:2px 0 0; font-size:12.5px; font-variant-numeric:tabular-nums; color:var(--text-muted); }
.mcard-facts dd.ok { color:var(--ok); }
.mcard-caps { display:flex; gap:5px; flex-wrap:wrap; }
.mcard-caps span { font-size:9px; font-weight:700; letter-spacing:.06em; color:var(--accent-text);
  background:var(--accent-soft); border-radius:var(--radius-pill); padding:2px 7px; }
.mcard-also { font-size:11px; color:var(--text-faint); overflow-wrap:anywhere; }

/* ---- Playground: a conversation, not a form ---- */
/* The composer sits at the bottom of the SCREEN, not at the bottom of a card
   the page has to scroll to reach: the chat column takes the viewport minus
   the header strip above it (phead + body padding), and the page's own bottom
   padding gives way so the column ends 16px above the fold, not 72. */
.body:has(.chat) { padding-bottom:16px; }
.chat { display:flex; flex-direction:column; gap:0; border:1px solid var(--border); border-radius:var(--radius-lg);
  background:var(--surface); box-shadow:var(--shadow-sm); overflow:hidden; position:relative;
  /* The thread scrolls, the page does not: a chat that pushes its own composer
     off the screen is a chat nobody uses twice. */
  height:calc(100dvh - 154px); min-height:400px; }
@media (max-width: 900px) { .chat { height:calc(100dvh - 196px); min-height:340px; } }
.chat-head { display:flex; align-items:center; gap:12px; padding:12px 16px; border-bottom:1px solid var(--hairline);
  flex-wrap:wrap; row-gap:10px; background:var(--surface-2); }
.chat-model { display:flex; align-items:center; gap:9px; flex:1 1 260px; min-width:0; }
.chat-model > span { font-size:10.5px; font-weight:600; letter-spacing:.07em; text-transform:uppercase; color:var(--text-faint); }
.chat-model input { flex:1 1 auto; min-width:0; font-family:var(--mono,ui-monospace,SFMono-Regular,Menlo,monospace); font-size:12.5px;
  background:var(--surface); border:1px solid var(--border); border-radius:var(--radius-sm); color:var(--text); padding:7px 10px; }
.chat-model input:focus { outline:none; border-color:var(--accent-border); box-shadow:var(--ring); }
.chat-opts { display:flex; gap:12px; align-items:flex-end; flex-wrap:wrap; padding:12px 16px; border-bottom:1px solid var(--hairline);
  background:var(--bg-sunken); }
.chat-opts textarea { min-height:52px; }
.chat-wrap { position:relative; flex:1 1 auto; display:flex; min-height:0; }
.chat-scroll { flex:1 1 auto; min-height:0; min-width:0; overflow-y:auto; overscroll-behavior:contain; padding:20px 16px 14px;
  display:flex; flex-direction:column; gap:16px; scroll-behavior:smooth; }
/* A short thread sticks to the bottom, above the composer, the way every chat
   app leaves it: the newest exchange is what is on screen, not a screenful of
   empty surface under a greeting. margin-top:auto does it without JS, and
   the moment the thread outgrows the box it scrolls normally. */
.chat-thread { margin-top:auto; display:flex; flex-direction:column; gap:16px; width:100%; }
/* The way back down when the reader has scrolled up into history. It appears
   only then (and counts replies that land meanwhile), because a button that
   is always there is furniture, not affordance. */
.chat-pill { position:absolute; left:50%; bottom:12px; transform:translate(-50%,6px); z-index:6;
  display:inline-flex; align-items:center; gap:6px; font:inherit; font-size:12px; font-weight:600; color:var(--text);
  background:var(--surface); border:1px solid var(--border-strong); border-radius:var(--radius-pill); padding:6px 13px;
  cursor:pointer; box-shadow:var(--shadow); opacity:0; pointer-events:none;
  transition:opacity var(--speed), transform var(--speed), background var(--speed); }
.chat-wrap.show-pill .chat-pill { opacity:1; pointer-events:auto; transform:translate(-50%,0); }
.chat-pill:hover { background:var(--surface-hover); }
.chat-pill:focus-visible { outline:none; box-shadow:var(--ring); }
.chat-pill svg { color:var(--accent-text); }
.chat-welcome { display:flex; flex-direction:column; align-items:center; justify-content:center; gap:10px; text-align:center;
  margin:auto; padding:28px 12px; max-width:640px; }
.chat-mark { width:44px; height:44px; border-radius:50%; display:flex; align-items:center; justify-content:center;
  background:var(--accent-soft); color:var(--accent-text); border:1px solid var(--accent-border); }
.chat-welcome h3 { font-size:17px; font-weight:600; letter-spacing:-.01em; }
.chat-welcome p { font-size:13px; color:var(--text-muted); }
.chat-suggests { display:flex; gap:8px; flex-wrap:wrap; justify-content:center; margin-top:6px; }
.chat-suggests button { font:inherit; font-size:12.5px; color:var(--text-muted); background:var(--surface-2);
  border:1px solid var(--border); border-radius:var(--radius-pill); padding:6px 13px; cursor:pointer;
  transition:color var(--speed), background var(--speed), border-color var(--speed); }
.chat-suggests button:hover { color:var(--text); border-color:var(--border-strong); background:var(--surface-hover); }
.msg { display:flex; gap:11px; align-items:flex-start; }
.msg-avatar { flex:0 0 26px; width:26px; height:26px; border-radius:50%; display:flex; align-items:center; justify-content:center;
  font-size:9.5px; font-weight:700; letter-spacing:.02em; background:var(--bg-sunken); color:var(--text-muted);
  border:1px solid var(--border); }
.msg.bot .msg-avatar { background:var(--accent-soft); color:var(--accent-text); border-color:var(--accent-border); }
.msg.err .msg-avatar { background:var(--danger-soft); color:var(--danger-text); border-color:var(--danger); }
.msg-body { flex:1 1 auto; min-width:0; display:flex; flex-direction:column; gap:5px; }
.msg-text { font-size:13.5px; line-height:1.65; white-space:pre-wrap; overflow-wrap:anywhere; color:var(--text); }
/* Yours on the right, theirs on the left plain: the arrangement every chat
   app uses, because the avatar column is what the eye scans to tell whose
   turn it is, and two left-aligned stacks read as one list. */
.msg.user { flex-direction:row-reverse; }
.msg.user .msg-body { flex:0 1 auto; max-width:82%; align-items:flex-end; }
.msg.user .msg-text { background:var(--bg-sunken); border:1px solid var(--border); border-radius:var(--radius);
  padding:9px 12px; align-self:flex-end; max-width:100%; }
.msg.user .msg-tools { justify-content:flex-end; }
.msg.err .msg-text { color:var(--danger-text); }
.msg-tools { display:flex; gap:6px; opacity:0; transition:opacity var(--speed); }
.msg:hover .msg-tools, .msg:focus-within .msg-tools { opacity:1; }
.ghost.tiny { padding:2px 8px; font-size:11px; border-color:transparent; }
.ghost.tiny:hover { border-color:var(--border); }
.chat-meta { font-size:11px; color:var(--text-faint); margin-top:4px; }
.chat-attempts { margin-top:7px; border:1px solid var(--border); border-radius:var(--radius-sm); overflow:hidden; }
.chat-attempts > div { display:grid; grid-template-columns:minmax(0,1fr) minmax(0,1.2fr) minmax(0,2fr); gap:10px;
  padding:6px 10px; font-size:11.5px; border-top:1px solid var(--hairline); }
.chat-attempts > div:first-child { border-top:none; }
.msg-text.typing { display:flex; gap:4px; align-items:center; height:22px; }
.msg-text.typing span { width:6px; height:6px; border-radius:50%; background:var(--text-faint); animation:tp 1.1s infinite ease-in-out; }
.msg-text.typing span:nth-child(2) { animation-delay:.15s; }
.msg-text.typing span:nth-child(3) { animation-delay:.3s; }
@keyframes tp { 0%,80%,100% { opacity:.25; transform:translateY(0); } 40% { opacity:1; transform:translateY(-3px); } }
.chat-composer { display:flex; gap:10px; align-items:flex-end; padding:12px 16px 6px; border-top:1px solid var(--hairline);
  background:var(--surface); }
.chat-composer textarea { flex:1 1 auto; min-height:44px; max-height:200px; resize:none !important; overflow-y:auto; line-height:1.55; font-family:var(--font);
  background:var(--surface-2); border:1px solid var(--border); border-radius:var(--radius); color:var(--text);
  padding:11px 13px; font-size:13.5px; }
.chat-composer textarea:focus { outline:none; border-color:var(--accent-border); box-shadow:var(--ring); }
.chat-composer .send { width:44px; height:44px; display:flex; align-items:center; justify-content:center; padding:0;
  border-radius:var(--radius); }
.chat-hint { font-size:11px; color:var(--text-faint); text-align:center; padding:0 16px 11px; }

/* ================= design refresh =================
   One pass over the whole shell so every tab reads the same: one radius
   scale, one control height, one header rhythm, and an active nav item that
   is a soft accent pill instead of a grey slab. Everything below overrides
   the earlier blocks by cascade, so no view markup had to change. */
:root { --radius-sm:8px; --radius:12px; --radius-lg:16px; --rail-width:236px; }

body { font-size:14px; line-height:1.5; }
.rail { border-right:1px solid var(--rail-hover); }
.brand { padding:20px 18px 16px; gap:1px; }
.brand-eyebrow { font-size:9.5px; letter-spacing:.22em; }
.brand-name { font-size:15px; font-weight:600; letter-spacing:-.01em; }
.nav { padding:8px 10px 12px; gap:2px; }
.nav button { height:36px; padding:0 12px; border-radius:10px; font-size:13px; gap:10px; }
.nav button.active { background:color-mix(in srgb, var(--rail-accent) 15%, transparent); color:var(--rail-text); font-weight:600; }
.nav button.active svg { color:var(--rail-accent); }
.nav .tally { font-size:10.5px; opacity:.8; }
.rail-foot { padding:14px 16px 16px; gap:10px; }
.rail-avatar { width:28px; height:28px; border-radius:9px; }
.ghost { border-radius:9px; padding:5px 11px; }

.phead { padding:28px 34px 22px; gap:24px; align-items:center; }
.phead h1 { font-size:22px; font-weight:650; letter-spacing:-.025em; }
.phead p { margin-top:5px; font-size:13px; line-height:1.6; }
.phead-side { gap:18px; }
.endpoint code { font-size:18px; }

.body { padding:22px 34px 48px; gap:18px; }

.panel { border-radius:var(--radius-lg); box-shadow:none; }
.panel-head { padding:17px 22px 12px; align-items:center; }
.panel-head h3 { font-size:15px; font-weight:600; letter-spacing:-.015em; }
.panel-pad { padding:18px 22px; }

button.primary, button.secondary, button.danger, .button.secondary { border-radius:9px; font-size:13px; font-weight:550; }
button.primary { padding:8px 15px; }
button.secondary, button.danger, .button.secondary { padding:7px 13px; }
input, select, textarea { border-radius:9px; font-size:13.5px; padding:9px 12px; }
label.field { gap:6px; }
.hint { line-height:1.55; }
.search { border-radius:10px; background:var(--surface); }

.row-head, .row { padding:12px 22px; }
.row-head { background:transparent; border-top:1px solid var(--border); }
.cell-name { font-size:13.5px; }
.mark { width:8px; height:8px; }

.act-stat { border-radius:var(--radius-lg); box-shadow:none; padding:14px 16px; }

/* ================= Playground: full-height modern chat view ================= */
.body:has(.chat) { padding:0; max-width:none; }
.chat { height:100dvh; min-height:460px; border:none; border-radius:0; box-shadow:none; background:var(--bg); }
@media (max-width: 900px) { .chat { height:calc(100dvh - 52px); min-height:360px; } }

.chat-notice { margin:12px 20px 0; max-width:780px; width:calc(100% - 40px); align-self:center; }

.chat-head {
  padding:11px 20px; border-bottom:1px solid var(--border); background:var(--bg);
  display:flex; align-items:center; justify-content:space-between; gap:12px; flex-wrap:nowrap;
}
.chat-model { flex:0 1 auto; display:flex; align-items:center; gap:8px; min-width:0; }
.chat-model-btn {
  flex:0 1 auto; padding:7px 12px; border-radius:999px; border:1px solid var(--border);
  background:var(--surface); font-size:13.5px; font-weight:600; gap:8px;
}
.chat-model-dot { width:8px; height:8px; border-radius:50%; background:var(--accent); flex:0 0 auto; box-shadow:0 0 0 3px var(--accent-soft); }
.chat-head-right { display:flex; align-items:center; gap:8px; flex:0 0 auto; }
.chat-ready {
  display:inline-flex; align-items:center; gap:6px; font-family:var(--mono); font-size:11px;
  color:var(--text-muted); padding:4px 10px; border-radius:999px; background:var(--surface); border:1px solid var(--border);
}
.chat-ready-dot { width:6px; height:6px; border-radius:50%; background:var(--text-faint); }
.chat-ready-dot.ok { background:var(--ok); }
.chat-new-btn { padding:6px 12px !important; font-size:12.5px !important; border-radius:999px !important; }
@media (max-width: 640px) { .chat-ready { display:none; } .chat-head { padding:10px 14px; } }

.chat-opts {
  max-width:820px; width:100%; margin:0 auto; padding:12px 20px;
  border-bottom:1px solid var(--border); background:var(--surface);
  border-radius:0 0 var(--radius) var(--radius);
}

.chat-scroll { padding:24px 20px 18px; }
.chat-thread { max-width:780px; width:100%; margin:auto auto 0; display:flex; flex-direction:column; gap:20px; }

.chat-welcome {
  max-width:680px; width:100%; margin:auto; padding:32px 16px;
  display:flex; flex-direction:column; align-items:center; text-align:center; gap:12px;
}
.chat-mark {
  width:52px; height:52px; border-radius:16px;
  background:linear-gradient(135deg, #6366f1 0%, #818cf8 100%);
  color:#fff; font-weight:800; font-size:24px; border:none;
  box-shadow:0 8px 24px rgba(99,102,241,.32);
}
.chat-welcome h3 { font-size:24px; font-weight:700; letter-spacing:-.025em; margin:4px 0 0; }
.chat-welcome p { font-size:14px; color:var(--text-muted); max-width:460px; margin:0; }

.chat-suggests {
  display:grid; grid-template-columns:repeat(2, minmax(0, 1fr)); gap:10px;
  width:100%; max-width:580px; margin-top:14px;
}
@media (max-width: 600px) { .chat-suggests { grid-template-columns:1fr; } }
.chat-suggests .chat-suggest-card {
  display:flex; flex-direction:column; align-items:flex-start; gap:3px; text-align:left;
  padding:13px 15px; border-radius:14px; background:var(--surface); border:1px solid var(--border);
  transition:border-color var(--speed), background var(--speed), transform var(--speed);
}
.chat-suggests .chat-suggest-card strong { font-size:12.5px; font-weight:600; color:var(--text); }
.chat-suggests .chat-suggest-card span { font-size:12px; color:var(--text-muted); line-height:1.4; }
.chat-suggests .chat-suggest-card:hover { border-color:var(--accent-border); background:var(--surface-hover); transform:translateY(-1px); }

.msg { gap:12px; }
.msg.user .msg-avatar { display:none; }
.msg.user .msg-body { max-width:78%; }
.msg.user .msg-text {
  background:var(--accent-soft); border:1px solid var(--accent-border); color:var(--text);
  border-radius:18px 18px 4px 18px; padding:10px 15px; font-size:14.5px; line-height:1.55;
}
.msg.bot .msg-avatar {
  flex:0 0 28px; width:28px; height:28px; border-radius:9px;
  background:linear-gradient(135deg, #6366f1 0%, #818cf8 100%); color:#fff; border:none;
}
.msg.bot .msg-text { font-size:14.5px; line-height:1.7; padding-top:2px; }
.msg.err .msg-avatar { background:var(--danger-soft); color:var(--danger-text); border:1px solid var(--danger); }

.chat-composer-wrap {
  padding:10px 20px 14px; background:linear-gradient(to top, var(--bg) 78%, transparent);
  display:flex; flex-direction:column; align-items:center; gap:7px;
}
.chat-composer {
  width:100%; max-width:780px; padding:7px 7px 7px 16px; border-top:none;
  border:1px solid var(--border-strong); border-radius:22px; background:var(--surface);
  box-shadow:0 6px 24px rgba(0,0,0,.22); align-items:flex-end; gap:8px;
  transition:border-color var(--speed), box-shadow var(--speed);
}
.chat-composer:focus-within { border-color:var(--accent-border); box-shadow:0 0 0 3px rgba(129,140,248,.18), 0 8px 28px rgba(0,0,0,.28); }
.chat-composer textarea {
  background:transparent; border:none; box-shadow:none !important; border-radius:0;
  padding:9px 4px; min-height:38px; font-size:14.5px; line-height:1.5;
}
.chat-composer .send {
  width:38px; height:38px; flex:0 0 38px; border-radius:50%;
  background:var(--accent); color:var(--on-accent);
}
.chat-composer .send:hover:not(:disabled) { background:var(--accent-hover); }
.chat-hint { padding:0; margin:0; font-size:11px; color:var(--text-faint); }

/* ---- Compact reply footer, collapsed Trace, and live Thinking card ---- */
.msg-answer { white-space:pre-wrap; overflow-wrap:anywhere; }
.msg-answer.md { white-space:normal; }
.md-p { margin:0 0 10px; line-height:1.68; }
.md-p:last-child { margin-bottom:0; }
.md-h { margin:14px 0 6px; font-weight:650; letter-spacing:-.015em; color:var(--text); }
.md-h:first-child { margin-top:0; }
.md-list { margin:4px 0 10px 18px; padding:0; display:flex; flex-direction:column; gap:4px; }
.md-inline {
  font-family:var(--mono); font-size:12.5px; padding:1.5px 5.5px;
  border-radius:6px; background:var(--surface-2); border:1px solid var(--border); color:var(--accent-text);
}
.md-code {
  margin:10px 0 12px; border:1px solid var(--border-strong); border-radius:12px;
  background:#0a0b0e; overflow:hidden; box-shadow:0 2px 10px rgba(0,0,0,.22);
}
:root[data-theme="light"] .md-code { background:#0f172a; border-color:#1e293b; }
.md-code-head {
  display:flex; align-items:center; justify-content:space-between; gap:8px;
  padding:6px 12px; background:rgba(255,255,255,.04); border-bottom:1px solid rgba(255,255,255,.08);
}
.md-lang {
  font-family:var(--mono); font-size:11px; font-weight:600; letter-spacing:.03em;
  color:#9aa3b2; text-transform:lowercase;
}
.md-copy {
  background:transparent; border:1px solid rgba(255,255,255,.14); color:#cbd5e1;
  font-family:var(--mono); font-size:10.5px; padding:2px 8px; border-radius:6px;
  cursor:pointer; transition:background var(--speed), color var(--speed), border-color var(--speed);
}
.md-copy:hover { background:rgba(255,255,255,.1); color:#fff; border-color:rgba(255,255,255,.28); }
.md-code pre {
  margin:0; padding:12px 14px; overflow-x:auto; font-family:var(--mono);
  font-size:13px; line-height:1.6; color:#e5e7eb; white-space:pre;
}
.md-code code { font-family:inherit; background:none; border:none; padding:0; color:inherit; }
.stream-cursor {
  display:inline-block; width:7px; height:15px; margin-left:2px; vertical-align:-2px;
  border-radius:2px; background:var(--accent); animation:blink 1s steps(1) infinite;
}
@keyframes blink { 0%,49% { opacity:1; } 50%,100% { opacity:0; } }

.msg-think {
  margin:0 0 10px; border:1px solid var(--border); border-radius:12px;
  background:var(--surface); overflow:hidden;
}
.msg-think.live { border-color:var(--accent-border); background:var(--accent-soft); }
.msg-think summary {
  list-style:none; cursor:pointer; padding:7px 12px; display:flex; align-items:center; gap:8px;
  font-size:12.5px; font-weight:600; color:var(--text-muted); user-select:none;
}
.msg-think summary::-webkit-details-marker { display:none; }
.msg-think summary::after { content:"▸"; margin-left:auto; font-size:11px; opacity:.6; transition:transform var(--speed); }
.msg-think[open] summary::after { transform:rotate(90deg); }
.msg-think.live summary { color:var(--accent-text); }
.think-dot {
  width:7px; height:7px; border-radius:50%; background:var(--accent); flex:0 0 7px;
  animation:tpulse 1.2s infinite ease-in-out;
}
@keyframes tpulse { 0%,100% { opacity:1; transform:scale(1); } 50% { opacity:.35; transform:scale(.75); } }
.think-meta { font-family:var(--mono); font-size:11px; font-weight:400; color:var(--text-faint); margin-left:4px; }
.msg-think-body {
  padding:2px 12px 11px; font-size:12.5px; line-height:1.55; color:var(--text-muted);
  white-space:pre-wrap; overflow-wrap:anywhere; max-height:240px; overflow-y:auto;
  border-top:1px solid var(--hairline);
}

.msg-footer {
  display:flex; flex-direction:column; gap:5px; margin-top:6px;
}
.msg-meta-bar {
  display:flex; flex-wrap:wrap; align-items:center; gap:5px;
  font-family:var(--mono); font-size:11px; color:var(--text-faint); line-height:1.4;
}
.mc { white-space:nowrap; }
.mc-model { color:var(--text-muted); font-weight:500; }
.mc-warn { color:var(--warn); }
.mc-sep { opacity:.45; }

.msg-trace { width:100%; }
.msg-trace > summary {
  list-style:none; cursor:pointer; display:inline-flex; align-items:center; gap:5px;
  font-family:var(--mono); font-size:10.5px; color:var(--text-faint);
  padding:2px 8px; border-radius:999px; border:1px solid var(--border); background:var(--surface);
  user-select:none; transition:color var(--speed), border-color var(--speed);
}
.msg-trace > summary::-webkit-details-marker { display:none; }
.msg-trace > summary:hover { color:var(--text); border-color:var(--border-strong); }
.msg-trace[open] > summary { color:var(--accent-text); border-color:var(--accent-border); background:var(--accent-soft); }

.trace-attempts {
  margin-top:6px; border:1px solid var(--border); border-radius:10px;
  background:var(--surface); overflow:hidden;
}
.trace-row {
  display:flex; flex-wrap:wrap; align-items:center; gap:8px;
  padding:6px 10px; font-size:11.5px; border-top:1px solid var(--hairline);
}
.trace-row:first-child { border-top:none; }
.trace-dot { width:6px; height:6px; border-radius:50%; flex:0 0 6px; background:var(--danger); }
.trace-row.ok .trace-dot { background:var(--ok); }
.trace-reason { color:var(--text-faint); font-size:11px; margin-left:auto; }
@media (max-width: 600px) { .trace-reason { margin-left:0; width:100%; } }

.trace-sse { margin-top:6px; }
.trace-sse > summary { cursor:pointer; font-family:var(--mono); font-size:10.5px; color:var(--text-faint); padding:2px 4px; }
.trace-sse pre {
  margin:4px 0 0; padding:8px 10px; border-radius:8px; background:var(--bg-sunken);
  border:1px solid var(--border); font-family:var(--mono); font-size:10.5px; line-height:1.45;
  max-height:200px; overflow:auto; white-space:pre-wrap; overflow-wrap:anywhere; color:var(--text-muted);
}

.msg-tools { margin-top:2px; gap:4px; }

/* ================= Services / Providers: responsive polish ================= */
.svc {
  border-radius:14px; margin-bottom:10px;
  border:1px solid var(--border); background:var(--surface);
  transition:border-color var(--speed), box-shadow var(--speed);
}
.svc:hover { border-color:var(--border-strong); }
.svc.open { border-color:var(--accent-border); box-shadow:0 6px 20px rgba(0,0,0,.18); }

.svc-head { padding:14px 16px 12px 12px; gap:12px; align-items:center; }
.svc-name { display:flex; align-items:center; gap:7px; flex-wrap:wrap; white-space:normal; font-size:14.5px; }
.svc-tag { margin-left:0; background:var(--surface-2); border-color:var(--border); }
.svc-url { font-size:11.5px; max-width:100%; }

.svc-strip {
  padding:9px 16px 9px 16px; gap:8px 12px;
  background:var(--surface-2); border-top:1px solid var(--hairline);
}
.svc-facts { gap:6px; align-items:center; }
.svc-fact {
  padding:2px 8px; border-radius:999px; background:var(--surface);
  border:1px solid var(--border); font-size:11.5px; line-height:1.4;
}
.svc-fact + .svc-fact::before { content:none; margin:0; }
.svc-fact.warn { border-color:color-mix(in srgb, var(--warn) 35%, transparent); background:var(--warn-soft); }
.svc-fact.bad { border-color:color-mix(in srgb, var(--danger) 35%, transparent); background:var(--danger-soft); }

.svc-err {
  margin-left:0; padding:2px 8px; border-radius:8px; max-width:100%;
  background:var(--warn-soft); color:var(--warn); font-size:11px;
  border:1px solid color-mix(in srgb, var(--warn) 30%, transparent);
}
.svc-actions { gap:6px; flex-wrap:wrap; }
.svc-act {
  height:30px; padding:0 10px; border-radius:8px;
  border:1px solid var(--border); background:var(--surface); font-size:12px;
}
.svc-act:hover { background:var(--surface-hover); border-color:var(--border-strong); }
.svc-act.del:hover { border-color:color-mix(in srgb, var(--danger) 40%, transparent); }

@media (max-width: 900px) {
  .phead { padding:20px 18px 16px; flex-direction:column; align-items:stretch; gap:14px; }
  .phead-side { justify-content:flex-start; flex-wrap:wrap; gap:10px; }
  .body { padding:16px 18px 36px; gap:14px; }
  .svc-strip { padding:10px 14px; }
  .svc-body { padding:14px; gap:14px; }
}

@media (max-width: 640px) {
  .phead { padding:16px 14px 14px; }
  .phead h1 { font-size:20px; }
  .body { padding:12px 12px 32px; gap:12px; }

  .toolbar, .filters, .row-form { flex-wrap:wrap; gap:8px; }
  .search { width:100%; min-width:0; }

  .svc { border-radius:12px; }
  .svc-head {
    display:grid; grid-template-columns:24px 34px minmax(0, 1fr) auto;
    gap:10px; padding:12px 12px 10px 10px; align-items:center;
  }
  .avatar { width:34px; height:34px; font-size:12px; border-radius:9px; }
  .svc-id { min-width:0; }
  .svc-url { white-space:normal; word-break:break-all; font-size:11px; }
  .svc-right { flex-direction:column; align-items:flex-end; gap:6px; }
  .svc-state { font-size:11px; }

  .svc-strip { flex-direction:column; align-items:stretch; gap:9px; padding:10px 12px; }
  .svc-facts { width:100%; gap:5px; }
  .svc-err { width:100%; white-space:normal; word-break:break-word; }
  .svc-actions { width:100%; margin-left:0; display:grid; grid-template-columns:repeat(auto-fit, minmax(84px, 1fr)); gap:6px; }
  .svc-act { width:100%; justify-content:center; height:34px; font-size:12.5px; }

  .svc-body { padding:12px; overflow-x:auto; }
  .svc-body table { min-width:480px; }
}

.chip-toggle {
  cursor:pointer; font:inherit; font-family:var(--mono); font-size:11.5px;
  display:inline-flex; align-items:center; gap:6px;
  border:1px solid var(--border); background:var(--surface); color:var(--text);
  transition:border-color var(--speed), background var(--speed), opacity var(--speed);
}
.chip-toggle:hover { border-color:var(--accent-border); background:var(--surface-hover); }
.chip-toggle .chip-dot { width:6px; height:6px; border-radius:50%; background:var(--ok); flex:0 0 6px; }
.chip-toggle.off { opacity:.52; text-decoration:line-through; }
.chip-toggle.off .chip-dot { background:var(--text-faint); }

.keypool-head { display:flex; align-items:center; justify-content:space-between; gap:10px; flex-wrap:wrap; }
.keytest {
  font-family:var(--mono); font-size:10.5px; font-weight:600;
  padding:1px 6px; border-radius:999px; white-space:nowrap;
}
.keytest.pending { color:var(--text-muted); background:var(--surface-2); border:1px solid var(--border); }
.keytest.ok { color:var(--ok); background:var(--ok-soft); border:1px solid color-mix(in srgb, var(--ok) 35%, transparent); }
.keytest.warn { color:var(--warn); background:var(--warn-soft); border:1px solid color-mix(in srgb, var(--warn) 35%, transparent); }
.keytest.bad { color:var(--danger-text); background:var(--danger-soft); border:1px solid color-mix(in srgb, var(--danger) 35%, transparent); }
.keytest-btn { color:var(--accent-text); }
.keytest-btn:disabled { opacity:.5; cursor:wait; }
.status-banner { border-radius:var(--radius-lg); }
.chip, .quota-badge, .act-chip { border-radius:8px; }
.chip { padding:5px 10px; }

.switch { width:40px; height:22px; }
.switch::after { width:17px; height:17px; }
.switch[aria-checked="true"]::after { transform:translateX(18px); }

/* The Router tab: policies are ordered rows, weight shown by rank. */
.grid-2 { display:grid; grid-template-columns:minmax(0,1.15fr) minmax(0,1fr); gap:18px; align-items:start; }
.page-head { margin:0 0 18px; }
.page-head h2 { margin:0; font-size:21px; font-weight:650; letter-spacing:-.025em; }
.page-head .sub { margin:6px 0 0; font-size:13px; color:var(--text-muted); }
@media (max-width:1100px) { .grid-2 { grid-template-columns:1fr; } }

/* Playground reply stats: one labelled chip per number so "23,339 ms · 663 in
   · 74 out · failover 8" reads as time / tokens / attempts instead of a
   run-on string. */
.msg-stats { display:flex; flex-wrap:wrap; gap:6px; margin-top:10px; padding-top:10px; border-top:1px solid var(--hairline); }
.msg-stat { display:flex; flex-direction:column; gap:1px; padding:6px 10px; border-radius:9px; background:var(--surface-2);
  border:1px solid var(--hairline); min-width:0; }
.msg-stat em { font-style:normal; font-family:var(--mono); font-size:9px; letter-spacing:.12em; text-transform:uppercase; color:var(--text-faint); }
.msg-stat b { font-weight:500; font-family:var(--mono); font-size:11.5px; color:var(--text); overflow-wrap:anywhere; }
.msg-reason summary { font-family:var(--mono); font-size:11px; letter-spacing:.02em; }

.chat-attempts > div.att-ok { background:color-mix(in srgb, var(--ok) 8%, transparent); }
.msg-sse pre { margin:6px 0 0; padding:10px 12px; border-radius:9px; background:var(--surface-2); border:1px solid var(--hairline);
  font-family:var(--mono); font-size:11px; line-height:1.5; max-height:220px; overflow:auto; white-space:pre-wrap; word-break:break-all; color:var(--text-muted); }
.msg-sse summary { font-family:var(--mono); font-size:11px; }
`;
