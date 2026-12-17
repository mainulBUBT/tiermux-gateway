// The public site: landing, pricing, docs, signup, sign-in and the account
// page.
//
// Same constraint as the admin panel -- no framework, no build step, one string
// per page -- because the Workers target has no asset pipeline and the Docker
// target should stay a single `npm ci`. What differs is the audience: these
// pages face the people holding the keys, not the person paying the bills.
import { compact, priceLabel } from '../plans.js';

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

const CSS = `
*,*::before,*::after{box-sizing:border-box}
:root{
  --bg:#06070b;--bg2:#0a0c13;--card:#0d1019;--card2:#111522;--line:#1b2030;--line2:#28304a;
  --text:#eef1fa;--muted:#9aa3bd;--faint:#6b7492;
  --accent:#82a6ff;--accent2:#b48bff;--ok:#3ddc97;--warn:#ffc861;--danger:#ff7a7a;
  --radius:16px;--radius-s:11px;
  --mono:ui-monospace,SFMono-Regular,"SF Mono",Menlo,Consolas,monospace;
  --sans:-apple-system,BlinkMacSystemFont,"Segoe UI",Inter,Roboto,Helvetica,Arial,sans-serif;
  color-scheme:dark;
}
@media (prefers-color-scheme:light){
  :root{--bg:#f7f8fc;--bg2:#eef1f8;--card:#ffffff;--card2:#f5f7fd;--line:#e2e6f2;--line2:#cdd5e8;
    --text:#101426;--muted:#576180;--faint:#8a92aa;--accent:#2b5bd7;--accent2:#7b46d6;
    --ok:#108a5a;--warn:#9c6a00;--danger:#c93b3b;color-scheme:light}
}
html{-webkit-text-size-adjust:100%;scroll-behavior:smooth}
body{margin:0;background:var(--bg);color:var(--text);font-family:var(--sans);font-size:16px;line-height:1.65;
  background-image:radial-gradient(1000px 460px at 50% -180px,rgba(130,166,255,.14),transparent 70%),
                   radial-gradient(760px 360px at 88% -40px,rgba(180,139,255,.09),transparent 70%);
  background-repeat:no-repeat;-webkit-font-smoothing:antialiased}
::selection{background:color-mix(in srgb,var(--accent) 30%,transparent)}
a{color:var(--accent);text-decoration:none}
a:hover{text-decoration:none;color:color-mix(in srgb,var(--accent) 78%,var(--text))}
code,kbd,pre{font-family:var(--mono)}
:focus-visible{outline:2px solid var(--accent);outline-offset:2px;border-radius:6px}
::-webkit-scrollbar{width:10px;height:10px}
::-webkit-scrollbar-thumb{background:var(--line2);border-radius:99px;border:2px solid var(--bg)}
::-webkit-scrollbar-track{background:transparent}
.wrap{max-width:1104px;margin:0 auto;padding:0 24px}
/* ── chrome ── */
header.site{position:sticky;top:0;z-index:20;backdrop-filter:blur(16px) saturate(1.2);
  background:color-mix(in srgb,var(--bg) 78%,transparent);border-bottom:1px solid var(--line)}
header.site .wrap{display:flex;align-items:center;gap:24px;height:60px}
.brand{display:flex;align-items:center;gap:10px;font-weight:700;letter-spacing:-.02em;color:var(--text);font-size:15px}
.brand:hover{color:var(--text)}
.brand .mark{width:26px;height:26px;border-radius:8px;background:linear-gradient(135deg,var(--accent),var(--accent2));
  display:grid;place-items:center;color:#06070b;font-weight:800;font-size:13px;box-shadow:0 4px 14px -6px var(--accent)}
nav.top{display:flex;gap:4px;margin-left:auto;align-items:center;font-size:14px}
nav.top a{color:var(--muted);padding:7px 11px;border-radius:9px;position:relative}
nav.top a:hover{color:var(--text);background:color-mix(in srgb,var(--text) 6%,transparent)}
nav.top a.on{color:var(--text)}
nav.top a.on::after{content:"";position:absolute;left:11px;right:11px;bottom:2px;height:2px;border-radius:2px;
  background:linear-gradient(90deg,var(--accent),var(--accent2))}
nav.top .btn{margin-left:8px}
@media(max-width:720px){nav.top a.hide-sm{display:none}}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;border:1px solid transparent;
  border-radius:11px;padding:11px 19px;font-size:14.5px;font-weight:600;font-family:inherit;cursor:pointer;
  text-decoration:none;transition:transform .15s,box-shadow .15s,border-color .15s,background .15s}
.btn:hover{text-decoration:none;transform:translateY(-1px)}
.btn.primary{background:linear-gradient(135deg,var(--accent),var(--accent2));color:#07090f;
  box-shadow:0 8px 24px -12px color-mix(in srgb,var(--accent) 70%,transparent)}
.btn.primary:hover{box-shadow:0 12px 30px -12px color-mix(in srgb,var(--accent) 85%,transparent)}
.btn.secondary{background:color-mix(in srgb,var(--text) 4%,transparent);border-color:var(--line2);color:var(--text)}
.btn.secondary:hover{border-color:color-mix(in srgb,var(--accent) 55%,var(--line2))}
.btn.small{padding:7px 13px;font-size:13px;border-radius:9px}
.btn.danger{background:transparent;border-color:color-mix(in srgb,var(--danger) 45%,var(--line2));color:var(--danger)}
/* ── hero ── */
.hero{padding:72px 0 24px;text-align:center}
.hero-grid{display:grid;grid-template-columns:1.04fr .96fr;gap:52px;align-items:center;text-align:left;padding:78px 0 26px}
@media(max-width:940px){.hero-grid{grid-template-columns:1fr;gap:36px;text-align:center}}
.eyebrow{display:inline-flex;align-items:center;gap:8px;font-size:11.5px;letter-spacing:.15em;text-transform:uppercase;
  color:var(--faint);font-weight:700}
.eyebrow::before{content:"";width:6px;height:6px;border-radius:50%;background:linear-gradient(135deg,var(--accent),var(--accent2))}
.hero-grid .eyebrow::before{background:var(--ok);box-shadow:0 0 10px color-mix(in srgb,var(--ok) 70%,transparent)}
.hero h1,.hero-grid h1{font-size:clamp(38px,6.2vw,64px);line-height:1.03;letter-spacing:-.038em;margin:16px 0 0;font-weight:750}
.hero h1 .grad,.hero-grid h1 .grad{background:linear-gradient(100deg,var(--accent) 10%,var(--accent2) 90%);
  -webkit-background-clip:text;background-clip:text;color:transparent}
.hero p.lede,.hero-grid p.lede{max-width:600px;margin:20px auto 0;color:var(--muted);font-size:17px}
.hero-grid p.lede{margin-left:0}
@media(max-width:940px){.hero-grid p.lede{margin-left:auto}}
.cta{display:flex;gap:12px;justify-content:center;flex-wrap:wrap;margin-top:30px}
.hero-grid .cta{justify-content:flex-start}
@media(max-width:940px){.hero-grid .cta{justify-content:center}}
.hero .note,.hero-grid .note{margin-top:16px;color:var(--faint);font-size:13px}
.term{max-width:760px;margin:44px auto 0;background:color-mix(in srgb,var(--card) 88%,transparent);
  border:1px solid var(--line);border-radius:var(--radius);overflow:hidden;text-align:left;
  box-shadow:0 30px 70px -34px rgba(0,0,0,.75)}
.hero-grid .term{margin:0;max-width:none}
.hero-grid .term pre{font-size:11.8px}
.term .bar{display:flex;align-items:center;gap:7px;padding:12px 15px;border-bottom:1px solid var(--line);background:var(--card2)}
.term .bar i{width:10px;height:10px;border-radius:50%;display:block}
.term .bar i:nth-child(1){background:#ff5f57}.term .bar i:nth-child(2){background:#febc2e}.term .bar i:nth-child(3){background:#28c840}
.term .bar span{margin-left:8px;color:var(--faint);font-family:var(--mono);font-size:12px}
.term pre{margin:0;padding:19px;overflow:auto;font-size:12.8px;line-height:1.75;color:var(--text)}
.term pre .k{color:var(--accent2)}.term pre .s{color:var(--ok)}.term pre .c{color:var(--faint)}
/* ── stats ── */
.stats{display:grid;grid-template-columns:repeat(4,1fr);gap:0;background:var(--line);border:1px solid var(--line);
  border-radius:var(--radius);overflow:hidden;margin:56px 0}
.stats div{background:var(--card);padding:24px 18px;text-align:center}
.stats b{display:block;font-size:30px;letter-spacing:-.03em;line-height:1.1;font-variant-numeric:tabular-nums;
  background:linear-gradient(120deg,var(--text),color-mix(in srgb,var(--accent) 80%,var(--text)));
  -webkit-background-clip:text;background-clip:text;color:transparent}
.stats span{display:block;color:var(--faint);font-size:11.5px;margin-top:7px;letter-spacing:.12em;text-transform:uppercase;font-weight:650}
@media(max-width:700px){.stats{grid-template-columns:repeat(2,1fr)}}
/* ── sections ── */
section.block{padding:38px 0 10px}
h2.sec{font-size:clamp(24px,3.4vw,33px);letter-spacing:-.032em;margin:0 0 8px;font-weight:720}
p.sec{color:var(--muted);margin:0 0 24px;max-width:680px;font-size:15.5px}
.cards{display:grid;grid-template-columns:repeat(3,1fr);gap:16px}
@media(max-width:860px){.cards{grid-template-columns:1fr}}
.card{background:var(--card);border:1px solid var(--line);border-radius:var(--radius);padding:24px;
  transition:border-color .2s,transform .2s,box-shadow .2s}
.card:hover{border-color:color-mix(in srgb,var(--accent) 40%,var(--line));transform:translateY(-2px);
  box-shadow:0 18px 44px -26px rgba(0,0,0,.6)}
.card h3{margin:0 0 8px;font-size:16.5px;letter-spacing:-.012em}
.card p{margin:0;color:var(--muted);font-size:14.5px;line-height:1.66}
.card .ico{width:38px;height:38px;border-radius:11px;display:grid;place-items:center;margin-bottom:14px;
  background:linear-gradient(135deg,color-mix(in srgb,var(--accent) 22%,transparent),color-mix(in srgb,var(--accent2) 16%,transparent));
  color:var(--accent);border:1px solid color-mix(in srgb,var(--accent) 30%,transparent)}
.note-box{border:1px solid var(--line);background:var(--card2);border-radius:13px;padding:15px 17px;color:var(--muted);font-size:14.5px}
.note-box a{color:var(--accent)}
/* ── footer ── */
footer.site{border-top:1px solid var(--line);margin-top:72px;padding:32px 0 48px;color:var(--faint);font-size:13.5px}
footer.site .wrap{display:flex;gap:8px 22px;flex-wrap:wrap;align-items:center}
footer.site a{color:var(--muted)}
footer.site a:hover{color:var(--text)}
footer.site .fin{margin-left:auto;font-family:var(--mono);font-size:12.5px}
/* ── auth ── */
.auth{max-width:440px;margin:64px auto;padding:0 24px}
.auth .pane{background:var(--card);border:1px solid var(--line);border-radius:18px;padding:30px;
  box-shadow:0 24px 60px -34px rgba(0,0,0,.6)}
.auth h1{margin:0 0 6px;font-size:26px;letter-spacing:-.03em}
.auth p.sub{color:var(--muted);margin:0 0 22px;font-size:14.5px}
label.field{display:block;margin-bottom:15px;font-size:13px;color:var(--muted);font-weight:560}
label.field input,label.field select{display:block;width:100%;margin-top:7px;background:var(--bg2);border:1px solid var(--line2);
  border-radius:var(--radius-s);padding:12px 13px;color:var(--text);font-family:inherit;font-size:14.5px;transition:border-color .15s,box-shadow .15s}
label.field input:focus,label.field select:focus{outline:none;border-color:var(--accent);
  box-shadow:0 0 0 3px color-mix(in srgb,var(--accent) 22%,transparent)}
label.field input::placeholder{color:var(--faint)}
.auth .btn.primary{width:100%;margin-top:8px}
.alert{border-radius:11px;padding:12px 14px;font-size:14px;margin-bottom:16px}
.alert.err{background:color-mix(in srgb,var(--danger) 14%,transparent);border:1px solid color-mix(in srgb,var(--danger) 40%,transparent);color:var(--danger)}
.alert.ok{background:color-mix(in srgb,var(--ok) 13%,transparent);border:1px solid color-mix(in srgb,var(--ok) 38%,transparent);color:var(--ok)}
.auth .swap{margin-top:20px;text-align:center;color:var(--muted);font-size:14px}
/* ── pricing ── */
.plans{display:grid;grid-template-columns:1fr 1fr;gap:20px;margin:30px 0 10px;align-items:stretch}
@media(max-width:860px){.plans{grid-template-columns:1fr}}
.plan{background:var(--card);border:1px solid var(--line);border-radius:18px;padding:28px;position:relative;
  display:flex;flex-direction:column}
.plan.pro{border-color:color-mix(in srgb,var(--accent) 55%,var(--line));
  background:linear-gradient(180deg,color-mix(in srgb,var(--accent) 9%,var(--card)),var(--card));
  box-shadow:0 24px 60px -34px color-mix(in srgb,var(--accent) 45%,transparent)}
.plan .flag{position:absolute;top:-11px;right:22px;background:linear-gradient(135deg,var(--accent),var(--accent2));
  color:#07090f;font-size:10.5px;font-weight:750;letter-spacing:.1em;text-transform:uppercase;
  padding:4px 11px;border-radius:999px}
.plan .price{font-size:42px;letter-spacing:-.045em;font-weight:750;margin:12px 0 2px;font-variant-numeric:tabular-nums}
.plan .price small{font-size:14px;font-weight:500;color:var(--muted);letter-spacing:0}
.plan ul{list-style:none;padding:0;margin:20px 0 24px;font-size:14.5px;flex:1}
.plan li{padding:8px 0;border-bottom:1px solid var(--line);color:var(--muted);display:flex;justify-content:space-between;gap:14px}
.plan li:last-child{border-bottom:none}
.plan li b{color:var(--text);font-weight:600;white-space:nowrap;font-variant-numeric:tabular-nums}
.pill{display:inline-block;padding:3px 10px;border-radius:999px;font-size:11.5px;letter-spacing:.06em;text-transform:uppercase;font-weight:700}
.pill.free{background:color-mix(in srgb,var(--ok) 15%,transparent);color:var(--ok)}
.pill.pro{background:color-mix(in srgb,var(--accent) 18%,transparent);color:var(--accent)}
.pill.off{background:color-mix(in srgb,var(--danger) 15%,transparent);color:var(--danger)}
/* ── docs ── */
.hero.docs{padding:56px 0 6px}
.hero.docs h1{font-size:clamp(32px,4.8vw,50px)}
.hero.docs p.lede{font-size:16px}
.hero.docs p.lede code{background:var(--card2);border:1px solid var(--line);border-radius:7px;padding:2px 9px;font-size:.85em;color:var(--text)}
.cards.four{grid-template-columns:repeat(4,1fr);margin-top:34px}
@media(max-width:960px){.cards.four{grid-template-columns:repeat(2,1fr)}}
@media(max-width:560px){.cards.four{grid-template-columns:1fr}}
a.card{color:inherit;display:block}
a.card:hover{color:var(--text)}
a.card p code{font-size:12px;background:var(--card2);padding:2px 6px;border-radius:6px;color:var(--text)}
.doc h3{margin:32px 0 8px;font-size:18.5px;letter-spacing:-.02em}
.doc p{color:var(--muted)}
.doc .term{margin:16px 0 10px;max-width:none;box-shadow:none}
.doc table{width:100%;border-collapse:collapse;font-size:14px;margin:8px 0 18px}
.doc th,.doc td{text-align:left;padding:10px 11px;border-bottom:1px solid var(--line)}
.doc th{color:var(--faint);font-size:11.5px;letter-spacing:.1em;text-transform:uppercase;font-weight:650}
.doc td code{font-size:12.5px;background:var(--card2);padding:2px 7px;border-radius:6px}
/* ── flow diagram ── */
.flow{position:relative;display:grid;grid-template-columns:205px 1fr 205px;gap:30px;align-items:center;margin:38px 0 4px}
.flow-svg{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;overflow:visible}
.flow-svg .gs1{stop-color:var(--accent)}
.flow-svg .gs2{stop-color:var(--accent2)}
.fline{fill:none;stroke:var(--line2);stroke-width:1.5;opacity:.5;transition:opacity .2s,stroke-width .2s}
.flow.hot .fline{opacity:.18}
.fline.lit{stroke:url(#flow-grad);opacity:1;stroke-width:2.2;
  filter:drop-shadow(0 0 6px color-mix(in srgb,var(--accent) 55%,transparent))}
.flow-side{display:flex;flex-direction:column;gap:14px;position:relative;z-index:1}
.fpill{background:var(--card);border:1px solid var(--line);border-radius:13px;padding:12px 15px;
  transition:border-color .2s,box-shadow .2s,transform .2s}
.fpill:hover{border-color:color-mix(in srgb,var(--accent) 35%,var(--line))}
.fpill b{display:block;font-size:14px;letter-spacing:-.01em}
.fpill small{display:block;margin-top:2px;font-family:var(--mono);font-size:10.5px;color:var(--faint);letter-spacing:.04em}
.fpill.lit{border-color:color-mix(in srgb,var(--accent) 60%,var(--line));transform:translateY(-1px);
  box-shadow:0 14px 34px -20px color-mix(in srgb,var(--accent) 50%,transparent)}
.flow-hub{position:relative;z-index:1;background:linear-gradient(180deg,color-mix(in srgb,var(--accent) 8%,var(--card)),var(--card));
  border:1px solid color-mix(in srgb,var(--accent) 32%,var(--line));border-radius:18px;padding:22px 24px;
  box-shadow:0 30px 80px -42px color-mix(in srgb,var(--accent) 40%,transparent)}
.flow-hub h3{margin:0;font-size:17px;letter-spacing:-.02em}
.hub-badge{font-family:var(--mono);font-size:11px;color:var(--accent);white-space:nowrap;
  border:1px solid color-mix(in srgb,var(--accent) 45%,var(--line2));border-radius:999px;padding:4px 11px}
.hub-head{display:flex;justify-content:space-between;align-items:center;gap:12px}
.hub-label{font-family:var(--mono);font-size:10px;letter-spacing:.16em;color:var(--faint);text-transform:uppercase;margin:18px 0 9px}
.hub-chips{display:flex;gap:8px;flex-wrap:wrap}
.chip{font-family:var(--mono);font-size:11.5px;color:var(--muted);border:1px solid var(--line2);border-radius:999px;
  padding:4px 12px;transition:color .2s,border-color .2s,background .2s}
.chip.lit{color:var(--accent);border-color:color-mix(in srgb,var(--accent) 55%,var(--line2));
  background:color-mix(in srgb,var(--accent) 12%,transparent)}
.hub-feats{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-top:16px}
.feat{display:flex;align-items:center;gap:8px;border:1px solid var(--line);border-radius:10px;padding:9px 12px;
  font-size:12.5px;color:var(--muted)}
.feat::before{content:"";flex:0 0 6px;width:6px;height:6px;border-radius:50%;
  background:linear-gradient(135deg,var(--accent),var(--accent2))}
@media(max-width:860px){
  .flow{grid-template-columns:150px 1fr 150px;gap:18px}
  .hub-feats{grid-template-columns:repeat(2,1fr)}
}
@media(max-width:720px){
  .flow{grid-template-columns:1fr;gap:16px}
  .flow-svg{display:none}
  .flow-side{flex-direction:row;flex-wrap:wrap;justify-content:center}
}
/* ── account ── */
.acct{display:grid;grid-template-columns:1fr 330px;gap:18px;align-items:start;padding:34px 0}
@media(max-width:940px){.acct{grid-template-columns:1fr}}
.who{display:flex;align-items:center;gap:14px;margin:0 0 24px}
.who .av{width:46px;height:46px;border-radius:13px;background:linear-gradient(135deg,var(--accent),var(--accent2));
  display:grid;place-items:center;color:#06070b;font-weight:750;box-shadow:0 8px 20px -10px var(--accent)}
.who h1{margin:0;font-size:21px;letter-spacing:-.02em}
.who p{margin:2px 0 0;color:var(--muted);font-size:13.5px}
.panel{background:var(--card);border:1px solid var(--line);border-radius:15px;margin-bottom:16px;overflow:hidden}
.panel .ph{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:15px 19px;border-bottom:1px solid var(--line)}
.panel .ph h3{margin:0;font-size:15px}
.panel .pb{padding:19px}
.meter{margin-bottom:16px}
.meter:last-child{margin-bottom:0}
.meter .top{display:flex;justify-content:space-between;font-size:13px;color:var(--muted);margin-bottom:6px}
.meter .bar{height:8px;border-radius:99px;background:var(--bg2);overflow:hidden;border:1px solid var(--line)}
.meter .fill{height:100%;background:linear-gradient(90deg,var(--accent),var(--accent2))}
.meter .fill.hot{background:linear-gradient(90deg,var(--warn),var(--danger))}
table.t{width:100%;border-collapse:collapse;font-size:13.5px}
table.t th{text-align:left;padding:8px 10px;color:var(--faint);font-size:11px;letter-spacing:.09em;text-transform:uppercase;font-weight:650;border-bottom:1px solid var(--line)}
table.t td{padding:10px;border-bottom:1px solid var(--line);color:var(--muted)}
table.t td:first-child{color:var(--text);font-family:var(--mono);font-size:12.5px}
table.t tr:last-child td{border-bottom:none}
.keybox{display:flex;gap:10px;align-items:center;margin-bottom:14px;flex-wrap:wrap}
.keybox code{flex:1;min-width:220px;background:var(--bg2);border:1px dashed color-mix(in srgb,var(--ok) 45%,var(--line));
  color:var(--ok);padding:12px;border-radius:10px;font-size:12.5px;word-break:break-all}
.row{display:flex;gap:10px;flex-wrap:wrap;align-items:flex-end}
.row .grow{flex:1;min-width:180px}
.muted{color:var(--muted)}
.small{font-size:13px}
.mt{margin-top:14px}
/* ── models ── */
.msearch{display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin:20px 0 16px}
.msearch input{flex:1 1 240px;background:var(--bg2);border:1px solid var(--line2);border-radius:var(--radius-s);
  padding:11px 13px;color:var(--text);font:inherit;font-size:14px;transition:border-color .15s,box-shadow .15s}
.msearch input:focus{outline:none;border-color:var(--accent);box-shadow:0 0 0 3px color-mix(in srgb,var(--accent) 22%,transparent)}
.chipbtn{border:1px solid var(--line2);background:transparent;color:var(--muted);border-radius:999px;
  padding:6px 14px;font:inherit;font-size:13px;cursor:pointer;transition:border-color .15s,color .15s,background .15s}
.chipbtn:hover{color:var(--text);border-color:color-mix(in srgb,var(--accent) 45%,var(--line2))}
.chipbtn[aria-pressed="true"]{background:color-mix(in srgb,var(--accent) 16%,transparent);
  border-color:color-mix(in srgb,var(--accent) 50%,var(--line2));color:var(--text)}
.mtable{width:100%;border-collapse:collapse;font-size:13.5px}
.mtable th{text-align:left;padding:9px 12px;color:var(--faint);font-size:11px;letter-spacing:.1em;
  text-transform:uppercase;font-weight:650;border-bottom:1px solid var(--line2)}
.mtable td{padding:11px 12px;border-bottom:1px solid var(--line);vertical-align:top;color:var(--muted)}
.mtable tr:hover td{background:color-mix(in srgb,var(--text) 3%,transparent)}
.mtable tr[hidden]{display:none}
.mtable td.id{color:var(--text);font-family:var(--mono);font-size:12.5px;overflow-wrap:anywhere}
.mtable td.id .alt{font-family:var(--mono);font-size:11.5px;color:var(--faint);margin-top:3px}
.mtable td.num{text-align:right;font-family:var(--mono);white-space:nowrap;font-variant-numeric:tabular-nums}
.mtable .free{color:var(--ok)}
.mtable .no{color:var(--faint)}
.aliases{display:grid;grid-template-columns:repeat(2,1fr);gap:12px;margin:8px 0 4px}
@media(max-width:860px){.aliases{grid-template-columns:1fr}}
.alias{background:var(--card);border:1px solid var(--line);border-radius:13px;padding:15px 17px}
.alias b{font-family:var(--mono);font-size:13.5px;color:var(--accent)}
.alias .small{color:var(--muted);margin-top:4px}
@media (prefers-reduced-motion:reduce){
  *,*::before,*::after{transition:none !important;animation:none !important;scroll-behavior:auto !important}
}
`;

