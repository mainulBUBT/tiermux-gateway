// The public site: landing, pricing, docs, the model catalogue, signup,
// sign-in and the account page.
//
// Same constraint as the admin panel -- no framework, no build step, one string
// per page -- because the Workers target has no asset pipeline and the Docker
// target should stay a single `npm ci`. What differs is the audience: these
// pages face the people holding the keys, not the person paying the bills.
//
// The design is deliberately quiet: warm paper, near-black ink, hairline rules,
// one green used for state and nothing else, a serif for headlines and a system
// sans for everything that is read rather than admired. No web fonts and no
// external assets -- this gateway is self-hosted, and a landing page that phones
// Google to render an adjective is a bad first impression.
import { compact, priceLabel } from '../plans.js';

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

const CSS = `
*,*::before,*::after{box-sizing:border-box}
:root{
  --bg:#fbfaf8;--bg2:#f4f2ed;--card:#ffffff;
  --ink:#141518;--ink2:#43464e;--ink3:#71757e;--ink4:#9aa0a8;
  --line:#e6e2db;--line2:#d5d0c6;
  --accent:#0d6b52;--accent2:#0a5342;--accent-soft:#eaf4ef;--accent-line:#c3ddcf;
  --ok:#0d6b52;--warn:#96631a;--danger:#b4362f;
  --code:#15171b;--code2:#1b1e23;--code-line:#2a2e35;--code-ink:#e9e8e4;--code-dim:#8d939d;
  --band:#15171b;--band-ink:#f6f4ef;--band-mute:#b4b9c2;--band-line:#3a3f48;
  --sans:-apple-system,BlinkMacSystemFont,"Segoe UI",Inter,Roboto,Helvetica,Arial,sans-serif;
  --serif:ui-serif,"Iowan Old Style","Palatino Linotype",Palatino,Georgia,"Times New Roman",serif;
  --mono:ui-monospace,SFMono-Regular,"SF Mono",Menlo,Consolas,monospace;
  --r:14px;--r-s:10px;
  color-scheme:light;
}
@media (prefers-color-scheme:dark){
  :root{
    --bg:#111215;--bg2:#16181c;--card:#1a1c21;
    --ink:#f1efea;--ink2:#c2c5cb;--ink3:#8f939c;--ink4:#6b707a;
    --line:#26292f;--line2:#343840;
    --accent:#5cc9a0;--accent2:#7bd8b4;--accent-soft:#142620;--accent-line:#245040;
    --ok:#5cc9a0;--warn:#d8a34a;--danger:#e0786f;
    --band:#0a0b0d;--band-ink:#f1efea;--band-mute:#9aa0aa;--band-line:#343840;
    color-scheme:dark;
  }
}
html{-webkit-text-size-adjust:100%;scroll-behavior:smooth;scroll-padding-top:88px}
body{margin:0;background:var(--bg);color:var(--ink);font-family:var(--sans);font-size:16px;line-height:1.65;
  -webkit-font-smoothing:antialiased;-moz-osx-font-smoothing:grayscale}
::selection{background:var(--accent-soft);color:var(--accent2)}
a{color:var(--ink);text-decoration:none;text-underline-offset:3px}
a:hover{color:var(--accent)}
p a,li a,td a,.doc a{color:var(--accent);text-decoration:underline;text-decoration-color:var(--accent-line)}
p a:hover,li a:hover,td a:hover,.doc a:hover{text-decoration-color:var(--accent)}
code,kbd,pre{font-family:var(--mono)}
:focus-visible{outline:2px solid var(--accent);outline-offset:3px;border-radius:6px}
::-webkit-scrollbar{width:11px;height:11px}
::-webkit-scrollbar-thumb{background:var(--line2);border-radius:99px;border:3px solid var(--bg)}
::-webkit-scrollbar-track{background:transparent}
img,svg{max-width:100%}
h1,h2,h3,h4{font-family:var(--serif);font-weight:600;letter-spacing:-.02em;color:var(--ink);margin:0;text-wrap:balance}
.wrap{max-width:1120px;margin:0 auto;padding:0 28px}
.wrap.narrow{max-width:840px}
/* A grid child defaults to min-width:auto, which is its content's min-content
   width: one long line in a <pre> then holds its column -- and the page --
   wider than the phone. Zero lets the column shrink and the term scroll. */
.hero-grid>*,.split>*,.doc-layout>*,.acct>*,.flow>*,.cards>*{min-width:0}
@media(max-width:520px){.wrap{padding:0 18px}}
.band{background:var(--bg2);border-top:1px solid var(--line);border-bottom:1px solid var(--line)}
section.block{padding:84px 0}
@media(max-width:720px){section.block{padding:60px 0}}

/* ── type ── */
.kicker{display:inline-flex;align-items:center;gap:9px;font-family:var(--mono);font-size:11px;font-weight:600;
  letter-spacing:.16em;text-transform:uppercase;color:var(--accent)}
.kicker::before{content:"";width:18px;height:1px;background:var(--accent-line);display:block}
h1.big{font-size:clamp(38px,6vw,60px);line-height:1.05;letter-spacing:-.03em;margin:18px 0 0}
h1.big em,h2.sec em{font-style:italic;color:var(--accent)}
h2.sec{font-size:clamp(27px,3.6vw,37px);line-height:1.14;letter-spacing:-.025em;margin:16px 0 0;max-width:22em}
p.sec{color:var(--ink2);font-size:16.5px;line-height:1.72;margin:16px 0 0;max-width:46em}
.head-c{text-align:center;display:flex;flex-direction:column;align-items:center}
.head-c h2.sec,.head-c p.sec{margin-left:auto;margin-right:auto}
.sub{color:var(--ink3);font-size:15.5px}

/* ── chrome ── */
header.site{position:sticky;top:0;z-index:30;background:color-mix(in srgb,var(--bg) 88%,transparent);
  backdrop-filter:blur(14px) saturate(1.08);border-bottom:1px solid var(--line)}
header.site .wrap{display:flex;align-items:center;gap:26px;height:64px}
.brand{display:flex;align-items:center;gap:10px;font-family:var(--sans);font-weight:640;letter-spacing:-.02em;
  color:var(--ink);font-size:15.5px}
.brand:hover{color:var(--ink)}
.brand .mark{width:27px;height:27px;border-radius:8px;background:var(--ink);color:var(--bg);
  display:grid;place-items:center;font-family:var(--serif);font-weight:600;font-size:15px;line-height:1;padding-bottom:1px}
nav.top{display:flex;gap:2px;margin-left:auto;align-items:center;font-size:14.5px}
nav.top a{color:var(--ink3);padding:8px 11px;border-radius:8px;font-weight:450}
nav.top a:hover{color:var(--ink);background:color-mix(in srgb,var(--ink) 5%,transparent)}
nav.top a.on{color:var(--ink);font-weight:560}
nav.top .btn{margin-left:14px}
nav.top .btn.ghost:hover{background:color-mix(in srgb,var(--ink) 5%,transparent)}
@media(max-width:860px){nav.top a.hide-sm{display:none}}
@media(max-width:560px){header.site .wrap{gap:10px}
  .brand{font-size:14.5px;white-space:nowrap}
  .brand .mark{width:24px;height:24px;font-size:13px}
  nav.top{gap:0}nav.top a{padding:8px 8px;font-size:13.5px}
  nav.top .btn{margin-left:6px;padding:8px 11px;font-size:13px}}
/* Under 420 the brand and the nav cannot share one row: the nav drops to a
   second line, right-aligned, rather than pushing the page wider. */
@media(max-width:420px){header.site .wrap{flex-wrap:wrap;height:auto;padding-top:9px;padding-bottom:11px;row-gap:4px}}

/* ── buttons ── */
.btn{display:inline-flex;align-items:center;justify-content:center;gap:9px;border:1px solid transparent;
  border-radius:9px;padding:11px 18px;font-family:var(--sans);font-size:14.5px;font-weight:560;line-height:1.2;
  letter-spacing:-.005em;cursor:pointer;text-decoration:none;white-space:nowrap;
  transition:background .16s,border-color .16s,color .16s,box-shadow .16s,transform .16s}
.btn:hover{text-decoration:none;transform:translateY(-1px)}
.btn.primary{background:var(--ink);color:var(--bg)}
.btn.primary:hover{background:var(--accent2);color:#fff}
.btn.secondary{background:var(--card);border-color:var(--line2);color:var(--ink)}
.btn.secondary:hover{border-color:var(--ink4);color:var(--ink)}
.btn.ghost{background:transparent;border-color:transparent;color:var(--ink2)}
.btn.ghost:hover{color:var(--ink);background:color-mix(in srgb,var(--ink) 5%,transparent)}
.btn.small{padding:7px 13px;font-size:13px;border-radius:8px}
.btn.wide{width:100%}
.btn.danger{background:transparent;border-color:color-mix(in srgb,var(--danger) 40%,var(--line2));color:var(--danger)}
.btn .ar{display:inline-block;transition:transform .16s}
.btn:hover .ar{transform:translateX(2px)}

/* ── hero ── */
.hero{padding:70px 0 16px}
.hero-grid{display:grid;grid-template-columns:1.02fr .98fr;gap:56px;align-items:center;padding:16px 0 24px}
@media(max-width:980px){.hero-grid{grid-template-columns:1fr;gap:40px}}
.badge{display:inline-flex;align-items:center;gap:8px;padding:5px 13px 5px 10px;border-radius:999px;
  background:var(--accent-soft);border:1px solid var(--accent-line);color:var(--accent2);
  font-size:12.5px;font-weight:500;letter-spacing:-.005em}
.badge i{width:6px;height:6px;border-radius:50%;background:var(--accent);display:block;flex:0 0 6px}
.hero p.lede{max-width:34em;margin:22px 0 0;color:var(--ink2);font-size:17.5px;line-height:1.66}
.cta{display:flex;gap:11px;flex-wrap:wrap;margin-top:30px;align-items:center}
.hint{margin-top:15px;color:var(--ink4);font-size:13.5px}
.meta{display:flex;gap:40px;flex-wrap:wrap;margin-top:32px;padding-top:26px;border-top:1px solid var(--line)}
.meta div b{display:block;font-family:var(--serif);font-size:24px;font-weight:600;letter-spacing:-.02em;line-height:1.15}
.meta div span{display:block;margin-top:4px;font-family:var(--mono);font-size:10.5px;font-weight:600;
  letter-spacing:.13em;text-transform:uppercase;color:var(--ink4)}
@media(max-width:520px){.meta{gap:24px}}

/* ── terminal / code ── */
.term{background:var(--code);border:1px solid var(--code-line);border-radius:var(--r);overflow:hidden;
  min-width:0;max-width:100%;box-shadow:0 26px 60px -36px rgba(15,20,25,.55)}
.term .bar{display:flex;align-items:center;gap:7px;padding:11px 14px;border-bottom:1px solid var(--code-line);background:var(--code2)}
.term .bar i{width:9px;height:9px;border-radius:50%;display:block;background:#4c525c}
.term .bar i:nth-child(1){background:#d9655f}.term .bar i:nth-child(2){background:#d3a041}.term .bar i:nth-child(3){background:#4fae74}
.term .bar span{margin-left:8px;color:var(--code-dim);font-family:var(--mono);font-size:11.5px;letter-spacing:.02em;
  overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.term pre{margin:0;padding:18px 19px;overflow:auto;font-size:12.6px;line-height:1.78;color:var(--code-ink);
  font-family:var(--mono);white-space:pre;tab-size:2}
.term pre .k{color:#8fd3b6}.term pre .s{color:#d9c58e}.term pre .c{color:var(--code-dim)}
@media (prefers-color-scheme:dark){.term pre .k{color:#79dcb5}.term pre .s{color:#e2cd95}}
.term.flat{box-shadow:none}

/* ── cards ── */
.cards{display:grid;grid-template-columns:repeat(3,1fr);gap:18px;margin-top:38px}
.cards.two{grid-template-columns:repeat(2,1fr)}
.cards.four{grid-template-columns:repeat(4,1fr)}
@media(max-width:920px){.cards,.cards.four{grid-template-columns:repeat(2,1fr)}}
@media(max-width:640px){.cards,.cards.two,.cards.four{grid-template-columns:1fr}}
.card{background:var(--card);border:1px solid var(--line);border-radius:var(--r);padding:26px 25px 24px;
  transition:border-color .18s,box-shadow .18s,transform .18s}
.card:hover{border-color:var(--line2);box-shadow:0 14px 34px -26px rgba(20,22,26,.4);transform:translateY(-2px)}
.card h3{font-size:17.5px;line-height:1.35;margin:0 0 8px;letter-spacing:-.015em}
.card p{margin:0;color:var(--ink2);font-size:14.8px;line-height:1.68}
.card p code{font-size:12.6px;background:var(--bg2);border:1px solid var(--line);border-radius:6px;padding:1px 5px;color:var(--ink)}
.card .ico{width:38px;height:38px;border-radius:10px;display:grid;place-items:center;margin-bottom:16px;
  background:var(--accent-soft);color:var(--accent);border:1px solid var(--accent-line)}
a.card{display:block;color:inherit}
a.card:hover{color:inherit}
a.card h3{display:flex;align-items:center;justify-content:space-between;gap:10px}
a.card h3::after{content:"→";font-family:var(--sans);color:var(--ink4);font-size:15px;transition:transform .18s,color .18s}
a.card:hover h3::after{transform:translateX(3px);color:var(--accent)}

/* ── steps ── */
.steps{display:flex;flex-direction:column;gap:16px}
.step{display:flex;gap:17px;align-items:flex-start;background:var(--card);border:1px solid var(--line);
  border-radius:12px;padding:20px 22px;transition:border-color .18s,box-shadow .18s}
.step:hover{border-color:var(--line2);box-shadow:0 10px 26px -22px rgba(20,22,26,.4)}
.step .n{font-family:var(--mono);font-size:11.5px;font-weight:600;letter-spacing:.06em;color:var(--accent);
  background:var(--accent-soft);border-radius:7px;padding:5px 9px;flex:0 0 auto;margin-top:2px}
.step h3{font-family:var(--sans);font-size:16px;font-weight:600;letter-spacing:-.012em;margin:0 0 4px}
.step p{margin:0;color:var(--ink2);font-size:14.5px;line-height:1.6}
.split{display:grid;grid-template-columns:1fr 1fr;gap:48px;align-items:start;margin-top:44px}
@media(max-width:920px){.split{grid-template-columns:1fr;gap:30px}}

/* ── routing diagram ── */
.diagram{margin-top:44px;background:var(--card);border:1px solid var(--line);border-radius:18px;padding:32px 30px 30px}
.dlabel{font-family:var(--mono);font-size:10px;font-weight:600;letter-spacing:.16em;text-transform:uppercase;
  color:var(--ink4);text-align:center;margin:0 0 13px}
.drow{display:flex;gap:10px;justify-content:center;flex-wrap:wrap}
.dpill{display:inline-flex;align-items:center;gap:8px;background:var(--bg);border:1px solid var(--line2);
  border-radius:10px;padding:9px 14px;font-size:13.5px;font-weight:520;color:var(--ink2);letter-spacing:-.005em}
.dpill small{font-family:var(--mono);font-size:10.4px;color:var(--ink4);letter-spacing:.03em}
.dlink{position:relative;height:56px;display:grid;place-items:center}
.dlink::before{content:"";position:absolute;top:0;bottom:0;width:1px;
  background-image:linear-gradient(var(--line2) 55%,transparent 0);background-size:1px 8px;background-repeat:repeat-y}
.dlink span{position:relative;background:var(--card);border:1px solid var(--line);border-radius:999px;
  padding:3px 11px;font-family:var(--mono);font-size:10.4px;letter-spacing:.09em;text-transform:uppercase;color:var(--ink3)}
.dhub{position:relative;background:linear-gradient(180deg,var(--accent-soft),var(--card) 64%);
  border:1px solid var(--accent-line);border-radius:14px;padding:18px 22px;
  display:flex;align-items:center;justify-content:space-between;gap:16px;flex-wrap:wrap}
.dhub h3{font-size:17px;letter-spacing:-.02em}
.dhub p{margin:3px 0 0;color:var(--ink3);font-size:12.8px;font-family:var(--mono)}
.dhub .tag{font-family:var(--mono);font-size:10.4px;letter-spacing:.09em;text-transform:uppercase;
  color:var(--accent);border:1px solid var(--accent-line);background:var(--card);border-radius:999px;padding:4px 11px}
@media(max-width:560px){.diagram{padding:24px 18px}.dpill{font-size:12.5px;padding:8px 11px}}

/* ── chips ── */
.chips{display:flex;gap:7px;flex-wrap:wrap;margin-top:16px}
.chip{font-family:var(--mono);font-size:11.8px;color:var(--ink2);border:1px solid var(--line2);background:var(--bg2);
  border-radius:7px;padding:5px 10px;letter-spacing:-.01em}

/* ── stats band ── */
.stats{display:grid;grid-template-columns:repeat(4,1fr);background:var(--line);border:1px solid var(--line);
  border-radius:16px;overflow:hidden;gap:1px;margin-top:44px}
.stats div{background:var(--card);padding:26px 20px;text-align:center}
.stats b{display:block;font-family:var(--serif);font-size:29px;font-weight:600;letter-spacing:-.025em;line-height:1.1;
  font-variant-numeric:tabular-nums}
.stats span{display:block;color:var(--ink4);font-family:var(--mono);font-size:10.5px;font-weight:600;margin-top:7px;
  letter-spacing:.13em;text-transform:uppercase}
@media(max-width:700px){.stats{grid-template-columns:repeat(2,1fr)}}

/* ── faq ── */
.faq{margin-top:36px;border-top:1px solid var(--line)}
.faq details{border-bottom:1px solid var(--line)}
.faq summary{list-style:none;cursor:pointer;padding:22px 40px 22px 2px;position:relative;
  font-family:var(--sans);font-size:16.5px;font-weight:560;letter-spacing:-.012em;color:var(--ink)}
.faq summary::-webkit-details-marker{display:none}
.faq summary:hover{color:var(--accent)}
.faq summary::after{content:"";position:absolute;right:6px;top:50%;width:9px;height:9px;margin-top:-6px;
  border-right:1.6px solid var(--ink4);border-bottom:1.6px solid var(--ink4);transform:rotate(45deg);
  transition:transform .2s,border-color .2s}
.faq details[open] summary::after{transform:rotate(-135deg);margin-top:-2px;border-color:var(--accent)}
.faq .a{padding:0 40px 24px 2px;color:var(--ink2);font-size:15.2px;line-height:1.72;max-width:44em}
.faq .a p{margin:0 0 10px}
.faq .a p:last-child{margin:0}

/* ── closing band ── */
.cta-band{background:var(--band);color:var(--band-ink);padding:88px 0}
.cta-band .wrap{max-width:720px;text-align:center}
.cta-band h2{color:var(--band-ink);font-size:clamp(26px,3.4vw,37px);letter-spacing:-.025em;margin:0;text-wrap:balance}
.cta-band p{color:var(--band-mute);margin:14px 0 0;font-size:16.5px;line-height:1.7}
.cta-band .cta{justify-content:center;margin-top:28px}
.cta-band .btn.primary{background:var(--band-ink);color:var(--band)}
.cta-band .btn.primary:hover{background:var(--accent);color:#fff}
.cta-band .btn.secondary{background:transparent;border-color:var(--band-line);color:var(--band-ink)}
.cta-band .btn.secondary:hover{border-color:var(--band-ink);color:var(--band-ink)}

/* ── footer ── */
footer.site{border-top:1px solid var(--line);padding:52px 0 40px;color:var(--ink3);font-size:13.5px;background:var(--bg)}
footer.site .cols{display:grid;grid-template-columns:1.7fr 1fr 1fr;gap:44px}
@media(max-width:760px){footer.site .cols{grid-template-columns:1fr 1fr;gap:30px}}
footer.site .brand{margin-bottom:14px}
footer.site .about{max-width:30em;line-height:1.7;color:var(--ink3);font-size:13.5px;margin:0}
footer.site h4{font-family:var(--mono);font-size:10.5px;font-weight:600;letter-spacing:.14em;text-transform:uppercase;
  color:var(--ink4);margin:2px 0 12px}
footer.site ul{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:0}
footer.site a{text-decoration:none}
footer.site ul a,footer.site ul code{color:var(--ink2);font-size:13.5px}
footer.site ul a,footer.site ul li{display:inline-block;padding:5px 0}
footer.site ul li{padding:0;display:block}
footer.site ul code{font-size:12.6px}
footer.site ul a:hover,footer.site ul a:hover code{color:var(--accent)}
footer.site .base{margin-top:40px;padding-top:20px;border-top:1px solid var(--line);display:flex;gap:10px 24px;
  flex-wrap:wrap;align-items:center;color:var(--ink4);font-size:12.5px}
footer.site .base code{font-family:var(--mono);color:var(--ink3)}
footer.site .base .end{margin-left:auto;font-family:var(--mono);font-size:12px}

/* ── tables ── */
.table-wrap{overflow-x:auto;margin-top:24px;border:1px solid var(--line);border-radius:12px;background:var(--card)}
table.doc,table.mtable,table.t{width:100%;border-collapse:collapse;font-size:13.8px}
table th{text-align:left;padding:11px 14px;font-family:var(--mono);font-size:10.5px;font-weight:600;
  letter-spacing:.13em;text-transform:uppercase;color:var(--ink4);border-bottom:1px solid var(--line);
  background:var(--bg2);white-space:nowrap}
table td{padding:12px 14px;border-bottom:1px solid var(--line);color:var(--ink2);vertical-align:top}
table tr:last-child td{border-bottom:none}
table td code{font-size:12.4px;background:var(--bg2);border:1px solid var(--line);border-radius:6px;padding:2px 6px;color:var(--ink)}
table td:first-child code{background:transparent;border:none;padding:0;color:var(--ink)}

/* ── notes ── */
.note-box{border:1px solid var(--line);border-left:2px solid var(--accent-line);background:var(--bg2);
  border-radius:10px;padding:16px 18px;color:var(--ink2);font-size:14.5px;line-height:1.7}
.note-box code{font-size:12.6px;background:var(--card);border:1px solid var(--line);border-radius:6px;padding:1px 6px;color:var(--ink)}
.muted{color:var(--ink3)}
.small{font-size:13.4px;line-height:1.65}
.mt{margin-top:16px}

/* ── auth ── */
.auth{max-width:448px;margin:72px auto;padding:0 28px}
.auth .pane{background:var(--card);border:1px solid var(--line);border-radius:18px;padding:32px;
  box-shadow:0 24px 56px -40px rgba(20,22,26,.45)}
.auth h1{font-size:26px;letter-spacing:-.025em;margin:0 0 6px}
.auth p.sub{color:var(--ink2);margin:0 0 24px;font-size:14.6px;line-height:1.65}
label.field{display:block;margin-bottom:16px;font-size:12.6px;color:var(--ink3);font-weight:560;letter-spacing:.005em}
label.field input,label.field select{display:block;width:100%;margin-top:7px;background:var(--bg2);
  border:1px solid var(--line2);border-radius:var(--r-s);padding:11px 12px;color:var(--ink);font-family:var(--sans);
  font-size:14.6px;transition:border-color .15s,box-shadow .15s,background .15s}
label.field input:focus,label.field select:focus{outline:none;border-color:var(--accent);background:var(--card);
  box-shadow:0 0 0 3px color-mix(in srgb,var(--accent) 16%,transparent)}
label.field input::placeholder{color:var(--ink4)}
.auth .btn.primary{width:100%;margin-top:8px}
.auth .swap{margin-top:20px;text-align:center;color:var(--ink3);font-size:14px;line-height:1.6}
.alert{border-radius:10px;padding:12px 14px;font-size:13.8px;margin-bottom:18px;line-height:1.5}
.alert.err{background:color-mix(in srgb,var(--danger) 9%,var(--card));border:1px solid color-mix(in srgb,var(--danger) 34%,var(--line));color:var(--danger)}
.alert.ok{background:var(--accent-soft);border:1px solid var(--accent-line);color:var(--accent2)}

/* ── pricing ── */
.plans{display:grid;grid-template-columns:1fr 1fr;gap:20px;margin:40px 0 8px;align-items:stretch}
@media(max-width:860px){.plans{grid-template-columns:1fr}}
.plan{background:var(--card);border:1px solid var(--line);border-radius:18px;padding:30px 28px;position:relative;
  display:flex;flex-direction:column}
.plan.pro{border-color:var(--accent-line);background:linear-gradient(180deg,var(--accent-soft),var(--card) 46%)}
.plan .flag{position:absolute;top:-10px;right:22px;background:var(--accent);color:#fff;font-family:var(--mono);
  font-size:10.4px;font-weight:600;letter-spacing:.12em;text-transform:uppercase;padding:4px 11px;border-radius:999px}
.plan h3{font-family:var(--sans);font-size:12.5px;font-weight:600;letter-spacing:.1em;text-transform:uppercase;color:var(--ink3)}
.plan .price{font-family:var(--serif);font-size:44px;letter-spacing:-.035em;font-weight:600;margin:10px 0 4px;
  line-height:1;font-variant-numeric:tabular-nums}
.plan .price small{font-family:var(--sans);font-size:13.5px;font-weight:450;color:var(--ink3);letter-spacing:0;margin-left:4px}
.plan ul{list-style:none;padding:0;margin:22px 0 26px;font-size:14.4px;flex:1}
.plan li{padding:9px 0;border-bottom:1px solid var(--line);color:var(--ink2);display:flex;
  justify-content:space-between;gap:14px;align-items:baseline}
.plan li:last-child{border-bottom:none}
.plan li b{color:var(--ink);font-weight:580;white-space:nowrap;font-variant-numeric:tabular-nums}
.pill{display:inline-flex;align-items:center;font-family:var(--mono);padding:3px 9px;border-radius:999px;
  font-size:10.5px;letter-spacing:.1em;text-transform:uppercase;font-weight:600;border:1px solid transparent}
.pill.free{background:var(--accent-soft);color:var(--accent);border-color:var(--accent-line)}
.pill.pro{background:var(--ink);color:var(--bg)}
.pill.off{background:color-mix(in srgb,var(--danger) 10%,transparent);color:var(--danger);
  border-color:color-mix(in srgb,var(--danger) 30%,transparent)}

/* ── docs ── */
.doc-layout{display:grid;grid-template-columns:206px minmax(0,1fr);gap:56px;align-items:start;padding:48px 0 40px}
@media(max-width:900px){.doc-layout{grid-template-columns:1fr;gap:24px}}
.doc-nav{position:sticky;top:92px;display:flex;flex-direction:column;gap:1px;font-size:13.6px;
  border-left:1px solid var(--line);padding-left:14px}
@media(max-width:900px){.doc-nav{position:static;flex-direction:row;flex-wrap:wrap;border-left:none;padding:0;gap:6px}}
.doc-nav a{color:var(--ink3);padding:5px 8px;border-radius:7px;margin-left:-8px;font-weight:450}
@media(max-width:900px){.doc-nav a{border:1px solid var(--line);border-radius:999px;margin-left:0;padding:5px 12px}}
.doc-nav a:hover{color:var(--ink);background:color-mix(in srgb,var(--ink) 5%,transparent)}
.doc h2{font-size:27px;letter-spacing:-.022em;margin:0 0 10px}
.doc h3{font-family:var(--sans);font-size:16px;font-weight:600;letter-spacing:-.012em;margin:28px 0 8px}
.doc p{color:var(--ink2);font-size:15.2px;line-height:1.72;margin:0 0 14px}
.doc p code,.doc li code{font-size:12.9px;background:var(--bg2);border:1px solid var(--line);border-radius:6px;padding:1px 6px;color:var(--ink)}
.doc section{padding:36px 0;border-top:1px solid var(--line);scroll-margin-top:88px}
.doc section:first-of-type{border-top:none;padding-top:0}
.doc .term{margin:18px 0}
.doc .table-wrap{margin:18px 0}
.doc .head{padding:56px 0 36px;border-bottom:1px solid var(--line)}
.doc .head h1{font-size:clamp(32px,4.6vw,46px);line-height:1.07}

/* ── docs flow diagram ── */
.flow{position:relative;display:grid;grid-template-columns:196px 1fr 196px;gap:28px;align-items:center;margin:36px 0 8px}
.flow-svg{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;overflow:visible}
.fline{fill:none;stroke:var(--line2);stroke-width:1.4;opacity:.75;transition:opacity .2s,stroke-width .2s,stroke .2s}
.flow.hot .fline{opacity:.2}
.fline.lit{stroke:var(--accent);opacity:1;stroke-width:2}
.flow-side{display:flex;flex-direction:column;gap:12px;position:relative;z-index:1}
.fpill{background:var(--card);border:1px solid var(--line);border-radius:11px;padding:11px 14px;cursor:default;
  transition:border-color .2s,box-shadow .2s,transform .2s}
.fpill b{display:block;font-size:13.8px;font-weight:580;letter-spacing:-.008em;color:var(--ink)}
.fpill small{display:block;margin-top:2px;font-family:var(--mono);font-size:10.4px;color:var(--ink4);letter-spacing:.03em}
.fpill.lit{border-color:var(--accent-line);transform:translateY(-1px);box-shadow:0 12px 28px -22px rgba(13,107,82,.45)}
.flow-hub{position:relative;z-index:1;background:linear-gradient(180deg,var(--accent-soft),var(--card) 58%);
  border:1px solid var(--accent-line);border-radius:16px;padding:20px 22px}
.flow-hub h3{font-size:16.5px;letter-spacing:-.02em;margin:0}
.hub-badge{font-family:var(--mono);font-size:10.5px;color:var(--accent);white-space:nowrap;background:var(--card);
  border:1px solid var(--accent-line);border-radius:999px;padding:4px 10px}
.hub-head{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap}
.hub-label{font-family:var(--mono);font-size:11px;letter-spacing:.16em;color:var(--ink4);text-transform:uppercase;margin:16px 0 8px}
.hub-chips{display:flex;gap:7px;flex-wrap:wrap}
.hub-chips .chip{background:var(--card)}
.hub-feats{display:grid;grid-template-columns:repeat(3,1fr);gap:7px;margin-top:16px}
.feat{display:flex;align-items:center;gap:7px;border:1px solid var(--line);border-radius:8px;padding:8px 11px;
  font-size:12.2px;color:var(--ink2);background:var(--card)}
.feat::before{content:"";flex:0 0 5px;width:5px;height:5px;border-radius:50%;background:var(--accent)}
@media(max-width:900px){.flow{grid-template-columns:1fr;gap:14px}.flow-svg{display:none}
  .flow-side{flex-direction:row;flex-wrap:wrap;justify-content:center}.hub-feats{grid-template-columns:repeat(2,1fr)}}

/* ── models ── */
.msearch{display:flex;gap:9px;flex-wrap:wrap;align-items:center;margin:24px 0 18px}
.msearch input{flex:1 1 250px;background:var(--card);border:1px solid var(--line2);border-radius:var(--r-s);
  padding:10px 13px;color:var(--ink);font:inherit;font-size:14px;transition:border-color .15s,box-shadow .15s}
.msearch input:focus{outline:none;border-color:var(--accent);box-shadow:0 0 0 3px color-mix(in srgb,var(--accent) 16%,transparent)}
.chipbtn{border:1px solid var(--line2);background:var(--card);color:var(--ink3);border-radius:999px;
  padding:6px 14px;font:inherit;font-size:13px;font-weight:480;cursor:pointer;
  transition:border-color .15s,color .15s,background .15s}
.chipbtn:hover{color:var(--ink);border-color:var(--ink4)}
.chipbtn[aria-pressed="true"]{background:var(--accent-soft);border-color:var(--accent-line);color:var(--accent2);font-weight:560}
table.mtable{min-width:560px}
table.mtable td.id{color:var(--ink);font-family:var(--mono);font-size:12.5px;overflow-wrap:anywhere}
.pcard{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:22px 22px 20px;margin-top:22px}
.pcard .pid{font-family:var(--mono);font-size:15px;font-weight:600;color:var(--ink);cursor:pointer;
  border-bottom:1px dashed var(--line2);padding:0 0 2px}
.pcard .pid:hover{border-bottom-color:var(--accent);color:var(--accent)}
.pcard p{margin:9px 0 0;color:var(--ink2);font-size:14.8px;line-height:1.65;max-width:38em}
.pcard .facts{display:flex;gap:34px;flex-wrap:wrap;margin:20px 0 0;padding-top:16px;border-top:1px solid var(--line)}
.pcard .facts b{display:block;font-family:var(--mono);font-size:10.5px;font-weight:600;letter-spacing:.13em;
  text-transform:uppercase;color:var(--ink4)}
.pcard .facts span{display:block;margin-top:4px;font-size:13.8px;color:var(--ink2)}
table.mtable td.id code{font-family:var(--mono);font-size:12.6px;cursor:pointer;border-bottom:1px dashed var(--line2);
  padding:0;background:none;border-radius:0}
table.mtable td.id code:hover{border-bottom-color:var(--accent);color:var(--accent)}
table.mtable td.id .alt{font-family:var(--mono);font-size:11.2px;color:var(--ink4);margin-top:4px;line-height:1.5}
table.mtable td.num{text-align:right;font-family:var(--mono);white-space:nowrap;font-variant-numeric:tabular-nums;font-size:12.6px}
table.mtable .free{color:var(--accent)}
table.mtable .no{color:var(--ink4)}
table.mtable tr:hover td{background:var(--bg2)}
table.mtable tr[hidden]{display:none}
.aliases{display:grid;grid-template-columns:repeat(2,1fr);gap:12px;margin:20px 0 0}
@media(max-width:860px){.aliases{grid-template-columns:1fr}}
.alias{background:var(--card);border:1px solid var(--line);border-radius:11px;padding:15px 17px}
.alias b{font-family:var(--mono);font-size:13.5px;color:var(--accent);font-weight:600}
.alias .small{color:var(--ink2);margin-top:5px}

/* ── account ── */
.acct{display:grid;grid-template-columns:minmax(0,1fr) 328px;gap:20px;align-items:start;padding:44px 0}
@media(max-width:980px){.acct{grid-template-columns:1fr}}
.who{display:flex;align-items:center;gap:15px;margin:0 0 28px}
.who .av{width:46px;height:46px;border-radius:12px;background:var(--accent-soft);border:1px solid var(--accent-line);
  display:grid;place-items:center;color:var(--accent2);font-family:var(--serif);font-weight:600;font-size:19px}
.who h1{font-size:22px;letter-spacing:-.02em;margin:0}
.who p{margin:3px 0 0;color:var(--ink3);font-size:13.4px;display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.panel{background:var(--card);border:1px solid var(--line);border-radius:14px;margin-bottom:18px;overflow:hidden}
.panel .ph{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:15px 20px;
  border-bottom:1px solid var(--line);background:var(--bg2)}
.panel .ph h3{font-family:var(--sans);font-size:14.5px;font-weight:600;letter-spacing:-.008em;margin:0}
.panel .pb{padding:20px}
.meter{margin-bottom:18px}
.meter:last-child{margin-bottom:0}
.meter .top{display:flex;justify-content:space-between;font-size:13px;color:var(--ink3);margin-bottom:7px;gap:12px}
.meter .bar{height:7px;border-radius:99px;background:var(--bg2);overflow:hidden;border:1px solid var(--line)}
.meter .fill{height:100%;background:var(--accent);min-width:2px;border-radius:99px}
.meter .fill.hot{background:var(--warn)}
table.t td:first-child{color:var(--ink);font-family:var(--mono);font-size:12.4px}
.keybox{display:flex;gap:10px;align-items:center;margin-bottom:16px;flex-wrap:wrap}
.keybox code{flex:1;min-width:200px;background:var(--bg2);border:1px dashed var(--accent-line);color:var(--accent2);
  padding:11px 12px;border-radius:9px;font-size:12.4px;word-break:break-all}
.row{display:flex;gap:10px;flex-wrap:wrap;align-items:flex-end}
.row .grow{flex:1;min-width:170px}

@media (prefers-reduced-motion:reduce){
  *,*::before,*::after{transition:none !important;animation:none !important;scroll-behavior:auto !important}
  .btn:hover,.card:hover,.step:hover,.fpill.lit{transform:none !important}
}
`;