const ICON = {
  shield: '<path d="M12 3 4.5 6v6c0 4.4 3.1 8.2 7.5 9 4.4-.8 7.5-4.6 7.5-9V6L12 3Z"/><path d="m9 12 2.2 2.2L15.5 10"/>',
  route: '<circle cx="6" cy="6" r="2.4"/><circle cx="18" cy="18" r="2.4"/><path d="M8.4 6H14a4 4 0 0 1 0 8h-4a4 4 0 0 0 0 8h5.6"/>',
  key: '<circle cx="8" cy="12" r="3.6"/><path d="M11.6 12H21l-2 0"/><path d="M17 12v3"/>',
  chart: '<path d="M4 20V10"/><path d="M10 20V4"/><path d="M16 20v-7"/><path d="M22 20H2"/>'
};

function icon(name) {
  return '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" '
    + 'stroke-linecap="round" stroke-linejoin="round">' + ICON[name] + '</svg>';
}

function nav(site, active, user, selling) {
  const link = (href, label, key, extra) =>
    '<a href="' + href + '"' + (active === key ? ' class="on"' : (extra || '')) + '>' + label + '</a>';
  return '<header class="site"><div class="wrap">'
    + '<a class="brand" href="/"><span class="mark">' + esc((site.name || 'T').slice(0, 1).toUpperCase()) + '</span>' + esc(site.name) + '</a>'
    + '<nav class="top">'
    + link('/models', 'Models', 'models', ' class="hide-sm"')
    + link('/docs', 'Docs', 'docs', ' class="hide-sm"')
    + (selling ? link('/pricing', 'Pricing', 'pricing', ' class="hide-sm"') : '')
    + (user
      ? '<a class="btn small secondary" href="/account">Account</a>'
      : selling
        ? '<a class="btn small secondary" href="/login">Sign in</a><a class="btn small primary" href="/signup">Get a free key</a>'
        : '<a class="btn small secondary" href="/login">Sign in</a>')
    + '</nav></div></header>';
}