// Lucide-shaped outline icons at 20px. One per idea the pages actually make, so
// nothing is illustrated with a shape that means something else.
const ICON = {
  route: '<circle cx="6" cy="6" r="2.4"/><circle cx="18" cy="18" r="2.4"/><path d="M8.4 6H14a4 4 0 0 1 0 8h-4a4 4 0 0 0 0 8h5.6"/>',
  plug: '<path d="M4 12h4"/><path d="M16 12h4"/><path d="M12 4v4"/><path d="M12 16v4"/><circle cx="12" cy="12" r="3.2"/>',
  shield: '<path d="M12 3 4.8 6v6c0 4.3 3 8 7.2 8.7 4.2-.7 7.2-4.4 7.2-8.7V6L12 3Z"/><path d="m9.2 12 2 2 3.6-4"/>',
  key: '<circle cx="8.4" cy="12" r="3.4"/><path d="M11.8 12H21"/><path d="M17.4 12v3"/><path d="M14.6 12v2.2"/>',
  gauge: '<path d="M4 19V11"/><path d="M10 19V5"/><path d="M16 19v-6"/><path d="M22 19H2"/>',
  bolt: '<path d="M13 2.5 4.8 13.2h5.4L10 21.5l8.2-10.7h-5.4L13 2.5Z"/>',
  book: '<path d="M4 5.2A2.2 2.2 0 0 1 6.2 3H19v15.5H6.2A2.2 2.2 0 0 0 4 20.7V5.2Z"/><path d="M4 20.7A2.2 2.2 0 0 1 6.2 18.5H19"/>',
  lock: '<rect x="4.5" y="10.5" width="15" height="10" rx="2.4"/><path d="M8 10.5V7.6a4 4 0 0 1 8 0v2.9"/>',
  layers: '<path d="m12 3 9 5-9 5-9-5 9-5Z"/><path d="m3 13 9 5 9-5"/>'
};