function shell({ site, user, active, title, description, body, selling }) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light dark">
<title>${esc(title)} · ${esc(site.name)}</title>
<meta name="description" content="${esc(description || '')}">
<style>${CSS}</style>
</head>
<body>
${nav(site, active, user, selling)}
${body}
<footer class="site"><div class="wrap">
  <span>${esc(site.name)}</span>
  <a href="/models">Models</a>
  <a href="/docs">API docs</a>
  ${selling ? '<a href="/pricing">Pricing</a>' : ''}
  ${user ? '<a href="/account">Account</a>' : (selling ? '<a href="/login">Sign in</a>' : '<a href="/login">Sign in</a>')}
  <span class="fin">${esc(site.origin)}</span>
</div></footer>
<script>
(function(){
  document.addEventListener('click', function(e){
    var b = e.target.closest('[data-copy]');
    if (!b) return;
    navigator.clipboard.writeText(b.getAttribute('data-copy')).then(function(){
      var old = b.textContent; b.textContent = 'Copied'; setTimeout(function(){ b.textContent = old; }, 1400);
    });
  });
})();
</script>
</body>
</html>`;
}

/* ---------------- landing ---------------- */

export function landingPage({ site, user, stats, access }) {
  const models = compact(stats.models);
  // PRIVATE BY DEFAULT. A gateway mid-setup serves nothing, and one that is
  // not selling should not look like a shop: the counts appear only once
  // there is something to count, and the sell-side funnel only when signups
  // are open (Settings → Access).
  const empty = !stats.providers;
  const selling = access.public_signup === '1';
  const body = `