function icon(name, size) {
  const s = size || 20;
  return '<svg width="' + s + '" height="' + s + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" '
    + 'stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + ICON[name] + '</svg>';
}

// The top bar is the same on every page, so its links point at sections of the
// landing when the reader is on the landing and at the landing when they are
// not. `hide-sm` drops the marketing links on a phone, where the two buttons
// are the whole navigation that matters.
function nav(site, active, user, selling) {
  const anchor = (hash) => (active === 'home' ? hash : '/' + hash);
  // One class attribute, closed: two ternaries each opening `class="` left the
  // active link with an unclosed quote, and the browser swallowed its label.
  const link = (href, label, key, hide) => {
    const cls = [active === key ? 'on' : '', hide && active !== key ? 'hide-sm' : ''].filter(Boolean).join(' ');
    return '<a href="' + href + '"' + (cls ? ' class="' + cls + '"' : '') + '>' + label + '</a>';
  };
  return '<header class="site"><div class="wrap">'
    + '<a class="brand" href="/"><span class="mark">' + esc((site.name || 'T').slice(0, 1).toUpperCase()) + '</span>' + esc(site.name) + '</a>'
    + '<nav class="top">'
    + link(anchor('#how'), 'How it works', 'home-hide', true)
    + link('/models', 'Models', 'models', false)
    + link('/docs', 'Docs', 'docs', false)
    + (selling ? link('/pricing', 'Pricing', 'pricing', true) : '')
    + (user
      ? '<a class="btn small secondary" href="/account">Account</a>'
      : (selling
        ? '<a class="btn small ghost" href="/login">Sign in</a><a class="btn small primary" href="/signup">Start free <span class="ar">→</span></a>'
        : '<a class="btn small secondary" href="/login">Sign in</a>'))
    + '</nav></div></header>';
}