<div class="wrap">
  <section class="hero-grid">
    <div>
      <div class="eyebrow">${selling
        ? (empty ? 'OpenAI-compatible gateway' : 'OpenAI-compatible · ' + esc(stats.providers) + ' providers · ' + esc(models) + ' models')
        : 'Private gateway · OpenAI-compatible'}</div>
      <h1>Every model.<br><span class="grad">One endpoint.</span></h1>
      <p class="lede">${empty
        ? 'One OpenAI-compatible URL for every model this gateway serves. When a provider is busy or its free tier runs out, the router moves to the next one and the request still answers.'
        : 'Sign up, take a key, and call ' + esc(models) + ' models through ' + esc(stats.providers) + ' upstream providers on one OpenAI-compatible URL. When a provider is busy or its free tier runs out, the router moves to the next one and the request still answers.'}</p>
      <div class="cta">
        ${selling && !user ? '<a class="btn primary" href="/signup">Get your free key</a>' : ''}
        ${user ? '<a class="btn primary" href="/account">Your account</a>' : ''}
        <a class="btn secondary" href="/models">Browse ${empty ? 'the models' : esc(models) + ' models'}</a>
        <a class="btn secondary" href="/docs">Read the docs</a>
      </div>
      <p class="note">${selling
        ? ('No card. No trial.' + (stats.free ? ' ' + esc(compact(stats.free)) + ' models at $0.' : ''))
        : 'This gateway is private — keys are issued by the operator.'}</p>
    </div>
    <div class="term">
      <div class="bar"><i></i><i></i><i></i><span>POST /v1/chat/completions</span></div>
<pre><span class="c">$</span> curl -X POST ${esc(site.origin)}/v1/chat/completions \\
    -H <span class="s">"Authorization: Bearer YOUR_KEY"</span> \\
    -d <span class="s">'{"model":"auto",
         "messages":[{"role":"user","content":"Hi"}]}'</span>