function footer(site, user, selling) {
  return `<footer class="site"><div class="wrap">
  <div class="cols">
    <div>
      <a class="brand" href="/"><span class="mark">${esc((site.name || 'T').slice(0, 1).toUpperCase())}</span>${esc(site.name)}</a>
      <p class="about">A self-hosted LLM gateway: one base URL in front of the providers you already hold keys for,
        speaking OpenAI, Anthropic, Responses and Gemini. ${selling ? 'Free to start.' : 'Keys are issued by the operator.'}</p>
    </div>
    <div>
      <h4>Product</h4>
      <ul>
        <li><a href="/models">Models</a></li>
        <li><a href="/docs">API reference</a></li>
        <li><a href="${selling ? '/pricing' : '/docs#limits'}">${selling ? 'Pricing' : 'Limits'}</a></li>
        <li><a href="${user ? '/account' : '/login'}">${user ? 'Your account' : 'Sign in'}</a></li>
      </ul>
    </div>
    <div>
      <h4>Endpoints</h4>
      <ul>
        <li><a href="/docs#openai"><code>/v1/chat/completions</code></a></li>
        <li><a href="/docs#anthropic"><code>/v1/messages</code></a></li>
        <li><a href="/docs#responses"><code>/v1/responses</code></a></li>
        <li><a href="/docs#gemini"><code>:generateContent</code></a></li>
      </ul>
    </div>
  </div>
  <div class="base">
    <span>${esc(site.name)}</span>
    <span>·</span>
    <span>Base URL <code>${esc(site.origin)}/v1</code></span>
    <span class="end">${esc(site.origin.replace(/^https?:\/\//, ''))}</span>
  </div>
</div></footer>`;
}

// Copy-to-clipboard for every [data-copy] control: the model ids on the
// catalogue and the base URL on the account page. One listener, delegated, so a
// page that renders a hundred ids does not bind a hundred handlers.
const COPY_JS = `
(function(){
  document.addEventListener('click', function(e){
    var b = e.target.closest('[data-copy]');
    if (!b || !navigator.clipboard) return;
    navigator.clipboard.writeText(b.getAttribute('data-copy')).then(function(){
      if (b.hasAttribute('data-quiet')) return;
      var old = b.textContent;
      b.textContent = 'Copied';
      setTimeout(function(){ b.textContent = old; }, 1400);
    });
  });
})();
`;

function shell({ site, user, active, title, description, body, selling, scripts }) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light dark">
<title>${esc(title)} · ${esc(site.name)}</title>
<meta name="description" content="${esc(description || '')}">
<meta property="og:title" content="${esc(title)} · ${esc(site.name)}">
<meta property="og:description" content="${esc(description || '')}">
<meta property="og:type" content="website">
<style>${CSS}</style>
</head>
<body>
${nav(site, active, user, selling)}
${body}
${footer(site, user, selling)}
<script>${COPY_JS}${scripts || ''}</script>
</body>
</html>`;
}

// The terminal window the landing and the docs share, so every example on the
// site is framed the same way and no page invents its own code style.
function term(label, code, flat) {
  return '<div class="term' + (flat ? ' flat' : '') + '"><div class="bar"><i></i><i></i><i></i><span>'
    + esc(label) + '</span></div><pre>' + code + '</pre></div>';
}

/* ---------------- landing ---------------- */

// The landing page is the storefront when the operator opens signups, and a
// quiet front door when they do not: same structure, different verbs. Which one
// a visitor is looking at is decided by the setting the gateway already enforces,
// and every sentence that changes with it is written from that same value.
export function landingPage({ site, user, stats, access }) {
  const models = compact(stats.models);
  const empty = !stats.providers;
  const selling = access.public_signup === '1';
  const origin = esc(site.origin);

  const curlExample = '$ curl ' + origin + '/v1/chat/completions \\\n'
    + '    -H <span class="s">"Authorization: Bearer $KEY"</span> \\\n'
    + '    -H <span class="s">"Content-Type: application/json"</span> \\\n'
    + '    -d <span class="s">\'{"model":"prism",\n'
    + '         "messages":[{"role":"user","content":"Hi"}]}\'</span>\n\n'
    + '<span class="c">→</span> <span class="k">"model"</span>: <span class="s">"the one that fit the task"</span>\n'
    + '<span class="c">→</span> <span class="k">x-tiermux-model</span>: <span class="s">who actually answered</span>';

  const body = `
<div class="wrap">
  <section class="hero">
    <div class="hero-grid">
      <div>
        <span class="badge"><i></i>${selling
          ? 'Free tier · one OpenAI-compatible endpoint'
          : 'Private gateway · keys issued by the operator'}</span>
        <h1 class="big">One endpoint,<br><em>every model</em><br>you already pay for.</h1>
        <p class="lede">${empty
          ? 'A single OpenAI-compatible URL in front of the providers this gateway holds keys for. When one is busy, rate-limited or out of credit, the router moves on and the request still answers.'
          : 'Point any OpenAI, Anthropic, Responses or Gemini client at one base URL and let the router pick the model for the task. When a provider is busy, rate-limited or out of credit, the next one picks the request up.'}</p>
        <div class="cta">
          ${selling && !user ? '<a class="btn primary" href="/signup">Get your free key <span class="ar">→</span></a>' : ''}
          ${user ? '<a class="btn primary" href="/account">Open your account <span class="ar">→</span></a>' : ''}
          <a class="btn secondary" href="/models">${empty ? 'What it serves' : 'See the models'}</a>
          <a class="btn ghost" href="/docs">API docs</a>
        </div>
        <p class="hint">${selling
          ? 'No card, no trial clock. Models on a free tier cost nothing to serve.'
          : 'Accounts and plans are switched off on this install — ask the operator for a key.'}</p>
        <div class="meta">
          <div><b>1 URL</b><span>every provider</span></div>
          <div><b>4</b><span>API protocols</span></div>
          <div><b>Auto</b><span>routing &amp; failover</span></div>
        </div>
      </div>
      <div>${term('POST /v1/chat/completions', curlExample)}</div>
    </div>
  </section>

  ${empty || !selling ? '' : `
  <div class="stats">
    <div><b>${esc(stats.providers)}</b><span>providers</span></div>
    <div><b>${esc(models)}</b><span>models</span></div>
    <div><b>${esc(compact(stats.free))}</b><span>free to serve</span></div>
    <div><b>4</b><span>protocols</span></div>
  </div>`}
</div>

<section class="block" id="what">
  <div class="wrap narrow head-c">
    <span class="kicker">What this is</span>
    <h2 class="sec">A router in front of the accounts you already have.</h2>
    <p class="sec">It owns no models and rents no GPUs. Every request is forwarded to an upstream provider's own API
      with that provider's own key, and a refusal on one is not a refusal for you — the next provider carrying the
      model picks the request up.</p>
  </div>
  <div class="wrap">
    <div class="diagram">
      <div class="drow">
        <span class="dpill">Claude Code <small>messages</small></span>
        <span class="dpill">Codex CLI <small>responses</small></span>
        <span class="dpill">OpenAI SDK <small>chat</small></span>
        <span class="dpill">Gemini SDK <small>generate</small></span>
        <span class="dpill">curl <small>anything</small></span>
      </div>
      <div class="dlink"><span>one base URL</span></div>
      <div class="dhub">
        <div><h3>${esc(site.name)}</h3><p>${origin}/v1</p></div>
        <div class="drow" style="gap:6px">
          <span class="tag">routing</span><span class="tag">failover</span><span class="tag">quota</span>
        </div>
      </div>
      <div class="dlink"><span>${empty ? 'no services yet' : 'first healthy provider'}</span></div>
      <div class="drow">
        <span class="dpill">Anthropic <small>claude</small></span>
        <span class="dpill">OpenAI <small>gpt</small></span>
        <span class="dpill">Google <small>gemini</small></span>
        <span class="dpill">Your services <small>own keys</small></span>
      </div>
    </div>
  </div>
</section>

<div class="band"><section class="block" id="features">
  <div class="wrap head-c">
    <span class="kicker">What it does for you</span>
    <h2 class="sec">The parts that stop being your problem.</h2>
    <p class="sec">Four things a gateway should do so that an application does not have to.</p>
  </div>
  <div class="wrap">
    <div class="cards four">
      <div class="card">
        <div class="ico">${icon('route')}</div>
        <h3>Failover mid-request</h3>
        <p>A rate limit, a dead key or a 5xx moves the request to the next provider carrying that model. A stream that
          has already started answering is never silently restarted — a second answer from a different model is worse
          than an honest error.</p>
      </div>
      <div class="card">
        <div class="ico">${icon('plug')}</div>
        <h3>Four protocols, one URL</h3>
        <p>OpenAI chat completions, Anthropic messages, the Responses protocol Codex speaks, and Gemini's
          generateContent. Claude Code, Cursor, Codex, the Gemini CLI and the OpenAI SDKs all point at one address.</p>
      </div>
      <div class="card">
        <div class="ico">${icon('gauge')}</div>
        <h3>Metered, and checkable</h3>
        <p>Usage is counted per account across every key, and readable from <code>/v1/quota</code> without opening a
          dashboard — a client can ask what is left before it spends it.</p>
      </div>
      <div class="card">
        <div class="ico">${icon(selling ? 'key' : 'lock')}</div>
        <h3>${selling ? 'Operated, not resold' : 'Private by default'}</h3>
        <p>${selling
          ? 'The free tier is rationed rather than sold by the token. The operator holds the upstream accounts; you hold a key that spends an allowance, not a card.'
          : 'Signups are closed on this install and every key in circulation came from the operator. The services behind it, and the traffic they serve, stay on the operator\'s own accounts.'}</p>
      </div>
    </div>
  </div>
</section></div>

<section class="block" id="how">
  <div class="wrap head-c">
    <span class="kicker">How it works</span>
    <h2 class="sec">Live in three steps.</h2>
    <p class="sec">Change one line in the client you already use. Nothing to install, nothing to rebuild.</p>
  </div>
  <div class="wrap">
    <div class="split">
      <div class="steps">
        <div class="step">
          <span class="n">01</span>
          <div>
            <h3>${selling ? 'Create an account' : 'Get a key'}</h3>
            <p>${selling
              ? 'Email and a password. The first key is issued immediately — no approval step, no card.'
              : 'The operator issues every key on this install. Ask for one, and keep it out of your source tree.'}</p>
          </div>
        </div>
        <div class="step">
          <span class="n">02</span>
          <div>
            <h3>Point your client</h3>
            <p>Set the base URL to <code>${origin}/v1</code>. OpenAI SDKs want the <code>/v1</code>; Claude Code
              wants the bare origin and adds <code>/v1/messages</code> itself.</p>
          </div>
        </div>
        <div class="step">
          <span class="n">03</span>
          <div>
            <h3>Ask for <code>prism</code></h3>
            <p>Let the router choose and fail over, or pin an exact model by name. <code>/v1/models</code> lists what
              this gateway can serve right now.</p>
          </div>
        </div>
      </div>
      <div>${term('python · your existing SDK', '<span class="k">from</span> openai <span class="k">import</span> OpenAI\n\n'
        + 'client = OpenAI(\n'
        + '    base_url=<span class="s">"' + origin + '/v1"</span>,\n'
        + '    api_key=<span class="s">"$KEY"</span>,\n'
        + ')\n\n'
        + 'resp = client.chat.completions.create(\n'
        + '    model=<span class="s">"prism"</span>,   <span class="c"># let the router decide</span>\n'
        + '    messages=[{<span class="s">"role"</span>: <span class="s">"user"</span>,\n'
        + '               <span class="s">"content"</span>: <span class="s">"Ship it."</span>}],\n'
        + ')\n\n'
        + '<span class="c"># the model that actually answered is in the response</span>\n'
        + 'print(resp.model)')}</div>
    </div>
  </div>
</section>

<div class="band"><section class="block" id="surfaces">
  <div class="wrap head-c">
    <span class="kicker">Compatibility</span>
    <h2 class="sec">Speaks the format you already use.</h2>
    <p class="sec">Four wire protocols, one key, one address. Nothing to rewrite and no adapter to write.</p>
  </div>
  <div class="wrap">
    <div class="cards four">
      <a class="card" href="/docs#openai"><h3>OpenAI</h3>
        <p><code>/v1/chat/completions</code> and <code>/v1/embeddings</code> — every OpenAI SDK, unchanged.</p></a>
      <a class="card" href="/docs#anthropic"><h3>Anthropic</h3>
        <p><code>/v1/messages</code>, the messages API Claude Code and the Anthropic SDKs speak.</p></a>
      <a class="card" href="/docs#responses"><h3>Responses</h3>
        <p><code>/v1/responses</code> — the protocol Codex CLI sends, tool shapes included.</p></a>
      <a class="card" href="/docs#gemini"><h3>Gemini</h3>
        <p><code>:generateContent</code> and its streaming twin, for the Gemini SDKs and CLI.</p></a>
    </div>
  </div>
</section></div>

<section class="block" id="faq">
  <div class="wrap narrow">
    <div class="head-c">
      <span class="kicker">FAQ</span>
      <h2 class="sec">Questions, answered.</h2>
    </div>
    <div class="faq">
      <details open>
        <summary>Which clients work without changes?</summary>
        <div class="a"><p>Anything that speaks OpenAI chat completions works with a base URL and a key: the OpenAI SDKs,
          Cursor, Kilo Code, n8n, LangChain and most agent frameworks. Claude Code uses the Anthropic messages surface,
          Codex CLI uses Responses, and the Gemini SDKs use generateContent. All four land on the same models.</p></div>
      </details>
      <details>
        <summary>Which models does it route across?</summary>
        <div class="a"><p>${empty
          ? 'This install has no services configured yet, so it serves nothing. Once the operator adds provider keys under Services, the catalogue fills in and the models page lists what is actually reachable.'
          : 'Every model on every service this gateway holds keys for. The list is generated from what the router can actually reach, so a service that is switched off or has no key never appears on it.'}</p></div>
      </details>
      <details>
        <summary>What happens when a provider is rate-limited or down?</summary>
        <div class="a"><p>The router moves to the next provider carrying that model, inside the same request. If every
          provider for it is unavailable you get an error naming what each attempt did, rather than a hang. Retries are
          bounded, and a stream that has already begun is never restarted on a different model.</p></div>
      </details>
      <details>
        <summary>${selling ? 'Do I need a card to start?' : 'Can I get a key?'}</summary>
        <div class="a"><p>${selling
          ? 'No. The free plan is granted on signup with no payment method attached. Pro exists for people who outgrow the daily ration, and it is a fixed period rather than a subscription that renews itself.'
          : 'Keys on this install are issued by the operator rather than self-serve — signups are closed. Ask whoever runs it. Existing accounts can still <a href="/login">sign in</a>.'}</p></div>
      </details>
      <details>
        <summary>Where does my data go?</summary>
        <div class="a"><p>Prompts and responses pass through this gateway to the upstream provider serving the request
          and are not stored here. What is stored is what a quota needs: request counts, token totals, and which model
          answered. The gateway makes no other outbound request except an optional catalogue refresh.</p></div>
      </details>
      <details>
        <summary>Can I pin one model instead of letting it choose?</summary>
        <div class="a"><p>Yes. Send any model id from the <a href="/models">catalogue</a> in place of <code>prism</code>
          and that model is used, with the same failover across the providers carrying it. Operators can also define
          named aliases with their own chain and price, which appear on the catalogue page.</p></div>
      </details>
    </div>
  </div>
</section>

<section class="cta-band">
  <div class="wrap">
    <h2>${selling ? 'Start with the free tier.' : 'Ask the operator for a key.'}</h2>
    <p>${selling
      ? 'One base URL, one key, every model this gateway serves. ' + esc(compact(access.free_requests_per_day))
        + ' requests and ' + esc(compact(access.free_tokens_per_day)) + ' tokens per rolling 24 hours, no card.'
      : 'This gateway does not take signups, so the person who runs it issues the keys. The docs are public either '
        + 'way — read exactly what you are getting before you ask.'}</p>
    <div class="cta">
      ${selling && !user ? '<a class="btn primary" href="/signup">Get a free key <span class="ar">→</span></a>' : ''}
      ${user ? '<a class="btn primary" href="/account">Open your account <span class="ar">→</span></a>' : ''}
      <a class="btn secondary" href="/docs">Read the docs</a>
    </div>
  </div>
</section>`;
  return shell({
    site, user, active: 'home', selling,
    title: selling ? 'Every model, one endpoint' : 'One endpoint for every model this gateway serves',
    description: 'An OpenAI-compatible LLM gateway with automatic failover across many providers.'
      + (selling ? ' Free key, no card.' : ''),
    body
  });
}

/* ---------------- pricing ---------------- */

// Every figure on this page is rendered from the same settings object the quota
// engine reads, so the page cannot advertise a limit the gateway does not
// enforce. That is the whole reason it is generated rather than written.
export function pricingPage({ site, user, access, paystackOn }) {
  const price = priceLabel(access.pro_price_minor, access.pro_currency);
  const body = `
<div class="wrap">
  <section class="hero" style="padding:64px 0 0;text-align:center">
    <h1 class="big" style="font-size:clamp(32px,4.8vw,50px)">Free to start.<br><em>${esc(price)}</em>${" "}for headroom.</h1>
    <p class="lede" style="margin-left:auto;margin-right:auto;max-width:38em">Two plans, both rationed rather than
      metered by the token. The limits below are the ones the gateway enforces right now — this page reads them from
      the same place the quota engine does.</p>
  </section>

  <div class="plans">
    <div class="plan">
      <h3>Free</h3>
      <div class="price">$0<small>forever</small></div>
      <p class="small muted" style="margin:0">One key, every model this gateway serves today.</p>
      <ul>
        <li><span>Requests</span><b>${esc(compact(access.free_requests_per_day))} / 24h</b></li>
        <li><span>Tokens (in + out)</span><b>${esc(compact(access.free_tokens_per_day))} / 24h</b></li>
        <li><span>Burst per address</span><b>${esc(compact(access.burst_rpm))} / min</b></li>
        <li><span>Max input per request</span><b>${esc(compact(access.max_input_tokens))}</b></li>
        <li><span>Max output per request</span><b>${esc(compact(access.max_output_tokens))}</b></li>
        <li><span>Keys per account</span><b>${esc(access.keys_per_account)}</b></li>
        <li><span>Card required</span><b>No</b></li>
      </ul>
      <a class="btn secondary wide" href="${user ? '/account' : '/signup'}">${user ? 'Go to your account' : 'Get a free key'}</a>
    </div>

    <div class="plan pro">
      <span class="flag">Most headroom</span>
      <h3>Pro</h3>
      <div class="price">${esc(price)}<small>${esc(access.pro_days)} days</small></div>
      <p class="small muted" style="margin:0">The same models, without the daily ration.</p>
      <ul>
        <li><span>Daily request quota</span><b>None</b></li>
        <li><span>Fair-use ceiling</span><b>${esc(compact(access.pro_tokens))} / ${esc(access.pro_days)}d</b></li>
        <li><span>Burst per address</span><b>${esc(compact(access.burst_rpm))} / min</b></li>
        <li><span>Max input per request</span><b>${esc(compact(access.max_input_tokens))}</b></li>
        <li><span>Max output per request</span><b>${esc(compact(access.max_output_tokens))}</b></li>
        <li><span>Renews by itself</span><b>No</b></li>
      </ul>
      ${paystackOn
        ? '<form method="POST" action="/billing/checkout" style="margin:0"><button class="btn primary wide" type="submit">'
          + (user ? 'Get Pro — ' + esc(price) : 'Sign in to get Pro') + '</button></form>'
        : '<div class="note-box small" style="margin-top:auto">Payments are not configured on this deployment yet. Ask the operator to raise your plan.</div>'}
    </div>
  </div>
</div>