<span class="c">→</span> served by <span class="k">${esc(stats.example || 'auto')}</span> · failover across ${empty ? 'the upstream providers' : esc(stats.providers) + ' providers'}</pre>
    </div>
  </section>

  ${empty || !selling ? '' : `
  <div class="stats">
    <div><b>${esc(stats.providers)}</b><span>providers</span></div>
    <div><b>${esc(models)}</b><span>models</span></div>
    <div><b>${esc(compact(stats.free))}</b><span>free models</span></div>
    <div><b>4</b><span>API protocols</span></div>
  </div>`}

  <section class="block">
    <h2 class="sec">One key, many providers</h2>
    <p class="sec">The gateway owns no models and rents no GPUs. Every request is forwarded to an upstream provider's own
      API, and a failure on one is not a failure for you.</p>
    <div class="cards">
      <div class="card"><div class="ico">${icon('route')}</div><h3>Automatic failover</h3>
        <p>A rate limit, a dead key or a 5xx moves the request to the next provider mid-flight. A stream that has already
          started answering is never silently restarted, because a second answer from a different model is worse than an
          honest error.</p></div>
      <div class="card"><div class="ico">${icon('key')}</div><h3>Four protocols, one URL</h3>
        <p>OpenAI chat completions, Anthropic messages, the OpenAI Responses protocol Codex speaks, and Gemini's
          generateContent. Point Claude Code, Cursor, Codex, Gemini CLI, the OpenAI SDK or anything else that speaks one
          of those at the same base URL.</p></div>
      <div class="card"><div class="ico">${icon('chart')}</div><h3>Yours, and measured</h3>
        <p>Your usage is metered per account, summed across every key, and readable at any time without opening a
          dashboard. ${selling ? 'The free plan needs no card.' : ''}</p></div>
    </div>
  </section>

  <section class="block">
    <h2 class="sec">Start in under a minute</h2>
    <p class="sec">${selling ? 'Create an account, copy the key it gives you, and set one base URL. Nothing to install.'
      : 'Get a key from the operator, set one base URL, and you are done. Nothing to install.'}</p>
    <div class="cards">
      <div class="card"><h3>1 · ${selling ? 'Sign up' : 'Get a key'}</h3><p>${selling
        ? 'Email and a password. The first key is issued immediately — there is no approval step and no card.'
        : 'The operator issues keys (no self-serve signup here). Ask for one, paste it into your client.'}</p></div>
      <div class="card"><h3>2 · Point your client</h3><p>Base URL <code>${esc(site.origin)}/v1</code>. Any OpenAI-compatible SDK,
        agent or tool works unchanged.</p></div>
      <div class="card"><h3>3 · Ask for <code>prism</code></h3><p>Let the router choose and fail over, or pin an exact
        model by name. <code>/v1/models</code> lists what this gateway serves right now.</p></div>
    </div>
  </section>

  ${selling ? `
  <section class="block">
    <h2 class="sec">Free, and honest about it</h2>
    <p class="sec">The free plan is rationed, not a paywall with a number on it: enough for real work, bounded so one
      caller cannot spend the allowance everyone shares.</p>
    <div class="note-box">
      ${esc(compact(access.free_requests_per_day))} requests and ${esc(compact(access.free_tokens_per_day))} tokens per rolling 24 hours,
      ${esc(compact(access.max_input_tokens))} input tokens per request.
      <a href="/pricing">See all limits</a>.
    </div>
  </section>` : `
  <section class="block">
    <h2 class="sec">Private, on purpose</h2>
    <p class="sec">This gateway is not a storefront: accounts and plans are switched off, and every key in circulation was
      issued by the operator. The services behind it, and the traffic they serve, stay on the operator's own accounts.</p>
  </section>`}
</div>`;
  return shell({
    site, user, active: 'home', selling,
    title: selling ? 'Free LLM API — every model, one endpoint' : 'One endpoint for every model this gateway serves',
    description: 'An OpenAI-compatible LLM API with automatic failover across many providers.' + (selling ? ' Free key, no card.' : ''),
    body
  });
}

/* ---------------- pricing ---------------- */

export function pricingPage({ site, user, access, paystackOn }) {
  const price = priceLabel(access.pro_price_minor, access.pro_currency);
  const body = `
<div class="wrap" style="padding-top:44px">
  <div class="eyebrow">Pricing</div>
  <h1 style="font-size:clamp(30px,4.6vw,44px);letter-spacing:-.035em;margin:10px 0 8px">Free to start. ${esc(price)} for headroom.</h1>
  <p class="sec">Every number below is rendered from the constant that enforces it, so this page cannot drift out of
    date with what the gateway actually does.</p>

  <div class="plans">
    <div class="plan">
      <span class="pill free">Free</span>
      <div class="price">$0<small> / forever</small></div>
      <p class="muted small" style="margin:0">One key, every model the gateway serves today.</p>
      <ul>
        <li><span>Requests</span><b>${esc(compact(access.free_requests_per_day))} / 24h</b></li>
        <li><span>Tokens (in + out)</span><b>${esc(compact(access.free_tokens_per_day))} / 24h</b></li>
        <li><span>Burst per address</span><b>${esc(compact(access.burst_rpm))} / min</b></li>
        <li><span>Max input per request</span><b>${esc(compact(access.max_input_tokens))}</b></li>
        <li><span>Max output per request</span><b>${esc(compact(access.max_output_tokens))}</b></li>
        <li><span>Keys per account</span><b>${esc(access.keys_per_account)}</b></li>
        <li><span>Card required</span><b>No</b></li>
      </ul>
      <a class="btn secondary" href="${user ? '/account' : '/signup'}" style="width:100%">${user ? 'Go to your account' : 'Get a free key'}</a>
    </div>

    <div class="plan pro">
      <span class="flag">Most headroom</span>
      <span class="pill pro">Pro</span>
      <div class="price">${esc(price)}<small> / ${esc(access.pro_days)} days</small></div>
      <p class="muted small" style="margin:0">The same models, without the daily ration.</p>
      <ul>
        <li><span>Daily request quota</span><b>None</b></li>
        <li><span>Fair use ceiling</span><b>${esc(compact(access.pro_tokens))} / ${esc(access.pro_days)}d</b></li>
        <li><span>Burst per address</span><b>${esc(compact(access.burst_rpm))} / min</b></li>
        <li><span>Max input per request</span><b>${esc(compact(access.max_input_tokens))}</b></li>
        <li><span>Max output per request</span><b>${esc(compact(access.max_output_tokens))}</b></li>
        <li><span>Renews by itself</span><b>No</b></li>
      </ul>
      ${paystackOn
        ? '<form method="POST" action="/billing/checkout"><button class="btn primary" type="submit" style="width:100%">' + (user ? 'Get Pro' : 'Sign in to get Pro') + '</button></form>'
        : '<div class="note-box" style="margin-top:auto">Payments are not configured on this deployment yet. Ask the operator for access.</div>'}
    </div>
  </div>

  <section class="block">
    <h2 class="sec">Why free, and why the limits exist</h2>
    <p class="sec">This gateway owns no models. Every request goes to an upstream provider's own tier, and when that
      provider is busy the router fails over to the next. That is the entire model, and it is also the entire limitation:
      you are sharing an allowance, not buying one.</p>
    <div class="cards">
      <div class="card"><h3>The quota is per account</h3><p>Usage is summed across every key on the account. Counting per
        key would make the budget resettable in ten seconds by minting another one, so keys are credentials, not
        allowances.</p></div>
      <div class="card"><h3>Rolling, not midnight</h3><p>The window is the last 24 hours, not a calendar day. Capacity comes
        back gradually through the day, and a caller who spends everything at 23:50 is not handed a fresh budget ten
        minutes later.</p></div>
      <div class="card"><h3>Check it yourself</h3><p><code>GET /v1/quota</code> with your key returns the plan, both
        budgets, what is used, and when it starts coming back. No dashboard required.</p></div>
    </div>
  </section>

  <section class="block">
    <h2 class="sec">What Pro is not</h2>
    <p class="sec">It does not make a provider answer when it is down, and it is not an uptime guarantee. It removes this
      gateway's own daily ration and raises the ceiling; failover across providers is what covers the rest.</p>
  </section>
</div>`;
  return shell({ site, user, active: 'pricing', selling: true, title: 'Pricing', description: 'Free plan limits and the Pro plan.', body });
}

/* ---------------- docs ---------------- */

/* ---------------- models ---------------- */

// The public catalogue: one row per model, however many services carry it.
//
// It is the page a buyer reads before signing up -- which models, how much
// context, free or paid, tools or not -- and every row is generated from what
// this gateway actually serves, so it cannot drift from the router. Clicking an
// id copies it, because the next thing the reader does is paste it into a
// request.
export function modelsPage({ site, user, selling, aliases, groups, stats, ownOnly, hosted }) {
  const total = groups.length;

  // The models this install sells, as the operator described them. A visitor is
  // buying this gateway, not the catalog: the name, the context and the price
  // here are the ones this install answers on, and the services behind a name
  // are counted rather than named.
  //
  // `prism` leads whenever there is something to route to. It is not an alias
  // and has no price of its own, but it is the one name that is always on
  // offer -- and the one a visitor should try first -- so leaving it off the
  // page would hide the gateway's best answer from the people reading it.
  const autoRow = stats.providers ? `<tr>
      <td class="id"><code data-copy="prism" title="Click to copy">prism</code>
        <div class="alt">the gateway picks — the best model for the task, big or small, and moves on when one is busy</div></td>
      <td class="num">—</td>
      <td class="num">see pricing</td>
      <td>every model it serves</td>
    </tr>` : '';
  const aliasRow = (a) => {
    const pairs = String(a.match || '').split(',').map((s) => s.trim()).filter(Boolean);
    const money = a.price_in || a.price_out ? '$' + a.price_in + ' / $' + a.price_out : 'see pricing';
    return `<tr>
      <td class="id"><code data-copy="${esc(a.alias)}" title="Click to copy">${esc(a.title || a.alias)}</code>
        ${a.title && a.title !== a.alias ? `<div class="alt">${esc(a.alias)}</div>` : ''}
        ${a.desc ? `<div class="alt">${esc(a.desc)}</div>` : ''}</td>
      <td class="num">${a.ctx ? Math.round(a.ctx / 1024) + 'k' : '—'}</td>
      <td class="num">${esc(money)}</td>
      <td>${pairs.length} provider${pairs.length === 1 ? '' : 's'}${pairs.length > 1 ? ' · moves on when one is busy' : ''}</td>
    </tr>`;
  };
  const aliasTable = (title, rowsHtml, intro) => `
  <section class="block">
    <h2 class="sec">${esc(title)}</h2>
    ${intro ? `<p class="sec" style="margin-bottom:12px">${intro}</p>` : ''}
    <table class="mtable">
      <thead><tr><th>Model</th><th style="text-align:right">Context</th><th style="text-align:right">Price / 1M</th><th>Behind it</th></tr></thead>
      <tbody>${rowsHtml}</tbody>
    </table>
  </section>`;
  // Prism is the one name a client is told to configure; the operator's own
  // models sit behind it under band tags (Strong / Mid / Small), and prism
  // routes to them tag-wise by task. The page mirrors that pipeline: prism
  // first, then one wrap per band. Untagged models keep their own section.
  // An install that tags nothing yet keeps the single combined table.
  const banded = (aliases || []).filter((a) => Array.isArray(a.bands) && a.bands.length);
  let mineSection = '';
  if (autoRow || (aliases || []).length) {
    const intro = `Ask for any of these with your key — <code>prism</code> needs no model name at all. If the service behind one is rate-limited
      or down, the same request moves to the next one carrying it — no retry, no model name to change.`;
    if (banded.length) {
      mineSection += aliasTable(esc(site.name) + ' models', autoRow, intro);
      for (const band of ['strong', 'mid', 'small']) {
        const rowsHtml = (aliases || []).filter((a) => Array.isArray(a.bands) && a.bands.includes(band)).map(aliasRow).join('');
        if (rowsHtml) mineSection += aliasTable(band[0].toUpperCase() + band.slice(1) + ' models', rowsHtml, '');
      }
      const untagged = (aliases || []).filter((a) => !Array.isArray(a.bands) || !a.bands.length);
      if (untagged.length) mineSection += aliasTable('More ' + esc(site.name) + ' models', untagged.map(aliasRow).join(''), '');
    } else {
      mineSection = aliasTable(esc(site.name) + ' models', autoRow + (aliases || []).map(aliasRow).join(''), intro);
    }
  }

  const rows = groups.map((g) => {
    const flags = [g.free ? 'free' : '', g.tools ? 'tools' : '', g.vision ? 'vision' : '', g.reasoning ? 'thinking' : '']
      .filter(Boolean).join(' ');
    const caps = [g.tools ? 'tools' : '', g.vision ? 'vision' : '', g.reasoning ? 'thinking' : ''].filter(Boolean);
    const rest = g.ids.slice(1);
    const price = g.free ? '$0' : (g.price_in || g.price_out)
      ? '$' + g.price_in + ' / $' + g.price_out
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
  <section class="hero" style="padding:52px 0 6px;text-align:left">
    <div class="eyebrow">${hosted ? 'one model · prism' : total ? esc(stats.providers) + ' providers · ' + esc(total) + ' models · ' + esc(stats.free) + ' free' : 'the catalogue is empty until the operator adds services'}</div>
    <h1 style="font-size:clamp(30px,4.6vw,46px);margin-top:12px">Models</h1>
    <p class="lede" style="margin:14px 0 0;max-width:740px">Every model this gateway serves, one row however many providers carry it.
      Use any id below with your key: if that provider is rate-limited or down, the same request moves to the next one carrying it.</p>
  </section>

  ${mineSection}
  ${!hosted && !total ? `<section class="block"><div class="note-box">Nothing here yet.
    This gateway has no services configured, so it is not serving any model — check back, or ask the operator.</div></section>` : ''}
  ${!mineSection && ownOnly && total ? `<section class="block"><div class="note-box">Nothing is on sale yet.
    This gateway has not published a model of its own — check back, or ask the operator for the name to use.</div></section>` : ''}

  ${ownOnly || !total ? '' : `<section class="block">
    <h2 class="sec" style="font-size:20px">Everything behind them</h2>
    <p class="sec" style="margin-bottom:12px">The catalog this install is built from: every model on every service it holds.
      A model switched off here is not offered, and neither is a service with no key.</p>
    <div class="msearch">
      <input id="mq" placeholder="Search a model, an id or a capability" autocomplete="off" aria-label="Search models">
      <button class="chipbtn" type="button" data-f="free" aria-pressed="false">Free</button>
      <button class="chipbtn" type="button" data-f="tools" aria-pressed="false">Tools</button>
      <button class="chipbtn" type="button" data-f="vision" aria-pressed="false">Vision</button>
      <span class="small muted" id="mcount">${total} models</span>
    </div>
    <table class="mtable">
      <thead><tr><th>Model id</th><th style="text-align:right">Context</th><th style="text-align:right">Price / 1M</th><th>Capabilities</th><th style="text-align:right">Providers</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>
    <div class="note-box mt">${esc(stats.free)} of ${esc(total)} models are $0 on a free tier.
      Point a client at <code>${esc(site.origin)}/v1</code> and use any id above as the model.</div>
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