<div class="band"><section class="block">
  <div class="wrap">
    <div class="head-c">
      <span class="kicker">Why free, and why the limits exist</span>
      <h2 class="sec">You are sharing an allowance, not buying one.</h2>
      <p class="sec">The gateway owns no models. Every request goes to an upstream provider's own tier, and when that
        provider is busy the router fails over to the next. That is the entire model, and it is also the entire
        limitation.</p>
    </div>
    <div class="cards">
      <div class="card"><div class="ico">${icon('gauge')}</div><h3>The quota is per account</h3>
        <p>Usage is summed across every key on the account. Counting per key would make the budget resettable in ten
          seconds by minting another one, so keys are credentials, not allowances.</p></div>
      <div class="card"><div class="ico">${icon('route')}</div><h3>Rolling, not midnight</h3>
        <p>The window is the last 24 hours, not a calendar day. Capacity comes back gradually through the day, and a
          caller who spends everything at 23:50 is not handed a fresh budget ten minutes later.</p></div>
      <div class="card"><div class="ico">${icon('key')}</div><h3>Check it yourself</h3>
        <p><code>GET /v1/quota</code> with your key returns the plan, both budgets, what is used, and when it starts
          coming back. No dashboard required.</p></div>
    </div>
  </div>
</section></div>

<section class="block">
  <div class="wrap narrow head-c">
    <span class="kicker">What Pro is not</span>
    <h2 class="sec">It does not make a provider answer when it is down.</h2>
    <p class="sec">Pro removes this gateway's own daily ration and raises the ceiling. It is not an uptime guarantee
      and it is not priority access to any upstream — failover across providers is what covers the rest.</p>
  </div>
</section>

<section class="block" style="padding-top:0">
  <div class="wrap narrow">
    <div class="head-c">
      <span class="kicker">FAQ</span>
      <h2 class="sec">Billing questions.</h2>
    </div>
    <div class="faq">
      <details open>
        <summary>What happens when I hit the free limit?</summary>
        <div class="a"><p>The request is refused with a <code>429</code> that names which budget ran out and carries a
          <code>Retry-After</code> header saying when capacity starts coming back. Usage already made is never rolled
          back or throttled retroactively — the call that would cross the line is the one refused.</p></div>
      </details>
      <details>
        <summary>Is Pro a subscription?</summary>
        <div class="a"><p>No. It is a fixed period of ${esc(access.pro_days)} days from the moment payment completes, and
          it does not renew itself. When it lapses the account returns to the free plan automatically and nothing is
          charged in the meantime.</p></div>
      </details>
      <details>
        <summary>Is my usage counted per key or per account?</summary>
        <div class="a"><p>Per account, summed over every key. Up to ${esc(access.keys_per_account)} keys can be live at
          once, which is enough for separate machines without sharing one secret between them.</p></div>
      </details>
      <details>
        <summary>What does a failed upstream call cost me?</summary>
        <div class="a"><p>Nothing. Token usage is recorded from what the provider reports for an answer that was
          actually produced. A request that fails over and then succeeds is charged once, for the answer you got.</p></div>
      </details>
    </div>
  </div>
</section>

<section class="cta-band">
  <div class="wrap">
    <h2>${user ? 'Ready when you are.' : 'Start on the free plan.'}</h2>
    <p>${user
      ? 'Your keys and your usage are on your account page. Nothing here needs setting up twice.'
      : 'No card and no trial clock: create an account, take the key it issues, and point one base URL at it.'}</p>
    <div class="cta">
      ${user ? '<a class="btn primary" href="/account">Open your account <span class="ar">→</span></a>'
        : '<a class="btn primary" href="/signup">Get a free key <span class="ar">→</span></a>'}
      <a class="btn secondary" href="/docs">Read the docs</a>
    </div>
  </div>
</section>`;
  return shell({ site, user, active: 'pricing', selling: true, title: 'Pricing', description: 'Free plan limits and the Pro plan.', body });
}

/* ---------------- models ---------------- */

// The public catalogue: one row per model, however many services carry it.
//
// It is the page a buyer reads before signing up — which models, how much
// context, free or paid, tools or not — and every row is generated from what
// this gateway actually serves, so it cannot drift from the router. Clicking an
// id copies it, because the next thing the reader does is paste it into a
// request.
export function modelsPage({ site, user, selling, groups, stats, ownOnly }) {
  const total = groups.length;

  // The one name a client is told to configure. Prism is not an alias and has
  // no price of its own, but it is the answer this gateway gives: the gateway
  // picks the model (and its band) per task, and moves on when one is busy.
  // The operator's own names and the band tags behind them are not rows here:
  // they are the machinery prism routes over, not a second list of names.
  const prismRow = stats.providers ? `<tr>
      <td class="id"><code data-copy="prism" title="Click to copy">prism</code>
        <div class="alt">the gateway picks — the best model for the task, big or small, and moves on when one is busy</div></td>
      <td class="num">—</td>
      <td class="num">see pricing</td>
      <td>every model it serves</td>
    </tr>` : '';

  // On its own it is a card, not a row: four table columns squeezed onto a
  // phone wrap a sentence one letter per line. With the catalogue under it the
  // row keeps the table's shape.
  const prismCard = stats.providers ? `
  <div class="pcard">
    <code class="pid" data-copy="prism" title="Click to copy">prism</code>
    <p>the gateway picks — the best model for the task, big or small, and moves on when one is busy</p>
    <div class="facts">
      <div><b>Context</b><span>as each model allows</span></div>
      <div><b>Price</b><span>see pricing</span></div>
      <div><b>Behind it</b><span>every model it serves</span></div>
    </div>
  </div>` : '';

  const prismSection = stats.providers ? `
  <section class="block" style="padding:40px 0 0;border-top:1px solid var(--line);margin-top:40px">
    <h2 class="sec" style="font-size:23px;margin-top:0">${esc(site.name)} models</h2>
    ${ownOnly ? prismCard : `<div class="table-wrap">
      <table class="mtable">
        <thead><tr><th>Model</th><th style="text-align:right">Context</th><th style="text-align:right">Price / 1M</th><th>Behind it</th></tr></thead>
        <tbody>${prismRow}</tbody>
      </table>
    </div>`}
  </section>` : '';

  const rows = groups.map((g) => {
    const flags = [g.free ? 'free' : '', g.tools ? 'tools' : '', g.vision ? 'vision' : '', g.reasoning ? 'thinking' : '']
      .filter(Boolean).join(' ');
    const caps = [g.tools ? 'tools' : '', g.vision ? 'vision' : '', g.reasoning ? 'thinking' : ''].filter(Boolean);
    const rest = g.ids.slice(1);
    const price = g.free ? '$0' : (g.price_in || g.price_out)
      ? '$' + g.price_in + ' / ' + g.price_out
      : '—';
    return `<tr class="mrow" data-name="${esc((g.name + ' ' + g.ids.join(' ')).toLowerCase())}" data-flags="${flags}">
      <td class="id"><code data-copy="${esc(g.ids[0])}" title="Click to copy">${esc(g.ids[0])}</code>${rest.length ? `<div class="alt">also ${esc(rest.slice(0, 3).join(', '))}${rest.length > 3 ? ' +' + (rest.length - 3) : ''}</div>` : ''}</td>
      <td class="num">${g.context ? Math.round(g.context / 1024) + 'k' : '—'}</td>
      <td class="num${g.free ? ' free' : ''}">${esc(price)}</td>
      <td>${caps.length ? esc(caps.join(' · ')) : '<span class="no">text only</span>'}</td>
      <td class="num">${g.providers}</td>
    </tr>`;
  }).join('');

  const body = `
<div class="wrap">
  <section class="hero" style="padding:56px 0 8px">
    <span class="kicker">${total
      ? 'one base URL · one name · every model it serves'
      : 'the catalogue is empty until the operator adds services'}</span>
    <h1 class="big" style="font-size:clamp(32px,4.6vw,46px)">Models</h1>
    <p class="lede" style="max-width:44em">${ownOnly
      ? 'One name with your key: prism picks the model for the task, big or small. When the service behind it is busy, rate-limited or out of credit, the next one picks the request up.'
      : 'Every model this gateway serves, one row however many providers carry it. Use any id below with your key: if that provider is rate-limited or down, the same request moves to the next one carrying it.'}</p>
  </section>

  ${prismSection}
  ${!total ? `<section class="block"><div class="note-box">Nothing here yet.
    This gateway has no services configured, so it is not serving any model — check back, or ask the operator.</div></section>` : ''}
  ${!prismSection && ownOnly && total ? `<section class="block"><div class="note-box">Nothing is on sale yet.
    This gateway has not published a model of its own — check back, or ask the operator for the name to use.</div></section>` : ''}

  ${ownOnly || !total ? '' : `<section class="block" style="padding:44px 0 0;border-top:1px solid var(--line);margin-top:44px">
    <h2 class="sec" style="font-size:23px">Everything behind them</h2>
    <p class="sec" style="font-size:15.5px;margin-top:8px">The catalogue this install is built from: every model on every
      service it holds. A model switched off here is not offered, and neither is a service with no key.</p>
    <div class="msearch">
      <input id="mq" placeholder="Search a model, an id or a capability" autocomplete="off" aria-label="Search models">
      <button class="chipbtn" type="button" data-f="free" aria-pressed="false">Free</button>
      <button class="chipbtn" type="button" data-f="tools" aria-pressed="false">Tools</button>
      <button class="chipbtn" type="button" data-f="vision" aria-pressed="false">Vision</button>
      <span class="small muted" id="mcount">${total} models</span>
    </div>
    <div class="table-wrap">
      <table class="mtable">
        <thead><tr><th>Model id</th><th style="text-align:right">Context</th><th style="text-align:right">Price / 1M</th><th>Capabilities</th><th style="text-align:right">Providers</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
    </div>
    <div class="note-box mt">Models on a free tier cost nothing to serve. Point a client at
      <code>${esc(site.origin)}/v1</code> and use any id above as the model.</div>
  </section>`}
</div>
<script>
(function(){
  var q = document.getElementById('mq');
  var rows = Array.prototype.slice.call(document.querySelectorAll('.mrow'));
  var count = document.getElementById('mcount');
  var f = '';
  function apply() {
    var t = (q && q.value || '').toLowerCase().trim();
    var shown = 0;
    rows.forEach(function (r) {
      var ok = (!t || r.getAttribute('data-name').indexOf(t) !== -1) && (!f || (r.getAttribute('data-flags') || '').indexOf(f) !== -1);
      r.hidden = !ok;
      if (ok) shown++;
    });
    if (count) count.textContent = shown + ' of ' + rows.length + ' models';
  }
  if (q) q.addEventListener('input', apply);
  Array.prototype.slice.call(document.querySelectorAll('[data-f]')).forEach(function (b) {
    b.addEventListener('click', function () {
      var v = b.getAttribute('data-f');
      f = f === v ? '' : v;
      Array.prototype.slice.call(document.querySelectorAll('[data-f]')).forEach(function (x) {
        x.setAttribute('aria-pressed', String(x.getAttribute('data-f') === f));
      });
      apply();
    });
  });
  apply();
})();
</script>`;

  return shell({
    site, user, active: 'models', selling,
    title: 'Models',
    description: `Every model ${site.name} serves, with context, price and capabilities.`,
    body
  });
}

/* ---------------- docs ---------------- */

export function docsPage({ site, user, access }) {
  const selling = access.public_signup === '1';
  const origin = esc(site.origin);

  const body = `