export function docsPage({ site, user, access }) {
  const selling = access.public_signup === '1';
  const origin = esc(site.origin);
  // The same .term chrome the landing hero uses, so every example on the page
  // reads as one design with the storefront.
  const term = (label, code) => '<div class="term"><div class="bar"><i></i><i></i><i></i><span>' + label + '</span></div><pre>' + code + '</pre></div>';
  const body = `
<div class="wrap doc">
  <section class="hero docs">
    <div class="eyebrow">API reference</div>
    <h1>One key, <span class="grad">four protocols.</span></h1>
    <p class="lede">Everything on this page talks to the same base URL — <code>${origin}/v1</code> — with the same key.
      Pick the shape your client already speaks.</p>
    <div class="cta">
      <a class="btn secondary" href="/models">Browse the models</a>
      ${selling && !user ? '<a class="btn primary" href="/signup">Get a free key</a>' : ''}
      ${user ? '<a class="btn primary" href="/account">Your keys</a>' : ''}
    </div>
  </section>

  <div class="flow" id="flow">
    <svg class="flow-svg" id="flow-svg" aria-hidden="true"><defs>
      <linearGradient id="flow-grad" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" class="gs1"/><stop offset="1" class="gs2"/>
      </linearGradient>
    </defs></svg>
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
        while (svg.lastChild && svg.lastChild.tagName !== 'defs') svg.removeChild(svg.lastChild);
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
    </script>
  </div>

  <div class="cards four">
    <a class="card" href="#openai"><h3>OpenAI</h3><p><code>/v1/chat/completions</code><br>Chat, streaming and embeddings — every OpenAI SDK, unchanged.</p></a>
    <a class="card" href="#anthropic"><h3>Anthropic</h3><p><code>/v1/messages</code><br>The messages API Claude Code and the Anthropic SDKs speak.</p></a>
    <a class="card" href="#responses"><h3>Responses</h3><p><code>/v1/responses</code><br>The OpenAI Responses protocol — what Codex CLI sends.</p></a>
    <a class="card" href="#gemini"><h3>Gemini</h3><p><code>:generateContent</code><br>Gemini's own shape, for the Gemini SDKs and CLI.</p></a>
  </div>

  <section class="block" id="auth">
    <h2 class="sec">Authentication</h2>
    <p class="sec">Send the key as a bearer token. <code>x-api-key</code> is accepted too, because half the Anthropic
      tooling sends it there. A missing or revoked key is a <code>401</code>.</p>
    ${term('Authorization header', 'Authorization: Bearer tmx_...')}
  </section>

  <section class="block" id="endpoints">
    <h2 class="sec">Endpoints</h2>
    <table>
      <tr><th>Method</th><th>Path</th><th>What it is</th></tr>
      <tr><td><code>POST</code></td><td><code>/v1/chat/completions</code></td><td>OpenAI chat completions, streaming included</td></tr>
      <tr><td><code>POST</code></td><td><code>/v1/messages</code></td><td>Anthropic messages (Claude Code speaks this)</td></tr>
      <tr><td><code>POST</code></td><td><code>/v1/messages/count_tokens</code></td><td>Token estimate, no inference</td></tr>
      <tr><td><code>POST</code></td><td><code>/v1/responses</code></td><td>OpenAI Responses protocol (Codex CLI)</td></tr>
      <tr><td><code>POST</code></td><td><code>/v1beta/models/&lt;model&gt;:generateContent</code></td><td>Gemini — also <code>:streamGenerateContent</code> and <code>:countTokens</code></td></tr>
      <tr><td><code>POST</code></td><td><code>/v1/embeddings</code></td><td>Embeddings — a named model, not <code>prism</code></td></tr>
      <tr><td><code>GET</code></td><td><code>/v1/models</code></td><td>What this gateway serves right now</td></tr>
      <tr><td><code>GET</code></td><td><code>/v1/quota</code></td><td>Your plan, both budgets, and what is used</td></tr>
    </table>
    <p class="small muted">The base URL differs by client: OpenAI SDKs want it to end in <code>/v1</code>; Claude Code adds
      <code>/v1/messages</code> itself and must be given the bare origin.</p>
  </section>

  <section class="block" id="openai">
    <h2 class="sec">OpenAI — chat completions</h2>
    ${term('POST /v1/chat/completions', `curl ${origin}/v1/chat/completions \\
  -H <span class="s">"Authorization: Bearer $KEY"</span> \\
  -H <span class="s">"Content-Type: application/json"</span> \\
  -d <span class="s">'{"model":"auto","messages":[{"role":"user","content":"Hello!"}]}'</span>`)}
    <p>Ask for <code>"model": "auto"</code> and the router picks, fails over, and tells you which model actually answered
      in the <code>model</code> field and the <code>x-tiermux-model</code> header. Name an exact model (or one of this
      gateway's aliases) to pin it.</p>
    <h3>Streaming</h3>
    ${term('POST /v1/chat/completions · stream', `curl -N ${origin}/v1/chat/completions \\
  -H <span class="s">"Authorization: Bearer $KEY"</span> \\
  -H <span class="s">"Content-Type: application/json"</span> \\
  -d <span class="s">'{"model":"auto","stream":true,"messages":[{"role":"user","content":"Count to five"}]}'</span>`)}
  </section>

  <section class="block" id="anthropic">
    <h2 class="sec">Anthropic — Claude Code</h2>
    <p class="sec">Two environment variables and Claude Code runs on this gateway, <code>/v1/messages</code> included.</p>
    ${term('shell', `export <span class="k">ANTHROPIC_BASE_URL</span>=${origin}
export <span class="k">ANTHROPIC_AUTH_TOKEN</span>=$KEY
<span class="c">$</span> claude`)}
  </section>

  <section class="block" id="responses">
    <h2 class="sec">Codex CLI — Responses</h2>
    ${term('~/.codex/config.toml', `[model_providers.gateway]
name = <span class="s">"gateway"</span>
base_url = <span class="s">"${origin}/v1"</span>
env_key = <span class="s">"GATEWAY_API_KEY"</span>
wire_api = <span class="s">"responses"</span>`)}
  </section>

  <section class="block" id="gemini">
    <h2 class="sec">Gemini SDK</h2>
    <p class="sec">The same key, the same models, in Gemini's own shape. Point the SDK's base URL at
      <code>${origin}</code>; the key goes in <code>x-goog-api-key</code> (or <code>?key=</code>), which is
      what the Gemini libraries send.</p>
    ${term('POST /v1beta/models/auto:generateContent', `curl <span class="s">"${origin}/v1beta/models/auto:generateContent"</span> \\
  -H <span class="s">"x-goog-api-key: $KEY"</span> \\
  -H <span class="s">"Content-Type: application/json"</span> \\
  -d <span class="s">'{"contents":[{"role":"user","parts":[{"text":"Hello!"}]}]}'</span>`)}
    <p class="small muted">Streaming is the <code>:streamGenerateContent</code> action; system instructions, images,
      function calls and their responses are translated to the same OpenAI-shaped request the other surfaces use.
      <code>safetySettings</code> and <code>responseSchema</code> have no portable equivalent and are dropped.</p>
  </section>

  <section class="block" id="limits">
    <h2 class="sec">Quota and limits</h2>
    ${term('GET /v1/quota', `curl ${origin}/v1/quota -H <span class="s">"Authorization: Bearer $KEY"</span>

{
  <span class="k">"plan"</span>: <span class="s">"free"</span>,
  <span class="k">"window_hours"</span>: 24,
  <span class="k">"requests"</span>: { "used": 12, "limit": ${access.free_requests_per_day} },
  <span class="k">"tokens"</span>:   { "used": 48211, "limit": ${access.free_tokens_per_day} },
  <span class="k">"max_input_tokens"</span>: ${access.max_input_tokens},
  <span class="k">"max_output_tokens"</span>: ${access.max_output_tokens}
}`)}
    <table>
      <tr><th>Free</th><th>Value</th></tr>
      <tr><td>Requests</td><td><code>${esc(compact(access.free_requests_per_day))} / 24h</code></td></tr>
      <tr><td>Tokens</td><td><code>${esc(compact(access.free_tokens_per_day))} / 24h</code></td></tr>
      <tr><td>Burst per address</td><td><code>${esc(compact(access.burst_rpm))} / min</code></td></tr>
    </table>
  </section>

  <section class="block" id="errors">
    <h2 class="sec">Errors</h2>
    <table>
      <tr><th>Status</th><th>Meaning</th></tr>
      <tr><td><code>400</code></td><td>Malformed request, or the prompt is larger than the plan's input ceiling</td></tr>
      <tr><td><code>401</code></td><td>Missing, wrong or revoked key</td></tr>
      <tr><td><code>402</code></td><td>Payment not completed (billing callback only)</td></tr>
      <tr><td><code>403</code></td><td>The account is suspended, or signups are closed</td></tr>
      <tr><td><code>404</code></td><td>No route for that model name — call <code>/v1/models</code></td></tr>
      <tr><td><code>429</code></td><td>A budget ran out. The message names which one; <code>Retry-After</code> says when it starts coming back</td></tr>
      <tr><td><code>5xx</code></td><td>The gateway could not reach any upstream. The body says what each attempt did</td></tr>
    </table>
  </section>
</div>`;
  return shell({ site, user, active: 'docs', selling, title: 'API docs', description: 'Endpoints, examples and limits.', body });
}

/* ---------------- signup / login ---------------- */

export function signupPage({ site, user, access, error }) {
  if (access.public_signup !== '1') {
    return shell({
      site, user, active: 'signup', title: 'Signups closed',
      body: `<div class="auth"><div class="pane"><h1>Signups are closed</h1>
        <p class="sub">This gateway is not taking new accounts right now. Ask the operator for a key.</p>
        <a class="btn secondary" href="/login" style="width:100%">I already have an account</a></div></div>`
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
    <button class="btn primary" type="submit">Create account</button>
  </form>
  <div class="swap">Already have one? <a href="/login">Sign in</a></div>
</div></div>`;
  return shell({ site, user, active: 'signup', selling: true, title: 'Get a free key', body });
}

export function loginPage({ site, user, access, error }) {
  const body = `
<div class="auth"><div class="pane">
  <h1>Sign in</h1>
  <p class="sub">Your keys, your usage and your plan.</p>
  ${error ? '<div class="alert err" role="alert">' + esc(error) + '</div>' : ''}
  <form method="POST" action="/login">
    <label class="field">Email<input name="email" type="email" required autocomplete="email" autofocus></label>
    <label class="field">Password<input name="password" type="password" required autocomplete="current-password"></label>
    <button class="btn primary" type="submit">Sign in</button>
  </form>
  <div class="swap">No account yet? <a href="/signup">Get a free key</a></div>
</div></div>`;
  return shell({ site, user, active: 'login', selling: access && access.public_signup === '1', title: 'Sign in', body });
}

export function noticePage({ site, user, title, message }) {
  return shell({
    site, user, title,
    body: `<div class="auth"><div class="pane"><h1>${esc(title)}</h1>
      <p class="sub">${esc(message)}</p>
      <a class="btn secondary" href="/" style="width:100%">Back</a></div></div>`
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
        + '<div class="pb"><p class="small muted" style="margin:0 0 10px">Copy it now. Only a hash is stored, so this is the last time it can be shown.</p>'
        + '<div class="keybox"><code id="freshKey">' + esc(flashKey) + '</code>'
        + '<button class="btn small secondary" type="button" data-copy="' + esc(flashKey) + '">Copy</button></div></div></div>' : ''}

      <div class="who">
        <div class="av">${esc((user.name || user.email || '?').slice(0, 1).toUpperCase())}</div>
        <div><h1>${esc(user.name || user.email)}</h1>
          <p>${esc(user.email)} · <span class="pill ${pro ? 'pro' : 'free'}">${pro ? 'Pro' : 'Free'}</span>
          ${pro && quota.expires_at ? ' until ' + esc(new Date(quota.expires_at).toLocaleDateString()) : ''}</p></div>
      </div>

      <div class="panel"><div class="ph"><h3>Usage</h3><span class="small muted">rolling ${esc(quota.window_hours)}h</span></div>
        <div class="pb">
          ${meter('Requests', quota.requests.used, quota.requests.limit, 'requests')}
          ${meter('Tokens (in + out)', quota.tokens.used, quota.tokens.limit, 'tokens')}
          <p class="small muted" style="margin:14px 0 0">Per request: up to ${esc(compact(quota.max_input_tokens))} input
            and ${esc(compact(quota.max_output_tokens))} output tokens. The budget is per account, summed over every key,
            and refills an hour at a time.</p>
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
        <p class="small muted" style="margin:0 0 8px">Base URL for OpenAI-compatible clients:</p>
        <div class="keybox"><code>${esc(site.origin)}/v1</code>
          <button class="btn small secondary" type="button" data-copy="${esc(site.origin)}/v1">Copy</button></div>
        <pre style="background:var(--bg2);border:1px solid var(--line);border-radius:10px;padding:12px;overflow:auto;font-size:12.5px;margin:12px 0 0">curl ${esc(site.origin)}/v1/chat/completions \\
  -H "Authorization: Bearer YOUR_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"model":"auto","messages":[{"role":"user","content":"Hello!"}]}'</pre>
        <p class="small muted" style="margin:12px 0 0">Full examples: <a href="/docs">API docs</a>.</p>
      </div></div>

      ${orders.length ? '<div class="panel"><div class="ph"><h3>Orders</h3></div><div class="pb">'
        + '<table class="t"><tr><th>Reference</th><th>Amount</th><th>Status</th><th>Date</th></tr>' + orderRows + '</table></div></div>' : ''}
    </div>

    <div>
      <div class="panel"><div class="ph"><h3>Plan</h3><span class="pill ${pro ? 'pro' : 'free'}">${pro ? 'Pro' : 'Free'}</span></div>
        <div class="pb">
          <p class="small muted" style="margin:0 0 12px">${pro
            ? 'No daily request quota. The token ceiling is ' + esc(compact(quota.tokens.limit)) + ' over ' + esc(quota.window_hours) + ' hours.'
            : esc(compact(access.free_requests_per_day)) + ' requests and ' + esc(compact(access.free_tokens_per_day)) + ' tokens per rolling 24 hours.'}</p>
          ${paystackOn
            ? '<form method="POST" action="/billing/checkout"><button class="btn primary" type="submit" style="width:100%">'
              + (pro ? 'Extend by ' : 'Get Pro — ') + esc(priceLabel(access.pro_price_minor, access.pro_currency)) + '</button></form>'
            : '<div class="note-box small">Payments are not set up on this deployment. Ask the operator to raise your plan.</div>'}
          <p class="small muted" style="margin:12px 0 0"><a href="/pricing">What each plan includes</a></p>
        </div></div>

      <div class="panel"><div class="ph"><h3>Account</h3></div><div class="pb">
        <p class="small muted" style="margin:0 0 12px">${esc(user.email)}</p>
        <form method="POST" action="/logout"><button class="btn secondary" type="submit" style="width:100%">Sign out</button></form>
      </div></div>
    </div>
  </div>
</div>`;
  return shell({ site, user, active: 'account', selling: access.public_signup === '1', title: 'Account', body });
}