<div class="wrap">
  <div class="head">
    <span class="kicker">API reference</span>
    <h1>One key.<br><em style="font-style:italic;color:var(--accent)">Four protocols.</em></h1>
    <p class="lede" style="max-width:42em;color:var(--ink2);font-size:17px">Everything on this page talks to the same
      origin — <code>${origin}</code> — with the same key. Pick the shape your client already speaks and change one
      line.</p>
    <div class="cta">
      <a class="btn secondary" href="/models">Browse the models</a>
      ${selling && !user ? '<a class="btn primary" href="/signup">Get a free key <span class="ar">→</span></a>' : ''}
      ${user ? '<a class="btn primary" href="/account">Your keys <span class="ar">→</span></a>' : ''}
    </div>
  </div>

  <div class="doc-layout">
    <nav class="doc-nav">
      <a href="#auth">Authentication</a>
      <a href="#endpoints">Endpoints</a>
      <a href="#openai">OpenAI</a>
      <a href="#anthropic">Anthropic</a>
      <a href="#responses">Codex CLI</a>
      <a href="#gemini">Gemini</a>
      <a href="#limits">Quota and limits</a>
      <a href="#errors">Errors</a>
    </nav>

    <div class="doc">
      <section id="architecture">
        <h2 class="sec" style="margin-top:0">How a request travels</h2>
        <p>Four wire formats land on one router, which picks a provider carrying the requested model and forwards the
          call with that provider's own key. Hover a client to see the path it takes.</p>
        <div class="flow" id="flow">
          <svg class="flow-svg" id="flow-svg" aria-hidden="true"></svg>
          <div class="flow-side left">
            <div class="fpill" data-flow="messages"><b>Claude Code</b><small>messages</small></div>
            <div class="fpill" data-flow="responses"><b>Codex CLI</b><small>responses</small></div>
            <div class="fpill" data-flow="chat"><b>OpenAI SDK</b><small>chat completions</small></div>
            <div class="fpill" data-flow="gemini"><b>Gemini CLI</b><small>generateContent</small></div>
          </div>
          <div class="flow-hub">
            <div class="hub-head"><h3>${esc(site.name)}</h3><span class="hub-badge">one base URL</span></div>
            <div class="hub-label">Speaks</div>
            <div class="hub-chips">
              <span class="chip" data-flow="chat">chat/completions</span>
              <span class="chip" data-flow="messages">messages</span>
              <span class="chip" data-flow="responses">responses</span>
              <span class="chip" data-flow="gemini">generateContent</span>
            </div>
            <div class="hub-feats">
              <span class="feat">Key pools</span>
              <span class="feat">Auto failover</span>
              <span class="feat">Quotas</span>
              <span class="feat">Streaming</span>
              <span class="feat">Aliases</span>
              <span class="feat">Health probes</span>
            </div>
          </div>
          <div class="flow-side right">
            <div class="fpill" data-flow="messages"><b>Anthropic</b><small>claude</small></div>
            <div class="fpill" data-flow="chat responses"><b>OpenAI</b><small>gpt</small></div>
            <div class="fpill" data-flow="gemini"><b>Google</b><small>gemini</small></div>
            <div class="fpill" data-flow="chat responses messages gemini"><b>Your services</b><small>own keys</small></div>
          </div>
        </div>
      </section>

      <section id="auth">
        <h2 class="sec">Authentication</h2>
        <p>Send the key as a bearer token. <code>x-api-key</code> is accepted too, because half the Anthropic tooling
          sends it there, and Gemini clients present theirs as <code>x-goog-api-key</code>. All three resolve to the same
          credential. A missing, revoked or suspended key is a <code>401</code> and nothing is spent.</p>
        ${term('Authorization header', 'Authorization: Bearer tmx_…\n<span class="c"># or</span> x-api-key: tmx_…\n<span class="c"># or (Gemini SDKs)</span> x-goog-api-key: tmx_…', true)}
      </section>

      <section id="endpoints">
        <h2 class="sec">Endpoints</h2>
        <div class="table-wrap">
          <table class="doc">
            <thead><tr><th>Method</th><th>Path</th><th>What it is</th></tr></thead>
            <tbody>
              <tr><td><code>POST</code></td><td><code>/v1/chat/completions</code></td><td>OpenAI chat completions, streaming included</td></tr>
              <tr><td><code>POST</code></td><td><code>/v1/messages</code></td><td>Anthropic messages (Claude Code speaks this)</td></tr>
              <tr><td><code>POST</code></td><td><code>/v1/messages/count_tokens</code></td><td>Token estimate, no inference</td></tr>
              <tr><td><code>POST</code></td><td><code>/v1/responses</code></td><td>OpenAI Responses protocol (Codex CLI)</td></tr>
              <tr><td><code>POST</code></td><td><code>/v1beta/models/&lt;model&gt;:generateContent</code></td><td>Gemini — also <code>:streamGenerateContent</code> and <code>:countTokens</code></td></tr>
              <tr><td><code>POST</code></td><td><code>/v1/embeddings</code></td><td>Embeddings — a named model, not <code>prism</code></td></tr>
              <tr><td><code>GET</code></td><td><code>/v1/models</code></td><td>What this gateway serves right now</td></tr>
              <tr><td><code>GET</code></td><td><code>/v1/quota</code></td><td>Your plan, both budgets, and what is used</td></tr>
            </tbody>
          </table>
        </div>
        <p class="small muted">The base URL differs by client: OpenAI SDKs want it to end in <code>/v1</code>; Claude
          Code adds <code>/v1/messages</code> itself and must be given the bare origin.</p>
      </section>

      <section id="openai">
        <h2 class="sec">OpenAI — chat completions</h2>
        <p>Every OpenAI SDK works unchanged once the base URL points here. <code>/chat/completions</code> without the
          <code>/v1</code> is served too, because the ecosystem never agreed on whether that prefix belongs in the base
          URL and a wrong guess should not look like an authentication failure.</p>
        ${term('POST /v1/chat/completions', `curl ${origin}/v1/chat/completions \\
  -H <span class="s">"Authorization: Bearer $KEY"</span> \\
  -H <span class="s">"Content-Type: application/json"</span> \\
  -d <span class="s">'{"model":"prism","messages":[{"role":"user","content":"Hello!"}]}'</span>`)}
        <p>Ask for <code>"model": "prism"</code> and the router picks, fails over, and tells you which model actually
          answered in the <code>model</code> field and the <code>x-tiermux-model</code> header. Name an exact model, or
          one of this gateway's aliases, to pin it.</p>
        <h3>Streaming</h3>
        ${term('POST /v1/chat/completions · stream', `curl -N ${origin}/v1/chat/completions \\
  -H <span class="s">"Authorization: Bearer $KEY"</span> \\
  -H <span class="s">"Content-Type: application/json"</span> \\
  -d <span class="s">'{"model":"prism","stream":true,"messages":[{"role":"user","content":"Count to five"}]}'</span>`)}
      </section>

      <section id="anthropic">
        <h2 class="sec">Anthropic — Claude Code</h2>
        <p>Two environment variables and Claude Code runs on this gateway, <code>/v1/messages</code> included. The base
          URL is the bare origin here: Claude Code appends the path itself.</p>
        ${term('shell', `export <span class="k">ANTHROPIC_BASE_URL</span>=${origin}
export <span class="k">ANTHROPIC_AUTH_TOKEN</span>=$KEY
<span class="c">$</span> claude`)}
      </section>

      <section id="responses">
        <h2 class="sec">Codex CLI — Responses</h2>
        <p>Add the gateway as a provider in Codex's own config, and give it the <code>responses</code> wire API so
          Codex sends the protocol it was built for rather than a translated one.</p>
        ${term('~/.codex/config.toml', `[model_providers.gateway]
name = <span class="s">"gateway"</span>
base_url = <span class="s">"${origin}/v1"</span>
env_key = <span class="s">"GATEWAY_API_KEY"</span>
wire_api = <span class="s">"responses"</span>`)}
      </section>

      <section id="gemini">
        <h2 class="sec">Gemini SDK</h2>
        <p>The same key and the same models in Gemini's own shape. Point the SDK's base URL at ${origin}; the key goes
          in <code>x-goog-api-key</code> (or <code>?key=</code>), which is what the Gemini libraries send.</p>
        ${term('POST /v1beta/models/prism:generateContent', `curl <span class="s">"${origin}/v1beta/models/prism:generateContent"</span> \\
  -H <span class="s">"x-goog-api-key: $KEY"</span> \\
  -H <span class="s">"Content-Type: application/json"</span> \\
  -d <span class="s">'{"contents":[{"role":"user","parts":[{"text":"Hello!"}]}]}'</span>`)}
        <p class="small muted">Streaming is the <code>:streamGenerateContent</code> action. System instructions, images,
          function calls and their responses are translated to the same OpenAI-shaped request the other surfaces use;
          <code>safetySettings</code> and <code>responseSchema</code> have no portable equivalent and are dropped.</p>
      </section>

      <section id="limits">
        <h2 class="sec">Quota and limits</h2>
        <p>The budgets a client can be refused on are readable before anything is spent. A <code>429</code> names which
          one ran out; this endpoint says the same thing in advance.</p>
        ${term('GET /v1/quota', `curl ${origin}/v1/quota -H <span class="s">"Authorization: Bearer $KEY"</span>

{
  <span class="k">"plan"</span>: <span class="s">"free"</span>,
  <span class="k">"window_hours"</span>: 24,
  <span class="k">"requests"</span>: { "used": 12, "limit": ${access.free_requests_per_day} },
  <span class="k">"tokens"</span>:   { "used": 48211, "limit": ${access.free_tokens_per_day} },
  <span class="k">"max_input_tokens"</span>: ${access.max_input_tokens},
  <span class="k">"max_output_tokens"</span>: ${access.max_output_tokens}
}`)}
        <div class="table-wrap">
          <table class="doc">
            <thead><tr><th>Free plan</th><th>Value</th></tr></thead>
            <tbody>
              <tr><td>Requests</td><td><code>${esc(compact(access.free_requests_per_day))} / 24h</code></td></tr>
              <tr><td>Tokens (in + out)</td><td><code>${esc(compact(access.free_tokens_per_day))} / 24h</code></td></tr>
              <tr><td>Burst per address</td><td><code>${esc(compact(access.burst_rpm))} / min</code></td></tr>
              <tr><td>Max input per request</td><td><code>${esc(compact(access.max_input_tokens))}</code></td></tr>
              <tr><td>Max output per request</td><td><code>${esc(compact(access.max_output_tokens))}</code></td></tr>
            </tbody>
          </table>
        </div>
      </section>

      <section id="errors">
        <h2 class="sec">Errors</h2>
        <p>Every error returns the shape the calling protocol expects, and a message that says what to do next rather
          than which internal component refused.</p>
        <div class="table-wrap">
          <table class="doc">
            <thead><tr><th>Status</th><th>Meaning</th></tr></thead>
            <tbody>
              <tr><td><code>400</code></td><td>Malformed request, or the prompt is larger than the plan's input ceiling</td></tr>
              <tr><td><code>401</code></td><td>Missing, wrong or revoked key</td></tr>
              <tr><td><code>402</code></td><td>Payment not completed (billing callback only)</td></tr>
              <tr><td><code>403</code></td><td>The account is suspended, or signups are closed</td></tr>
              <tr><td><code>404</code></td><td>No route for that model name — call <code>/v1/models</code></td></tr>
              <tr><td><code>429</code></td><td>A budget ran out. The message names which one; <code>Retry-After</code> says when it comes back</td></tr>
              <tr><td><code>5xx</code></td><td>The gateway could not reach any upstream. The body says what each attempt did</td></tr>
            </tbody>
          </table>
        </div>
      </section>

      <section id="more">
        <h2 class="sec">Where to go next</h2>
        <div class="cards two" style="margin-top:22px">
          <a class="card" href="/models"><h3>Model catalogue</h3>
            <p>Every model this install serves, with context, price and what it can do.</p></a>
          ${selling
            ? '<a class="card" href="/pricing"><h3>Limits and plans</h3><p>What the free tier allows and what Pro changes.</p></a>'
            : '<a class="card" href="/"><h3>What this is</h3><p>How routing and failover work, and what the gateway stores.</p></a>'}
        </div>
      </section>
    </div>
  </div>
</div>
<script>
(function(){
  var box = document.getElementById('flow');
  if (!box) return;
  var svg = document.getElementById('flow-svg');
  var NS = 'http://www.w3.org/2000/svg';
  function draw(){
    var rb = box.getBoundingClientRect();
    if (!rb.width) return;
    svg.setAttribute('viewBox', '0 0 ' + rb.width + ' ' + rb.height);
    while (svg.lastChild) svg.removeChild(svg.lastChild);
    var gw = box.querySelector('.flow-hub').getBoundingClientRect();
    var gy = gw.top - rb.top + gw.height / 2;
    box.querySelectorAll('.fpill').forEach(function(p){
      var b = p.getBoundingClientRect();
      var cy = b.top - rb.top + b.height / 2;
      var left = p.parentElement.classList.contains('left');
      var x1 = left ? b.right - rb.left : gw.right - rb.left;
      var x2 = left ? gw.left - rb.left : b.left - rb.left;
      var dx = Math.max(46, Math.abs(x2 - x1) * 0.5);
      var el = document.createElementNS(NS, 'path');
      el.setAttribute('d', 'M' + x1 + ' ' + cy + ' C ' + (x1 + dx) + ' ' + cy + ', ' + (x2 - dx) + ' ' + gy + ', ' + x2 + ' ' + gy);
      el.setAttribute('class', 'fline');
      el.setAttribute('data-flow', p.getAttribute('data-flow'));
      svg.appendChild(el);
    });
  }
  draw();
  window.addEventListener('resize', draw);
  // The page can be laid out at width 0 while a side pane is collapsed;
  // redraw when the box actually gains space, not just on window resize.
  if (window.ResizeObserver) new ResizeObserver(draw).observe(box);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(draw);
  function setLit(t){
    var f = t ? t.getAttribute('data-flow').split(' ') : null;
    box.classList.toggle('hot', !!t);
    box.querySelectorAll('[data-flow]').forEach(function(el){
      var on = !!f && (el === t || el.getAttribute('data-flow').split(' ').some(function(x){ return f.indexOf(x) !== -1; }));
      el.classList.toggle('lit', on);
    });
  }
  box.addEventListener('pointerover', function(e){ setLit(e.target.closest('[data-flow]')); });
  box.addEventListener('pointerleave', function(){ setLit(null); });
})();
</script>`;

  return shell({
    site, user, active: 'docs', selling,
    title: 'API docs',
    description: 'Endpoints, examples and limits for the OpenAI, Anthropic, Responses and Gemini surfaces.',
    body
  });
}

/* ---------------- signup / login ---------------- */

export function signupPage({ site, user, access, error }) {
  if (access.public_signup !== '1') {
    return shell({
      site, user, active: 'signup', title: 'Signups closed',
      body: `<div class="auth"><div class="pane"><h1>Signups are closed</h1>
        <p class="sub">This gateway is not taking new accounts right now. Ask the operator for a key.</p>
        <a class="btn secondary wide" href="/login">I already have an account</a></div></div>`
    });
  }
  const body = `
<div class="auth"><div class="pane">
  <h1>Get your free key</h1>
  <p class="sub">Email and a password. The key is issued immediately — no card, no approval step.</p>
  ${error ? '<div class="alert err" role="alert">' + esc(error) + '</div>' : ''}
  <form method="POST" action="/signup">
    <label class="field">Name <span class="muted">(optional)</span><input name="name" autocomplete="name" maxlength="60" value="${esc('')}"></label>
    <label class="field">Email<input name="email" type="email" required autocomplete="email" autofocus></label>
    <label class="field">Password<input name="password" type="password" required minlength="8" autocomplete="new-password" placeholder="at least 8 characters"></label>
    <button class="btn primary" type="submit">Create account <span class="ar">→</span></button>
  </form>
  <div class="swap">Already have one? <a href="/login">Sign in</a></div>
</div></div>`;
  return shell({ site, user, active: 'signup', selling: true, title: 'Get a free key', body });
}

export function loginPage({ site, user, access, error }) {
  const selling = access && access.public_signup === '1';
  const body = `
<div class="auth"><div class="pane">
  <h1>Sign in</h1>
  <p class="sub">Your keys, your usage and your plan.</p>
  ${error ? '<div class="alert err" role="alert">' + esc(error) + '</div>' : ''}
  <form method="POST" action="/login">
    <label class="field">Email<input name="email" type="email" required autocomplete="email" autofocus></label>
    <label class="field">Password<input name="password" type="password" required autocomplete="current-password"></label>
    <button class="btn primary" type="submit">Sign in <span class="ar">→</span></button>
  </form>
  <div class="swap">${selling
    ? 'No account yet? <a href="/signup">Get a free key</a>'
    : 'Keys on this install are issued by the operator. <a href="/docs">Read the docs</a> while you wait.'}</div>
</div></div>`;
  return shell({ site, user, active: 'login', selling, title: 'Sign in', body });
}

export function noticePage({ site, user, title, message }) {
  return shell({
    site, user, title,
    body: `<div class="auth"><div class="pane"><h1>${esc(title)}</h1>
      <p class="sub">${esc(message)}</p>
      <a class="btn secondary wide" href="/">Back</a></div></div>`
  });
}

/* ---------------- account ---------------- */

function meter(label, used, limit, unit) {
  const pct = limit ? Math.min(100, Math.round((used / limit) * 100)) : 0;
  return '<div class="meter"><div class="top"><span>' + esc(label) + '</span><span>'
    + (limit ? esc(compact(used)) + ' / ' + esc(compact(limit)) + ' ' + esc(unit) : esc(compact(used)) + ' ' + esc(unit) + ' · no limit')
    + '</span></div><div class="bar"><div class="fill' + (pct >= 85 ? ' hot' : '') + '" style="width:' + pct + '%"></div></div></div>';
}

export function accountPage({ site, user, quota, keys, orders, flashKey, access, paystackOn, error }) {
  const pro = quota.plan === 'pro';
  const live = (keys || []).filter((k) => !k.revoked);
  const keyRows = (keys || []).map((k) => '<tr>'
    + '<td>tmx_••••' + esc(k.key_hint || '') + '</td>'
    + '<td>' + esc(k.name || 'key') + '</td>'
    + '<td>' + (k.revoked ? '<span class="pill off">revoked</span>' : '<span class="pill free">active</span>') + '</td>'
    + '<td>' + esc(k.last_used_at ? new Date(k.last_used_at).toLocaleDateString() : 'never') + '</td>'
    + '<td style="text-align:right">' + (k.revoked ? '' :
      '<form method="POST" action="/account/keys/' + encodeURIComponent(k.id) + '/revoke" style="margin:0" '
      + 'onsubmit="return confirm(\'Revoke this key? Any client using it stops working immediately.\')">'
      + '<button class="btn small danger" type="submit">Revoke</button></form>') + '</td></tr>').join('');

  const orderRows = (orders || []).map((o) => '<tr><td>' + esc(o.reference || o.id) + '</td>'
    + '<td>' + esc(priceLabel(o.amount_minor, o.currency)) + '</td>'
    + '<td>' + esc(o.status) + '</td>'
    + '<td>' + esc(new Date(o.created_at).toLocaleDateString()) + '</td></tr>').join('');

  const body = `
<div class="wrap">
  <div class="acct">
    <div>
      ${error ? '<div class="alert err" role="alert">' + esc(error) + '</div>' : ''}
      ${flashKey ? '<div class="panel"><div class="ph"><h3>Your new key</h3><span class="pill free">shown once</span></div>'
        + '<div class="pb"><p class="small muted" style="margin:0 0 12px">Copy it now. Only a hash is stored, so this is the last time it can be shown.</p>'
        + '<div class="keybox"><code id="freshKey">' + esc(flashKey) + '</code>'
        + '<button class="btn small secondary" type="button" data-copy="' + esc(flashKey) + '">Copy</button></div></div></div>' : ''}

      <div class="who">
        <div class="av">${esc((user.name || user.email || '?').slice(0, 1).toUpperCase())}</div>
        <div><h1>${esc(user.name || user.email)}</h1>
          <p>${esc(user.email)} <span class="pill ${pro ? 'pro' : 'free'}">${pro ? 'Pro' : 'Free'}</span>
          ${pro && quota.expires_at ? '<span>until ' + esc(new Date(quota.expires_at).toLocaleDateString()) + '</span>' : ''}</p></div>
      </div>

      <div class="panel"><div class="ph"><h3>Usage</h3><span class="small muted">rolling ${esc(quota.window_hours)}h</span></div>
        <div class="pb">
          ${meter('Requests', quota.requests.used, quota.requests.limit, 'requests')}
          ${meter('Tokens (in + out)', quota.tokens.used, quota.tokens.limit, 'tokens')}
          <p class="small muted" style="margin:16px 0 0">Per request: up to ${esc(compact(quota.max_input_tokens))} input
            and ${esc(compact(quota.max_output_tokens))} output tokens. The budget is per account, summed over every key,
            and refills an hour at a time rather than all at midnight.</p>
        </div></div>

      <div class="panel"><div class="ph"><h3>API keys</h3><span class="small muted">${live.length} / ${esc(access.keys_per_account)}</span></div>
        <div class="pb">
          ${live.length ? '<table class="t"><tr><th>Key</th><th>Name</th><th>Status</th><th>Last used</th><th></th></tr>' + keyRows + '</table>' : '<p class="small muted" style="margin:0">No keys yet.</p>'}
          <form method="POST" action="/account/keys" class="row mt">
            <label class="field grow" style="margin:0">New key name<input name="name" placeholder="laptop, n8n, cursor…" maxlength="40"></label>
            <button class="btn primary" type="submit">Create key</button>
          </form>
        </div></div>

      <div class="panel"><div class="ph"><h3>Connect</h3></div><div class="pb">
        <p class="small muted" style="margin:0 0 9px">Base URL for OpenAI-compatible clients:</p>
        <div class="keybox"><code>${esc(site.origin)}/v1</code>
          <button class="btn small secondary" type="button" data-copy="${esc(site.origin)}/v1">Copy</button></div>
        ${term('curl', 'curl ' + esc(site.origin) + '/v1/chat/completions \\\n'
          + '  -H "Authorization: Bearer YOUR_KEY" \\\n'
          + '  -H "Content-Type: application/json" \\\n'
          + '  -d \'{"model":"prism","messages":[{"role":"user","content":"Hello!"}]}\'', true)}
        <p class="small muted" style="margin:14px 0 0">Full examples for every SDK and CLI:
          <a href="/docs">API docs</a>.</p>
      </div></div>

      ${orders.length ? '<div class="panel"><div class="ph"><h3>Orders</h3></div><div class="pb">'
        + '<table class="t"><tr><th>Reference</th><th>Amount</th><th>Status</th><th>Date</th></tr>' + orderRows + '</table></div></div>' : ''}
    </div>

    <div>
      <div class="panel"><div class="ph"><h3>Plan</h3><span class="pill ${pro ? 'pro' : 'free'}">${pro ? 'Pro' : 'Free'}</span></div>
        <div class="pb">
          <p class="small muted" style="margin:0 0 14px">${pro
            ? 'No daily request quota. The token ceiling is ' + esc(compact(quota.tokens.limit)) + ' over ' + esc(quota.window_hours) + ' hours.'
            : esc(compact(access.free_requests_per_day)) + ' requests and ' + esc(compact(access.free_tokens_per_day)) + ' tokens per rolling 24 hours.'}</p>
          ${paystackOn
            ? '<form method="POST" action="/billing/checkout" style="margin:0"><button class="btn primary wide" type="submit">'
              + (pro ? 'Extend by ' : 'Get Pro — ') + esc(priceLabel(access.pro_price_minor, access.pro_currency)) + '</button></form>'
            : '<div class="note-box small">Payments are not set up on this deployment. Ask the operator to raise your plan.</div>'}
          <p class="small muted" style="margin:14px 0 0"><a href="/pricing">What each plan includes</a></p>
        </div></div>

      <div class="panel"><div class="ph"><h3>Account</h3></div><div class="pb">
        <p class="small muted" style="margin:0 0 14px">${esc(user.email)}</p>
        <form method="POST" action="/logout"><button class="btn secondary wide" type="submit">Sign out</button></form>
      </div></div>

      <div class="panel"><div class="ph"><h3>Need something?</h3></div><div class="pb">
        <p class="small muted" style="margin:0 0 12px">Limits, endpoints and the exact shape of every error are in the
          docs. The operator is the one who can raise a limit.</p>
        <a class="btn secondary wide" href="/docs">Open the API docs</a>
      </div></div>
    </div>
  </div>
</div>`;
  return shell({ site, user, active: 'account', selling: access.public_signup === '1', title: 'Account', body });
}
