// Dashboard behaviour, shipped as a string and inlined into the page.
//
// No framework and no build step: the whole panel is a handful of render
// functions over one /panel/api/state payload. That keeps the Workers bundle
// small and means the Docker image needs no asset pipeline either.
export const CLIENT = String.raw`
(function () {
  var state = {
    data: null, tab: 'overview', logs: [], conn: 'poll',
    // Accordions default closed: with 27 services an all-open page is a wall of
    // key fields, and the two that actually need one are lost in it.
    openSvc: {}, modelSearch: '', modelFlags: {}, modelCtx: '', modelCost: '', modelBand: '', modelSort: '',
    modelProvider: '', svcSearch: '', svcFilter: '',
    logQuery: '', logStatus: '', logFormat: '', logStream: false, logBusy: false, logOpen: {},
    logRequested: '', logNames: [],
    reports: null, reportBusy: false, reportError: '', reportQuery: '', reportSection: 'models',
    // Settings is one page per concern: general (catalog + routing), access
    // (the site, plans, payments), behaviour (read-only) and maintenance.
    settingsTab: 'general',
    agent: 'kilo', freshKey: null, customForm: null,
    // Overview service-health view: what is serving beats what is waiting on a
    // key, but the operator can flip to the other two without leaving the page.
    ovHealth: 'serving',
    // The "My models" editor: one name of yours mapped onto an ordered chain of
    // provider/model pairs, picked from what the services under Services carry.
    // The picker's filters and its provider: pair -> ids shows only the
    // services the model was found on, and the search box the model ids.
    map: { name: '', strategy: 'ordered', selected: [], off: [], ids: true, editing: '', open: false,
      title: '', desc: '', ctx: '', priceIn: '', priceOut: '', tools: false, vision: false, reasoning: false, capsTouched: false,
      // Prism bands this model is tagged for: prism reaches it tag-wise.
      bands: [],
      // pair -> share of the traffic, only for pairs the operator weighted.
      // A chain with none behaves exactly as it did before weights existed.
      weights: {},
      // Across what is ticked, and the service list: whichever is not 'all'
      // wins. Unfiltered by default, so the editor opens on the whole chain.
      caps: {}, serve: 'any', cost: 'all', minCtx: '', sort: '', q: '' },
    aliasChainQuery: '', aliasChainSort: 'order', aliasChainOpen: Object.create(null),
    // The Fetch-model list under a route row: which name it belongs to and
    // every catalog pair carrying that name's model.
    fetchFor: '', fetchMatches: null,
    // Which route rows are opened up: a name is collapsed until toggled, so
    // the list reads as one summary line per model.
    col: {},
    // A key the admin pastes back in so every example on the page reads with
    // their real value. Held in this page only -- keys are stored as hashes,
    // so the gateway itself could not fill these in even if it wanted to.
    pastedKey: '',
    // The Playground: one real request through the gateway from the panel, so
    // "does any of this work" is answerable before a client is configured.
    play: { model: 'prism', prompt: '', system: '', maxTokens: 1024, temperature: '', reasoningEffort: '', pickerOpen: false, pickerQuery: '', pickerFocus: false, busy: false, showOpts: false, messages: [], atBottom: true, unseen: 0 },
    // The Router tab's unsaved draft, and the last decisions the worker took.
    routerDraft: null,
    routerTraces: null
  };

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function ico(paths, size) {
    var s = size || 15;
    return '<svg width="' + s + '" height="' + s + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + paths + '</svg>';
  }
  var ICON_COPY = '<rect x="9" y="9" width="12" height="12" rx="2.5"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>';
  var ICON_FETCH = '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>';
  var ICON_EDIT = '<path d="M17 3a2.83 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z"/>';
  var ICON_TRASH = '<path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>';
  var ICON_CHEVD = '<polyline points="6 9 12 15 18 9"/>';
  var ICON_CHEVR = '<polyline points="9 18 15 12 9 6"/>';
  var ICON_X = '<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>';
  var ICON_INFO = '<circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/>';
  // Overview KPI glyphs. Kept as 24x24 paths so ico() renders them like every
  // other panel icon -- no extra markup in the cards themselves.
  var ICO_REQ = '<path d="M3 3v18h18"/><path d="m6.5 15 3.5-4 3 3 5-6"/>';
  var ICO_CHECK = '<circle cx="12" cy="12" r="9"/><path d="m8.5 12 2.5 2.5 4.5-5"/>';
  var ICO_CLOCK = '<circle cx="12" cy="12" r="9"/><path d="M12 7.5V12l3 2"/>';
  var ICO_HASH = '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18"/><path d="M8 13h.01M12 13h.01M16 13h.01M8 16.5h8"/>';
  var ICO_COIN = '<circle cx="12" cy="12" r="9"/><path d="M15.5 9.4c-.8-1-1.9-1.6-3.3-1.6-1.8 0-3.2.9-3.2 2.2s1.4 2.1 3.2 2.1 3.2.9 3.2 2.2-1.4 2.2-3.2 2.2c-1.4 0-2.5-.6-3.3-1.6"/><path d="M12 5.8v12.4"/>';
  var ICO_SHIELD = '<path d="M12 2.5 20 6v6c0 5-3.4 8-8 9.5C7.4 20 4 17 4 12V6l8-3.5Z"/><path d="m9 12 2 2 4-4"/>';
  // An explanation kept behind its icon: the ⓘ sits beside the label it
  // belongs to, and the text opens under it only when asked — the form
  // itself stays one clean grid of fields.
  function infoBtn(text, style) {
    return '<button type="button" class="info-btn" data-info-toggle aria-label="More information" title="More information">' + ico(ICON_INFO) + '</button>' +
      '<span class="info-pop"' + (style ? ' style="' + style + '"' : '') + ' hidden>' + text + '</span>';
  }

  // Everything a chain chip knows about its pair, kept beside the render that
  // built it so a click can open the details without re-deriving the routing
  // state in the click handler. Keyed by model name + pair.
  var CHIPINFO = {};
  function chipInfo(pair, alias, idx, total, off, hit, ready, weight, strategy) {
    return {
      pair: pair, alias: alias, idx: idx, total: total, off: off,
      pname: hit ? hit.pname : '', provider: hit ? hit.provider : '',
      model: hit ? hit.model : pair, disp: hit ? hit.disp : '',
      free: hit ? hit.free : false, priceIn: hit ? hit.priceIn : 0, priceOut: hit ? hit.priceOut : 0,
      ctx: hit ? hit.ctx : 0, tools: hit ? hit.tools : false, vision: hit ? hit.vision : false,
      reasoning: hit ? hit.reasoning : false, ready: ready,
      keyless: hit ? hit.keyless : false, keys: hit ? hit.keys : 0,
      switchedOn: hit ? hit.switchedOn : true, baseUrl: hit ? hit.baseUrl : '', api: hit ? hit.api : '',
      weight: weight, strategy: strategy
    };
  }
  // A chain chip, opened up: the provider behind it, what it costs, what it
  // carries and whether it can answer right now — the facts the row keeps
  // too small to show. Reasoning effort is not catalog data (no provider
  // publishes per-effort limits), so the popup says what the gateway does
  // with it instead of inventing levels.
  function openChipPop(key) {
    var info = CHIPINFO[key];
    if (!info) return;
    var old = document.querySelector('.pop-veil');
    if (old) old.remove();
    function row(k, v) { return '<div class="pop-row"><span class="pop-k">' + esc(k) + '</span><span class="pop-v">' + v + '</span></div>'; }
    var supports = [['tools', info.tools], ['vision', info.vision], ['reasoning', info.reasoning]]
      .map(function (x) { return x[0] + ' ' + (x[1] ? 'yes' : 'no'); }).join(' · ');
    var price = info.free ? 'free'
      : (info.priceIn || info.priceOut ? '$' + info.priceIn + ' in / $' + info.priceOut + ' out, per 1M' : 'unknown');
    var keys = info.off ? 'switched off in this mapping — not tried by any request'
      : info.switchedOn === false ? 'service switched off'
      : info.keyless ? 'keyless endpoint — no key needed'
      : info.ready ? 'usable key ready (' + info.keys + ' in the pool)'
      : 'no usable key yet';
    var chain = info.off ? 'switched off here — outside the serving order'
      : '#' + info.idx + ' of ' + info.total + ' · ' + info.strategy + ' chain';
    var reasoning = info.reasoning
      ? 'supported — effort low / medium / high is forwarded to the provider exactly as the caller asks; the catalog carries no per-effort limits to show'
      : 'not supported';
    var veil = document.createElement('div');
    veil.className = 'pop-veil';
    veil.innerHTML = '<div class="pop-card" role="dialog" aria-modal="true" aria-label="Provider details">' +
      '<div class="pop-head"><span class="prov">' + esc(info.pname || info.provider || info.pair) + '</span><button class="pop-x" aria-label="Close">✕</button></div>' +
      row('Provider', esc(info.pname ? info.pname + ' (' + info.provider + ')' : (info.provider || '—'))) +
      row('Model', '<code>' + esc(info.model) + '</code>' + (info.disp && info.disp !== info.model ? ' <span class="faint">' + esc(info.disp) + '</span>' : '')) +
      row('Pair', '<code>' + esc(info.pair) + '</code>') +
      (info.baseUrl ? row('Endpoint', esc(info.baseUrl)) : '') +
      row('Price', esc(price)) +
      row('Context', esc(info.ctx ? String(info.ctx).replace(/\B(?=(\d{3})+(?!\d))/g, ',') + ' tokens' : 'unknown')) +
      row('Supports', esc(supports)) +
      row('Reasoning', esc(reasoning)) +
      row('Keys', esc(keys)) +
      row('Chain', esc(chain)) +
      (info.weight != null ? row('Weight', esc(String(info.weight))) : '') +
      row('Serves', '<code>' + esc(info.alias) + '</code>') +
      '</div>';
    document.body.appendChild(veil);
    function close() { veil.remove(); document.removeEventListener('keydown', onKey); }
    function onKey(ev) { if (ev.key === 'Escape') close(); }
    veil.addEventListener('click', function (ev) { if (ev.target === veil) close(); });
    var x = veil.querySelector('.pop-x');
    if (x) x.addEventListener('click', close);
    document.addEventListener('keydown', onKey);
  }
  function fmt(n) { return (n || 0).toLocaleString(); }
  // Tokens read better rounded: 1.2M, 340k, 980.
  function fmtTokens(n) {
    n = n || 0;
    if (n >= 1e6) return (Math.round(n / 1e5) / 10) + 'M';
    if (n >= 1e4) return Math.round(n / 1e3) + 'k';
    if (n >= 1e3) return (Math.round(n / 100) / 10) + 'k';
    return String(n);
  }
  function fmtUsd(n) {
    n = Number(n) || 0;
    if (n === 0) return '$0';
    if (n < 0.01) return '$' + n.toFixed(4);
    return '$' + n.toFixed(2);
  }
  function relTime(iso) {
    if (!iso) return 'never';
    var d = Math.round((Date.now() - Date.parse(iso)) / 1000);
    if (!isFinite(d)) return 'never';
    if (d < 0) return 'in ' + Math.abs(d) + 's';
    if (d < 60) return d + 's ago';
    if (d < 3600) return Math.round(d / 60) + 'm ago';
    if (d < 86400) return Math.round(d / 3600) + 'h ago';
    return Math.round(d / 86400) + 'd ago';
  }
  // The other direction: how long until an ISO time, for a clock the panel
  // shows on a switched-off key.
  function untilTime(iso) {
    var d = Math.round((Date.parse(iso) - Date.now()) / 1000);
    if (!isFinite(d) || d <= 0) return 'now';
    if (d < 60) return 'in ' + d + 's';
    if (d < 3600) return 'in ' + Math.round(d / 60) + 'm';
    if (d < 86400) return 'in ' + Math.round(d / 3600) + 'h';
    return 'in ' + Math.round(d / 86400) + 'd';
  }
  function initials(name) { return String(name || '?').replace(/[^a-z0-9]/gi, '').slice(0, 2); }

  function toast(text, isError) {
    var box = document.getElementById('toasts');
    var el = document.createElement('div');
    el.className = 'toast ' + (isError ? 'error' : 'ok');
    el.setAttribute('role', isError ? 'alert' : 'status');
    el.textContent = text;
    el.title = 'Click to dismiss';
    box.appendChild(el);
    var kill = function () {
      if (!el.parentNode) return;
      el.className += ' out';
      setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 160);
    };
    el.addEventListener('click', kill);
    setTimeout(kill, isError ? 7000 : 4000);
  }

  function api(path, opts) {
    opts = opts || {};
    return fetch(path, {
      method: opts.method || 'GET',
      headers: opts.body ? { 'content-type': 'application/json' } : {},
      body: opts.body ? JSON.stringify(opts.body) : undefined
    }).then(function (r) {
      if (r.status === 401) { location = '/panel/login'; throw new Error('signed out'); }
      return r.json().catch(function () { return {}; }).then(function (j) {
        if (!r.ok) throw new Error((j.error && j.error.message) || j.error || ('HTTP ' + r.status));
        return j;
      });
    });
  }

  // The last state payload, verbatim. A background refresh whose payload is
  // byte-identical changes nothing on screen, and rebuilding the DOM for it is
  // how the panel earned its reputation for jumping: every SSE 'changed'
  // event (one per logged request) used to re-render all 350 model cards.
  var lastRaw = null;
  function load() {
    return api('/panel/api/state').then(function (d) {
      try { lastRaw = JSON.stringify(d); } catch (_) { lastRaw = null; }
      state.data = d; render();
      if (state.tab === 'reports' && !state.reports && !state.reportBusy) refreshReports();
    })
      .catch(function (e) { toast(e.message, true); });
  }

  /* ================= shared bits ================= */

  var ICON = {
    search: '<circle cx="7.8" cy="7.8" r="4.8"/><path d="M11.4 11.4 15.5 15.5"/>',
    caret: '<path d="M6.5 3.5 12 9l-5.5 5.5"/>',
    warn: '<path d="M9 2.5 1.8 15.5h14.4L9 2.5Z"/><path d="M9 7v3.6"/>',
    arrow: '<path d="M3 9h12"/><path d="M11 5l4 4-4 4"/>',
    chart: '<path d="M2.5 15.5h13"/><path d="M5 15.5V9"/><path d="M9 15.5V5"/><path d="M13 15.5v-6"/>',
    bolt: '<path d="M7 2.5 3.5 10h3.6L6 15.5 12.5 7.5H9L10.2 2.5Z"/>',
    down: '<path d="M9 2v12.5"/><path d="m3.8 10 5.2 5.2L14.2 10"/>',
    send: '<path d="M2.5 9 15.5 3 12 15.5 9 10.2 2.5 9Z"/>',
    refresh: '<path d="M14.6 6.4A6.2 6.2 0 1 0 15.2 9"/><path d="M15.4 3.2v3.3h-3.3"/>',
    edit: '<path d="M11.5 3.4a1.9 1.9 0 0 1 2.7 2.7L6 14.3 3 15.2l.9-3 7.6-8.8Z"/>',
    trash: '<path d="M3 5h12"/><path d="M7 5V3.4h4V5"/><path d="M4.6 5l.7 9.6a1 1 0 0 0 1 .9h5.4a1 1 0 0 0 1-.9L13.4 5"/>',
    settings: '<line x1="2" y1="5" x2="16" y2="5"/><circle cx="6" cy="5" r="1.6" fill="currentColor" stroke="none"/><line x1="2" y1="9" x2="16" y2="9"/><circle cx="12" cy="9" r="1.6" fill="currentColor" stroke="none"/><line x1="2" y1="13" x2="16" y2="13"/><circle cx="8" cy="13" r="1.6" fill="currentColor" stroke="none"/>'
  };
  function svg(name, size, extra) {
    return '<svg width="' + (size || 14) + '" height="' + (size || 14) + '" viewBox="0 0 18 18" fill="none" ' +
      'stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"' +
      (extra || '') + '>' + ICON[name] + '</svg>';
  }
  function empty(title, hint) {
    return '<div class="empty"><div class="empty-title">' + esc(title) + '</div><div class="empty-hint">' + esc(hint) + '</div></div>';
  }
  function pageHead(title, sub, side) {
    return '<div class="phead"><div class="phead-main"><h1>' + esc(title) + '</h1>' +
      (sub ? '<p>' + sub + '</p>' : '') + '</div>' + (side ? '<div class="phead-side">' + side + '</div>' : '') + '</div>';
  }

  /* ================= overview ================= */

  // A tiny 24-hour trace behind the Requests card. Failures stack into the
  // same line, so a bad hour is a spike and needs no separate legend here.
  function sparkline(m) {
    if (!m || !m.total_24h || !m.buckets) return '';
    var b = m.buckets, n = b.length;
    var peak = Math.max.apply(null, b) || 1;
    var W = 100, H = 20;
    var pts = b.map(function (v, i) {
      return (i * W / (n - 1 || 1)).toFixed(1) + ',' + (H - Math.max(1, (v / peak) * (H - 2))).toFixed(1);
    }).join(' ');
    return '<svg class="kpi-spark" viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none" aria-hidden="true">' +
      '<polygon points="0,' + H + ' ' + pts + ' ' + W + ',' + H + '" fill="var(--accent-soft)" stroke="none"/>' +
      '<polyline points="' + pts + '" fill="none" stroke="var(--accent)" stroke-width="1.4" vector-effect="non-scaling-stroke"/></svg>';
  }

  function kpiCard(icon, tone, value, unit, label, sub, extra) {
    return '<div class="kpi' + (tone ? ' ' + tone : '') + '">' +
      '<div class="kpi-top"><span class="kpi-icon' + (tone ? ' ' + tone : '') + '">' + ico(icon) + '</span>' +
      '<span class="kpi-label">' + esc(label) + '</span></div>' +
      '<div class="kpi-value">' + value + (unit ? '<span class="unit">' + esc(unit) + '</span>' : '') + '</div>' +
      (extra || '') + '<div class="kpi-sub">' + sub + '</div></div>';
  }

  // Reachable the way the ROUTER means it, not the way the key count reads: a
  // pool whose every key is dead or switched off can never answer. Counting
  // such a service as ready is how this page once said "ready to serve" while
  // every request was failing.
  function isServing(p) {
    return !!p.enabled && p.circuit !== 'OPEN' && (p.keyless || (p.keys || []).some(function (k) {
      return !k.rejected && !k.off && !k.auto;
    }));
  }

  function viewOverview(d) {
    var m = d.metrics || {};
    var cfg = d.config;
    var u = d.usage_24h || null;
    var tokens24 = u ? (u.prompt_tokens + u.completion_tokens) : 0;
    var failed24 = failCount(m);
    var saved = u ? Math.max(0, (u.list_usd || 0) - (u.cost_usd || 0)) : 0;

    var ready = d.providers.filter(isServing);
    var liveKeys = d.api_keys.filter(function (k) { return !k.revoked; }).length;
    var serving = !!cfg && ready.length > 0 && liveKeys > 0;
    var open = openCircuits(d);
    // Only the operator's own services missing a key are a problem. The
    // read-only catalog carries dozens of unkeyed entries by design — those
    // are options, not faults, and must not turn a healthy gateway amber.
    var ownNoKey = d.providers.filter(function (p) { return p.custom && !p.keyless && !p.key_count; }).length;
    var ownPaused = d.providers.filter(function (p) { return p.custom && !p.enabled; }).length;

    var why = !d.providers.length ? 'No services yet — add one under Services; this gateway ships empty.'
      : !ready.length ? 'Add a key under Services — services are listed, but nothing can be served without a working credential of your own.'
      : !liveKeys ? 'Create a key under Connect. There is no open mode, so /v1/* stays closed until one exists.'
      : 'Routing across ' + ready.length + ' service' + (ready.length === 1 ? '' : 's') + ' on your own keys' +
        (cfg ? ' · ' + cfg.provider_count + ' services, ' + fmt(cfg.model_count) + ' models' : '') + '.';

    // Header: endpoint and readiness. The figures moved into the KPI row,
    // where they have room to be read instead of crowding the page title.
    var h = '<div class="phead ov-phead"><div class="phead-main">' +
      '<div class="eyebrow" style="margin-bottom:8px">Your gateway endpoint</div>' +
      '<div class="endpoint"><code>' + esc(location.origin) + '</code>' +
      '<span class="state-pill' + (serving ? '' : ' down') + '"><span class="dot"></span>' + (serving ? 'READY' : 'NOT READY') + '</span>' +
      '<button class="secondary" id="btnCopyEndpoint">Copy</button></div>' +
      '<p>' + esc(why) + '</p></div>' +
      '<div class="phead-side"><div class="ov-meta"><span class="live"></span>LIVE · REFRESHES 10S</div></div></div>';

    h += '<div class="body">';

    // 1. Operational status: one read on "can it serve right now".
    var attentionCount = open + ownNoKey + ownPaused;
    var tone = (!serving || open) ? 'bad' : (attentionCount ? 'warn' : 'ok');
    var statusTitle = tone === 'ok' ? 'All systems operational'
      : tone === 'bad' ? (!d.providers.length ? 'Nothing configured yet' : open ? 'A service circuit is open' : 'Gateway is not ready to serve')
      : 'Your services need attention';
    var statusSub = !d.providers.length
      ? 'Add the endpoint you subscribe to under Services — this gateway ships with an empty catalog.'
      : ready.length + ' services serving · ' + liveKeys + ' gateway key' + (liveKeys === 1 ? '' : 's') +
        (cfg ? ' · ' + fmt(cfg.model_count) + ' models available' : '') +
        (open ? ' · <b class="bad">' + open + ' circuit open</b>' : '') +
        (ownNoKey ? ' · ' + ownNoKey + ' of your services need a key' : '') +
        (ownPaused ? ' · ' + ownPaused + ' of your services paused' : '');
    h += '<div class="status-banner ' + tone + '">' +
      '<span class="sb-mark">' + ico(ICO_SHIELD) + '</span>' +
      '<div class="sb-body"><div class="sb-title">' + statusTitle + '</div><div class="sb-sub">' + statusSub + '</div></div>' +
      '<button class="secondary" data-goto="services">' + (tone === 'ok' ? 'Manage services' : 'Review services') + '</button></div>';

    // 2. KPI row: what the gateway did, and what it saved, in the last 24h.
    h += '<div class="kpi-grid">' +
      kpiCard(ICO_REQ, failed24 ? 'warn' : '', fmt(m.total_24h || 0), '', 'Requests · 24h',
        failed24 ? '<b class="bad">' + fmt(failed24) + ' failed</b> of ' + fmt(m.total_24h || 0) + ' calls' : 'No failed calls recorded',
        sparkline(m)) +
      kpiCard(ICO_CHECK, m.total_24h ? (m.success_rate >= 99 ? 'ok' : (m.success_rate < 90 ? 'bad' : 'warn')) : '',
        m.total_24h && m.success_rate != null ? fmt(m.success_rate) : '—', m.total_24h && m.success_rate != null ? '%' : '',
        'Success rate', m.total_24h ? 'Across ' + fmt(m.total_24h) + ' logged calls' : 'Waiting for first request') +
      kpiCard(ICO_CLOCK, m.p99 > 10000 ? 'bad' : m.p99 > 3000 ? 'warn' : '',
        m.p50 ? fmt(m.p50) : '—', m.p50 ? 'ms' : '', 'Median latency',
        m.p99 ? 'p95 ' + fmt(m.p95) + ' · p99 ' + fmt(m.p99) + ' ms' : 'No latency recorded yet') +
      kpiCard(ICO_HASH, '', tokens24 ? fmtTokens(tokens24) : '—', '', 'Tokens · 24h',
        tokens24 ? fmtTokens(u.prompt_tokens) + ' in · ' + fmtTokens(u.completion_tokens) + ' out' : 'No usage recorded yet') +
      kpiCard(ICO_COIN, saved > 0 ? 'ok' : '', u ? fmtUsd(u.cost_usd) : '—', '', 'Est. spend · 24h',
        saved > 0 ? '<b class="good">' + fmtUsd(saved) + ' saved</b> by free tiers' : (u ? 'List value ' + fmtUsd(u.list_usd) : 'No usage recorded yet')) +
      '</div>';

    // 3. Traffic and latency, side by side.
    h += '<div class="split">' +
      '<div class="panel"><div class="panel-head"><h3>Traffic · last 24 hours</h3>' +
      '<div class="legend"><span><i></i>success</span><span><i class="fail"></i>failed</span></div></div>' +
      '<div class="panel-pad" style="padding-top:0">' + histogram(m) + '</div></div>' +
      '<div class="panel"><div class="panel-head"><h3>Latency</h3><span class="eyebrow">percentiles · ms</span></div>' +
      '<div class="panel-pad" style="padding-top:4px">' + percentiles(m) + '</div></div>' +
      '</div>';

    // 4. Service health. What is serving leads; the operator can flip to the
    // services that need work without leaving the page.
    var attention = d.providers.filter(function (p) { return !isServing(p); });
    var view = state.ovHealth;
    var list = view === 'all' ? healthOrder(d)
      : view === 'attention' ? healthOrder({ providers: attention })
      : ready.slice().sort(function (a, b) { return (b.calls || 0) - (a.calls || 0) || b.model_count - a.model_count; });
    var hmap = {};
    (d.health || []).forEach(function (x) { hmap[x.provider_id] = x; });

    h += '<div class="panel"><div class="panel-head"><h3>Service health</h3>' +
      '<div class="ov-tabs">' +
      '<button data-ovhealth="serving" aria-pressed="' + (view === 'serving') + '">Serving · ' + ready.length + '</button>' +
      '<button data-ovhealth="attention" aria-pressed="' + (view === 'attention') + '">Not serving · ' + attention.length + '</button>' +
      '<button data-ovhealth="all" aria-pressed="' + (view === 'all') + '">All · ' + d.providers.length + '</button>' +
      '</div></div>';
    if (!list.length) {
      h += empty(view === 'serving' ? 'Nothing serving yet' : 'Nothing here',
        view === 'serving' ? 'Add a working provider key under Services and it will appear here.' : 'Every service is currently serving.');
    } else {
      h += '<div class="rows">' +
        '<div class="row-head" style="grid-template-columns:22px 1fr 120px 88px 88px 1.3fr">' +
        '<span></span><span class="eyebrow">Service</span><span class="eyebrow">Models</span>' +
        '<span class="eyebrow">Calls</span><span class="eyebrow">Success</span><span class="eyebrow">State</span></div>';
      list.slice(0, 12).forEach(function (p) {
        var st = serviceState(p);
        var hh = hmap[p.provider_id] || {};
        var okN = hh.success_count || 0, badN = hh.fail_count || 0;
        var rate = (okN + badN) ? Math.round((okN / (okN + badN)) * 100) : null;
        h += '<div class="row' + (p.enabled ? '' : ' dim') + '" style="grid-template-columns:22px 1fr 120px 88px 88px 1.3fr">' +
          '<span class="mark ' + st.tone + '"></span>' +
          '<span class="cell-name" data-label="Service"><button class="svc-link" data-open-svc="' + esc(p.provider_id) + '" title="Open keys for ' + esc(p.display_name) + '">' + esc(p.display_name) + '</button></span>' +
          '<span class="mono muted" data-label="Models">' + p.model_count + (p.free_count ? ' <span class="faint">' + p.free_count + ' free</span>' : '') + '</span>' +
          '<span class="mono muted" data-label="Calls">' + (p.calls == null ? '—' : fmt(p.calls)) + '</span>' +
          '<span class="mono muted" data-label="Success">' + (rate == null ? '—' : rate + '%') + '</span>' +
          '<span class="' + (st.tone === 'bad' ? 'faint' : 'muted') + '" data-label="State" style="font-size:12.5px' +
          (st.tone === 'bad' ? ';color:var(--danger-text)' : st.tone === 'warn' ? ';color:var(--warn)' : '') + '">' + esc(st.text) +
          (st.detail ? ' <span class="faint">· ' + esc(st.detail) + '</span>' : '') + '</span></div>';
      });
      h += '</div>';
      if (list.length > 12) {
        h += '<div class="panel-pad" style="border-top:1px solid var(--hairline);padding-top:11px;padding-bottom:11px">' +
          '<button class="secondary" data-goto="services">View all ' + d.providers.length + ' services →</button></div>';
      }
    }
    h += '</div>';

    // 5. Token spend by service/model — only when there is something to show.
    var pairs = d.usage_pairs_24h || [];
    if (u && tokens24) {
      var maxPair = pairs.reduce(function (a, r) { return Math.max(a, r.tokens || 0); }, 1);
      h += '<div class="panel"><div class="panel-head"><h3>Where the tokens went · 24h</h3><span class="eyebrow">' +
        fmtTokens(u.prompt_tokens) + ' in · ' + fmtTokens(u.completion_tokens) + ' out · ' +
        (saved > 0 ? '<b class="good">' + fmtUsd(saved) + ' saved</b> by free tiers' : 'spend ' + fmtUsd(u.cost_usd)) + '</span></div>';
      if (pairs.length) {
        h += '<div class="rows"><div class="row-head" style="grid-template-columns:1fr 1fr 80px 100px 110px">' +
          '<span class="eyebrow">Service</span><span class="eyebrow">Model</span><span class="eyebrow">Calls</span>' +
          '<span class="eyebrow">Tokens</span><span class="eyebrow">Cost · list</span></div>';
        pairs.forEach(function (r) {
          h += '<div class="row" style="grid-template-columns:1fr 1fr 80px 100px 110px">' +
            '<span class="cell-name" data-label="Service"><button class="svc-link" data-open-svc="' + esc(r.provider_id) + '">' + esc(r.provider_id) + '</button></span>' +
            '<span class="mono muted" data-label="Model">' + esc(r.model_id || '—') + '</span>' +
            '<span class="mono muted" data-label="Calls">' + fmt(r.requests) + '</span>' +
            '<span class="mono muted" data-label="Tokens"><span class="usage-track" title="' + fmtTokens(r.tokens) + '"><span style="width:' + Math.max(3, ((r.tokens || 0) / maxPair) * 100) + '%"></span></span>' + fmtTokens(r.tokens) + '</span>' +
            '<span class="mono muted" data-label="Cost · list">' + fmtUsd(r.cost_usd) +
            (r.list_usd > r.cost_usd ? ' <span class="faint">· ' + fmtUsd(r.list_usd) + '</span>' : '') + '</span></div>';
        });
        h += '</div>';
      }
      h += '<div class="panel-pad" style="border-top:1px solid var(--hairline)"><p class="hint">Token counts are the providers\' own usage figures, including on streams. Cost is those tokens at the catalog\'s list price for the pair that answered; a free pair costs $0 and its list price is what you did not pay. An estimate for comparison, never a bill.</p></div></div>';
    }

    // 6. Setup state and the public catalog side by side. A finished setup
    // collapses to one strip instead of occupying a quarter of the page.
    var steps = [
      { done: ready.length > 0, text: 'Add a provider key', tab: 'services' },
      { done: d.api_keys.some(function (k) { return !k.revoked; }), text: 'Create a gateway key', tab: 'connect' },
      { done: (m.total_24h || 0) > 0, text: 'Send the first request', tab: 'playground' },
      { done: (d.routes || []).length > 0, text: 'Map a name of your own', tab: 'mapping' }
    ];
    var left = steps.filter(function (s) { return !s.done; });
    h += '<div class="ov-foot-grid">';
    h += '<div class="panel">';
    if (!left.length) {
      h += '<div class="quick-done"><span class="qd-mark">' + ico(ICO_CHECK) + '</span>' +
        '<div class="qd-body"><b>Setup complete</b><p>Provider key, gateway key, first request and a mapped name are all in place. Your gateway is live.</p></div>' +
        '<button class="secondary" data-goto="activity">View activity</button></div>' +
        '<div class="panel-pad ov-quick" style="border-top:1px solid var(--hairline)">' +
        '<button class="secondary" data-goto="services">Add a service</button>' +
        '<button class="secondary" data-goto="connect">Create a key</button>' +
        '<button class="secondary" data-goto="playground">Open playground</button>' +
        '<button class="secondary" data-goto="mapping">Map a model</button></div>';
    } else {
      h += '<div class="panel-head"><h3>Get serving</h3><span class="eyebrow">' + (steps.length - left.length) + ' of ' + steps.length + ' done</span></div><div class="rows">' +
        steps.map(function (s) {
          return '<div class="row" style="grid-template-columns:24px 1fr 96px">' +
            '<span class="step-mark' + (s.done ? ' done' : '') + '" aria-hidden="true">' + (s.done ? '\u2713' : '') + '</span>' +
            '<span data-label="Step" style="font-size:13px' + (s.done ? ';color:var(--text-muted);text-decoration:line-through' : '') + '">' + esc(s.text) + '</span>' +
            '<span data-label="" style="display:flex;justify-content:flex-end"><button class="secondary" data-goto="' + s.tab + '">' + (s.done ? 'Review' : 'Go') + '</button></span></div>';
        }).join('') + '</div>';
    }
    h += '</div>';

    var pub = d.storefront || { providers: 0, models: 0, free: 0 };
    h += '<div class="panel site-card"><div class="panel-head" style="padding:0"><h3>Public catalog</h3>' +
      '<span class="eyebrow">live on the site</span></div>' +
      '<p class="hint">' + (pub.providers
        ? 'What visitors see on the landing page and /models right now.'
        : 'Nothing advertised yet. Add a keyed service and the site picks it up on the next view.') + '</p>' +
      '<div class="sc-figures">' +
      '<div class="sc-fig"><b>' + fmt(pub.providers) + '</b><span>Services</span></div>' +
      '<div class="sc-fig"><b>' + fmt(pub.models) + '</b><span>Models</span></div>' +
      '<div class="sc-fig"><b>' + fmt(pub.free) + '</b><span>Free</span></div></div>' +
      '<a class="button secondary" href="/" target="_blank" rel="noopener">View public site →</a></div>';
    h += '</div>';

    // Code, schema and seed data travel with an update; the things the
    // installer typed do not -- they live in this install's database, which
    // no deploy ever overwrites. This card is how they still move: one file,
    // downloaded here, restored on any other gateway.
    h += '<div class="panel"><div class="panel-head"><h3>Backup &amp; restore</h3><span class="eyebrow">move this install anywhere</span></div>' +
      '<p class="hint">One file with your services, My models mappings, switches and every key. Download it here and restore it on another gateway — a fresh one, or one you just updated — and the whole setup carries over. Restoring overwrites the matching settings on that install with the values in the file.</p>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">' +
      '<button class="secondary" id="btnBackup" type="button">Download backup</button>' +
      '<button class="secondary" id="btnRestore" type="button">Restore a backup…</button>' +
      '<input type="file" id="backupFile" accept="application/json,.json" hidden>' +
      '<span class="faint" id="backupMsg" style="font-size:12.5px"></span>' +
      '</div></div>';

    h += '</div>';
    return h;
  }

  /* ================= backup + restore ================= */

  // The export endpoint answers with a download disposition; going through
  // fetch() rather than a plain link means a failure shows up as a message
  // next to the buttons instead of a JSON error page trying to download.
  function downloadBackup() {
    var msg = document.getElementById('backupMsg');
    if (msg) msg.textContent = 'Preparing the backup…';
    fetch('/panel/api/export').then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.blob();
    }).then(function (blob) {
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'tiermux-gateway-backup.json';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 5000);
      if (msg) msg.textContent = 'Backup downloaded — keep it somewhere safe, the keys inside are in full.';
    }).catch(function (e) {
      if (msg) msg.textContent = 'Backup failed: ' + e.message;
    });
  }

  function restoreBackup(ev) {
    var file = ev.target.files && ev.target.files[0];
    ev.target.value = '';
    if (!file) return;
    var msg = document.getElementById('backupMsg');
    var b = document.getElementById('btnRestore');
    if (msg) msg.textContent = 'Restoring ' + file.name + '…';
    if (b) b.disabled = true;
    file.text().then(function (text) {
      return api('/panel/api/import', { method: 'POST', body: text });
    }).then(function (r) {
      if (msg) msg.textContent = 'Restored — ' + (r.summary || 'done') + '.';
      load(); // every tab now reflects the restored services, mappings and keys
    }).catch(function (e) {
      if (msg) msg.textContent = 'Restore failed: ' + e.message;
    }).then(function () { if (b) b.disabled = false; });
  }

  function failCount(m) {
    return (m.failures || []).reduce(function (n, x) { return n + x; }, 0);
  }
  function openCircuits(d) {
    return d.providers.filter(function (p) { return p.circuit === 'OPEN'; }).length;
  }
  // Trouble first: an admin opens this page to find what is wrong, not to
  // admire what is working.
  function healthOrder(d) {
    var rank = function (p) {
      if (!p.enabled) return 4;
      if (p.circuit === 'OPEN') return 0;
      if (p.circuit === 'HALF-OPEN') return 1;
      if (!p.keyless && !p.key_count) return 2;
      return 3;
    };
    return d.providers.slice().sort(function (a, b) {
      var r = rank(a) - rank(b);
      return r !== 0 ? r : b.model_count - a.model_count;
    });
  }

  // The status line is the whole point of a collapsed row: it has to say
  // whether this service can serve right now, without opening anything. A
  // closed circuit is not proof the upstream accepts us -- the last refusal and
  // the keys it parked are the evidence, so they are shown here too.
  function serviceState(p) {
    if (!p.enabled) return { tone: '', text: 'Switched off', detail: '' };
    if (p.circuit === 'OPEN') {
      return { tone: 'bad', text: 'Circuit open', detail: (p.cooldown_until ? 'retry ' + relTime(p.cooldown_until) : '') + (p.last_error ? (p.cooldown_until ? ' · ' : '') + p.last_error : '') };
    }
    if (p.circuit === 'HALF-OPEN') return { tone: 'warn', text: 'Recovering', detail: p.last_error || '' };
    if (!p.keyless && !p.key_count) return { tone: 'warn', text: 'No key yet', detail: '' };
    var parked = (p.keys || []).filter(function (k) { return k.parked_until; }).length;
    if (parked) return { tone: 'warn', text: parked + ' key' + (parked === 1 ? '' : 's') + ' parked', detail: p.last_error || '' };
    if (p.last_error) return { tone: 'warn', text: 'Degraded', detail: 'Last error: ' + p.last_error };
    return { tone: 'ok', text: 'Working', detail: '' };
  }

  // Declared quota spend for a service, from the same per-key counters the
  // pool skips a spent credential on. A service with no rpm/rpd shows no badge
  // rather than a made-up denominator. Day is the headline when both exist.
  function quotaBadge(p) {
    var q = p.quota;
    if (!q) return '';
    var useDay = q.day_limit != null;
    var used = useDay ? q.day_used : q.minute_used;
    var limit = useDay ? q.day_limit : q.minute_limit;
    if (!limit) return '';
    var pct = Math.min(100, (used / limit) * 100);
    var tone = pct >= 100 ? ' bad' : pct >= 85 ? ' warn' : '';
    var parts = [];
    if (q.rpm) parts.push(q.minute_used + ' / ' + q.minute_limit + ' this minute');
    if (q.rpd) parts.push(q.day_used + ' / ' + q.day_limit + ' today');
    var title = 'Declared quota across ' + q.shares + ' key' + (q.shares === 1 ? '' : 's') + ': ' + parts.join(' · ');
    return '<span class="quota-badge' + tone + '" title="' + esc(title) + '">' +
      fmt(used) + ' / ' + fmt(limit) + (useDay ? ' today' : '/min') + '</span>';
  }

  // 24-hour histogram. Failures stack on top of successes in the same column,
  // so a bad hour reads as red mass without needing a legend.
  function histogram(m) {
    if (!m || !m.total_24h) return '<div class="chart-empty">No requests in the last 24 hours</div>';
    var n = m.buckets.length, gap = 1.2, W = 100, H = 100;
    var w = (W - gap * (n - 1)) / n;
    var peak = Math.max.apply(null, m.buckets) || 1;
    var bars = '';
    for (var i = 0; i < n; i++) {
      var x = (i * (w + gap)).toFixed(2);
      var total = m.buckets[i], fail = m.failures[i] || 0;
      bars += '<rect class="track" x="' + x + '" y="0" width="' + w.toFixed(2) + '" height="' + H + '" rx="1"/>';
      if (!total) continue;
      var hh = Math.max(2, (total / peak) * H);
      var fh = (fail / total) * hh;
      bars += '<rect class="bar" x="' + x + '" y="' + (H - hh).toFixed(2) + '" width="' + w.toFixed(2) + '" height="' + (hh - fh).toFixed(2) + '" rx="1"><title>' + total + ' requests</title></rect>';
      if (fh > 0) bars += '<rect class="bar fail" x="' + x + '" y="' + (H - fh).toFixed(2) + '" width="' + w.toFixed(2) + '" height="' + fh.toFixed(2) + '" rx="1"><title>' + fail + ' failed</title></rect>';
    }
    return '<svg class="chart" viewBox="0 0 100 100" preserveAspectRatio="none" role="img" aria-label="Requests per hour over the last 24 hours">' + bars + '</svg>' +
      '<div class="chart-axis"><span class="eyebrow">24h ago</span><span class="eyebrow">now</span></div>';
  }

  // Scaled against p99 so the three bars show the spread, rather than three
  // near-identical full-width bars.
  function percentiles(m) {
    if (!m || !m.p99) return '<div class="chart-empty">No latency recorded yet</div>';
    var max = m.p99 || 1;
    return [['p50', m.p50], ['p95', m.p95], ['p99', m.p99]].map(function (r) {
      var tone = r[1] > 10000 ? 'bad' : r[1] > 3000 ? 'warn' : '';
      return '<div class="pctl"><span class="pctl-label">' + r[0] + '</span>' +
        '<span class="pctl-track"><span class="pctl-fill ' + tone + '" style="width:' + Math.max(3, (r[1] / max) * 100) + '%"></span></span>' +
        '<span class="pctl-value">' + fmt(r[1]) + '</span></div>';
    }).join('');
  }

  /* ================= services ================= */

  function viewServices(d) {
    var needKey = d.providers.filter(function (p) { return !p.keyless && !p.key_count; }).length;
    var h = pageHead('Providers',
      'Add API keys and turn providers on or off for <code class="inline">prism</code>.',
      '<div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;justify-content:flex-end"><span class="eyebrow">' + d.providers.length + ' providers · ' + needKey + ' need a key</span>' +
      '<button class="primary" id="btnAddCustom">Add provider</button></div>');

    h += '<div class="body">';
    if (!d.providers.length) {
      return h + '<div class="panel">' + empty('No services', 'Add the endpoint you subscribe to with the button above: a base URL, an API key and the models you want routed.') + '</div></div>';
    }

    var q = state.svcSearch.toLowerCase();
    var sf = state.svcFilter;
    var list = servicesOrder(d).filter(function (p) {
      if (q && p.display_name.toLowerCase().indexOf(q) === -1 &&
          p.provider_id.toLowerCase().indexOf(q) === -1 &&
          p.base_url.toLowerCase().indexOf(q) === -1) return false;
      if (sf === 'needkey' && (p.keyless || p.key_count)) return false;
      if (sf === 'off' && p.enabled) return false;
      if (sf === 'down' && p.circuit !== 'OPEN') return false;
      return true;
    });

    h += '<div class="toolbar" style="margin-bottom:14px">' +
      '<div class="search">' + svg('search', 14) +
      '<input id="svcSearch" placeholder="Search service or URL" value="' + esc(state.svcSearch) + '" autocomplete="off"></div>' +
      [['needkey', 'Needs key'], ['off', 'Switched off'], ['down', 'Failing']].map(function (k) {
        return '<button class="filter" data-svcfilter="' + k[0] + '" aria-pressed="' + (sf === k[0]) + '">' + k[1] + '</button>';
      }).join('') +
      '<span class="tally eyebrow">' + list.length + ' of ' + d.providers.length + '</span>' +
      '</div>';

    if (!list.length) {
      // Search text and filters survive tab switches and re-renders, so this
      // state is easy to land in and — without an exit — looks like the panel
      // forgot its own catalog: "23 need a key" up top, zero rows below, and
      // every name click apparently doing nothing. Name the active filters (the
      // search box itself is easy to miss) and hand back a one-click escape.
      var active = [];
      if (state.svcSearch) active.push('the search "' + esc(state.svcSearch) + '"');
      if (sf === 'needkey') active.push('the Needs key filter');
      if (sf === 'off') active.push('the Switched off filter');
      if (sf === 'down') active.push('the Failing filter');
      return h + '<div class="panel"><div class="empty">' +
        '<div class="empty-title">Nothing matches</div>' +
        '<div class="empty-hint">No service matches ' + (active.length ? active.join(' and ') : 'the current view') + '.</div>' +
        (active.length ? '<div style="margin-top:14px"><button class="secondary" data-svcclear>Clear search and filters</button></div>' : '') +
        '</div></div></div>';
    }

    h += '<div>';
    // One list, your own services first: those are the rows that carry Edit
    // and Remove, and the catalog is the long tail to search when you need one
    // more. Filtered views stay flat too -- ordering is the only thing the old
    // two-group split added, and it made the same point twice.
    // Always order strictly by live usability: Operational/Working -> Degraded ->
    // Circuit open -> Needs key -> Switched off.
    var ordered = list;
    var grouped = !q && !sf;
    if (grouped) {
      h += '<div class="svc-group"><span class="eyebrow">Providers · working first</span>' +
        '<span class="tally">' + list.length + '</span></div>';
    }
    ordered.forEach(function (p) {
      var open = !!state.openSvc[p.provider_id];
      var st = serviceState(p);
      h += '<div class="svc' + (open ? ' open' : '') + (p.enabled ? '' : ' off') + '">';

      // Card layout: identity + status on the header line, facts and actions on
      // a strip below. The old single line tried to carry the name, URL, model
      // count, quota badge, three buttons, the state and the switch at once --
      // with two keys and a long error it simply ran into the name.
      // The header row is a plain div. The caret and the switch are each their
      // own <button> -- an interactive element inside another is invalid HTML
      // and browsers reflow it unpredictably.
      var keys = p.keys || [];
      var offNow = keys.filter(function (k) { return k.off; }).length;
      var qb = quotaBadge(p);
      var facts = '<span class="svc-fact"><b>' + p.model_count + '</b> model' + (p.model_count === 1 ? '' : 's') + '</span>' +
        (p.free_count ? '<span class="svc-fact"><b>' + p.free_count + '</b> free</span>' : '') +
        (p.keyless ? '<span class="svc-fact">open · no key</span>'
          : keys.length
            ? '<span class="svc-fact' + (offNow === keys.length ? ' bad' : offNow ? ' warn' : '') + '">' +
              '<b>' + keys.length + '</b> key' + (keys.length === 1 ? '' : 's') + (offNow ? ' · ' + offNow + ' off' : '') + '</span>'
            : '<span class="svc-fact warn">no key yet</span>') +
        // A service with a quota badge already shows its declared rate there;
        // repeating "N/min per key" beside it reads as two different limits.
        (!qb && (p.rpm || p.rpd) ? '<span class="svc-fact">' + [p.rpm ? p.rpm + '/min' : '', p.rpd ? p.rpd + '/day' : ''].filter(Boolean).join(' ') + ' per key</span>' : '');

      h += '<div class="svc-head">' +
        '<button class="svc-caret" data-svc="' + esc(p.provider_id) + '" aria-expanded="' + open + '" ' +
        'aria-label="' + (open ? 'Collapse ' : 'Expand ') + esc(p.display_name) + '">' + svg('caret', 12) + '</button>' +
        '<span class="avatar ' + st.tone + '">' + esc(initials(p.display_name)) + '</span>' +
        '<div class="svc-id" data-svc-open="' + esc(p.provider_id) + '">' +
        '<div class="svc-name">' + esc(p.display_name) + (p.custom ? ' <span class="svc-tag" title="Added by you under Services — not from the catalog">custom</span>' : '') + '</div>' +
        '<div class="svc-url">' + esc(p.base_url) + '</div></div>' +
        '<div class="svc-right">' +
        '<span class="svc-state ' + st.tone + '"' + (st.detail ? ' title="' + esc(st.detail) + '"' : '') + '><span class="mark ' + st.tone + '"></span>' + esc(st.text) + '</span>' +
        '<button class="switch" role="switch" aria-checked="' + (p.enabled ? 'true' : 'false') + '" ' +
        'data-toggle-svc="' + esc(p.provider_id) + '" aria-label="' + (p.enabled ? 'Switch off ' : 'Switch on ') + esc(p.display_name) + '"></button>' +
        '</div></div>';

      h += '<div class="svc-strip"><div class="svc-facts">' + facts + qb +
        (st.detail ? '<span class="svc-err" title="' + esc(st.detail) + '">' + esc(st.detail) + '</span>' : '') + '</div>' +
        '<div class="svc-actions">' +
        ((p.keys && p.keys.length) ? '<button type="button" class="svc-act keytest-btn" data-test-all-keys="' + esc(p.provider_id) + '" title="Test every key on this provider">' + svg('bolt', 13) + (p.keys.length > 1 ? 'Test keys' : 'Test key') + '</button>' : '') +
        (p.custom ?
          (p.api !== 'kiro' && p.api !== 'qoder' ? '<button class="svc-act" data-refresh-custom="' + esc(p.provider_id) + '" title="Re-read this endpoint\'s model list with the stored key">' + svg('refresh', 13) + 'Refresh</button>' : '') +
          '<button class="svc-act" data-edit-custom="' + esc(p.provider_id) + '" title="Edit this service">' + svg('edit', 13) + 'Edit</button>' +
          '<button class="svc-act del" data-del-custom="' + esc(p.provider_id) + '" title="Remove this service">' + svg('trash', 13) + 'Remove</button>' : '') +
        '</div></div>';

      if (open) {
        h += '<div class="svc-body">';
        var offCount = (p.keys || []).filter(function (k) { return k.off; }).length;
        var rot = (state.data.settings && state.data.settings.key_rotation) || 'round_robin';
        var rotLabel = rot === 'least_used' ? 'least used first' : rot === 'shuffle' ? 'shuffled' : 'round robin';
        h += '<div><div class="eyebrow keypool-head" style="margin-bottom:10px"><span>Key pool — rotated ' + rotLabel +
          (offCount ? ' · <span class="keyoff">' + offCount + ' switched off</span>' : '') + '</span>' +
          ((p.keys || []).length > 1 ? '<button type="button" class="svc-act" data-test-all-keys="' + esc(p.provider_id) + '">Test all keys</button>' : '') +
          '</div>';
        if (p.keyless) {
          h += '<p class="hint">This service needs no key — it is open.</p>';
        } else {
          h += '<div class="chips">';
          if (p.keys.length) {
            p.keys.forEach(function (k) {
              // Parked and switched-off are different sentences: one expires on
              // its own, the other waits for the installer here.
              var cls = 'keychip' + (k.off ? ' off' : (k.parked_until ? ' parked' : ''));
              var testKey = p.provider_id + ':' + (k.id || k.index);
              var tr = (state.keyTests && state.keyTests[testKey]) || null;
              var testBadge = '';
              if (tr) {
                if (tr.pending) testBadge = '<span class="keytest pending">testing…</span>';
                else if (tr.ok) testBadge = '<span class="keytest ok" title="' + esc('Model: ' + (tr.model_id || '')) + '">✓ ' + esc(tr.status) + ' · ' + esc(tr.latency_ms) + 'ms</span>';
                else if (tr.rate_limited) testBadge = '<span class="keytest warn" title="' + esc(tr.error || '') + '">429 valid</span>';
                else testBadge = '<span class="keytest bad" title="' + esc(tr.error || '') + '">✗ ' + esc(tr.status || 'err') + '</span>';
              }
              h += '<span class="' + cls + '" title="' + esc((tr && tr.error) || k.why || '') + '">' +
                '<input class="keylabel" data-keylabel="' + esc(p.provider_id) + '" data-idx="' + k.index +
                '" value="' + esc(k.label || '') + '" placeholder="name" autocomplete="off" aria-label="Name for key ' + esc(k.masked) + '">' +
                '<span class="keymask">' + esc(k.account || k.masked) + '</span>' +
                (k.off ? '<span class="keystate">off' + (k.auto ? ' · recheck ' + esc(untilTime(k.retry_at)) : '') + '</span>'
                  : k.parked_until ? '<span class="keystate">parked ' + esc(relTime(k.parked_until).replace(' ago', '')) + '</span>'
                  : k.expires_at ? '<span class="keystate">til ' + esc(untilTime(k.expires_at)) + '</span>' : '') +
                testBadge +
                '<button type="button" class="keytoggle keytest-btn" data-test-key="' + esc(p.provider_id) + '" data-idx="' + k.index +
                '" data-key-id="' + esc(k.id || '') + '"' + (tr && tr.pending ? ' disabled' : '') + ' title="Test this key against the provider">Test</button>' +
                '<button class="keytoggle" data-toggle-key="' + esc(p.provider_id) + '" data-idx="' + k.index +
                '" data-off="' + (k.off ? '0' : '1') + '">' + (k.off ? 'on' : 'off') + '</button>' +
                '<button data-drop-key="' + esc(p.provider_id) + '" data-idx="' + k.index +
                '" aria-label="Remove key ' + esc(k.masked) + '">&times;</button></span>';
            });
          } else {
            h += '<span class="hint">No key yet — this service cannot serve anything.</span>';
          }
          h += '</div>';
          h += '<div class="row-form" style="margin-top:11px">' +
            // new-password, not off: browsers ignore autocomplete="off" on
            // password fields, so focusing this input made the password manager
            // fill the panel login (username "admin") into the nearest
            // preceding text input — the Services search box.
            '<label class="field"><input type="password" data-newkey="' + esc(p.provider_id) + '" placeholder="Paste a key" autocomplete="new-password"></label>' +
            '<label class="field"><input data-newkeylabel="' + esc(p.provider_id) + '" placeholder="name (optional)" autocomplete="off"></label>' +
            '<button class="secondary" data-add-key="' + esc(p.provider_id) + '">Add key</button></div>';
          h += '<p class="hint tight">A key that hits 429 is parked on its own — the same request moves to the next key in the pool. ' +
            'A key the service rejects twice is <strong>switched off</strong>: it takes no traffic, is asked again in the background (hourly at first, daily at most), ' +
            'and comes back on its own the moment the service accepts it. Or switch it on here yourself. A key you switch off is never asked.</p>';
        }
        h += '</div>';

        // Every model, not a 24-chip sample: "which of my providers carries
        // this model" is the question this row exists to answer, and the one
        // model an operator is looking for used to be the one cut off.
        h += '<div><div class="eyebrow" style="margin-bottom:10px">Models · all ' + fmt(p.model_count) + ' <span class="faint" style="text-transform:none;letter-spacing:0">· click a model to toggle on/off</span></div>' +
          '<div class="chips" style="max-height:320px;overflow:auto;align-content:flex-start">' +
          p.models.map(function (m) { return modelChip(m, p.provider_id); }).join('') +
          '</div></div>';
        // The one question after pasting a key. Aimed at the model this service
        // would lead with, so the first request is one click away.
        var lead = (p.models.filter(function (m) { return m.recommended; })[0] || p.models[0] || {}).model_id;
        if (lead) {
          h += '<div><div class="eyebrow" style="margin-bottom:10px">Try it</div>' +
            '<div class="row-form"><button class="secondary" data-play-model="' + esc(lead) + '">Test ' + esc(lead) + '</button>' +
            '<button class="secondary" data-add-model="' + esc(p.provider_id) + '">Add a model</button>' +
            '<span class="hint tight">The test sends one real request through the gateway in the Playground.</span></div></div>';
        }
        if (p.custom) {
          h += '<div><div class="eyebrow" style="margin-bottom:6px">Your service</div>' +
            '<p class="hint">Added here, not by the catalog. Its models carry the <strong>' + esc(p.custom_tier || 'mid') + '</strong> band you gave them, which is what <code class="inline">auto</code> ranks on. ' +
            '<strong>Refresh</strong> on the row re-reads the endpoint\'s model list; removing the service also drops its keys.</p></div>';
        }
        h += '</div>';
      }
      h += '</div>';
    });
    h += '</div></div>';
    return h;
  }

  // The Services list leads with what is serving: a working service is the
  // one an admin reaches for (to add a second key, to switch it off), and
  // the catalog carries far more services waiting on a key than keyed ones,
  // so trouble-first ordering buried every working row under forty "no key
  // yet" rows. The Overview keeps trouble first; that page exists to find
  // what is wrong.
  function servicesOrder(d) {
    var rank = function (p) {
      if (!p.enabled) return 5;
      if (!p.keyless && !p.key_count) return 4;
      if (p.circuit === 'OPEN') return 3;
      var parked = (p.keys || []).some(function (k) { return k.parked_until; });
      if (parked || p.last_error) return 2;
      if (p.circuit === 'HALF-OPEN') return 1;
      return 0;
    };
    return d.providers.slice().sort(function (a, b) {
      var r = rank(a) - rank(b);
      if (r !== 0) return r;
      // Among services in the same status, keyed ones lead keyless ones.
      if (!!a.key_count !== !!b.key_count) return a.key_count ? -1 : 1;
      return b.model_count - a.model_count;
    });
  }

  // Well-known OpenAI-compatible endpoints, so adding a provider is choosing
  // from a list and pasting a key rather than typing a base URL from memory —
  // the same first move LiteLLM and One API make of a provider add. A preset
  // fills id, name, base URL and the capability defaults; everything stays
  // editable, and "Custom" keeps the blank form for anything unlisted.
  var GATEWAY_PRESETS = [
    { id: 'openai', name: 'OpenAI', url: 'https://api.openai.com/v1', tier: 'frontier', key: 'https://platform.openai.com/api-keys', free: false, tools: true, vision: true },
    { id: 'anthropic', name: 'Anthropic (Claude)', url: 'https://api.anthropic.com', tier: 'frontier', key: 'https://console.anthropic.com/settings/keys', free: false, tools: true, vision: true, reasoning: true, api: 'anthropic' },
    { id: 'deepseek', name: 'DeepSeek', url: 'https://api.deepseek.com/v1', tier: 'strong', key: 'https://platform.deepseek.com/api_keys', free: false, tools: true, reasoning: true },
    { id: 'groq', name: 'Groq', url: 'https://api.groq.com/openai/v1', tier: 'mid', key: 'https://console.groq.com/keys', free: true, tools: true },
    { id: 'openrouter', name: 'OpenRouter', url: 'https://openrouter.ai/api/v1', tier: 'frontier', key: 'https://openrouter.ai/settings/keys', free: true, tools: true, vision: true },
    { id: 'opencode-zen', name: 'OpenCode Zen', url: 'https://opencode.ai/zen/v1', tier: 'mid', key: 'https://opencode.ai/auth', free: true, tools: true, vision: true, reasoning: true },
    { id: 'gemini', name: 'Google Gemini', url: 'https://generativelanguage.googleapis.com/v1beta/openai', tier: 'frontier', key: 'https://aistudio.google.com/apikey', free: true, tools: true, vision: true, reasoning: true },
    { id: 'mistral', name: 'Mistral', url: 'https://api.mistral.ai/v1', tier: 'strong', key: 'https://console.mistral.ai/api-keys', free: true, tools: true },
    { id: 'together', name: 'Together AI', url: 'https://api.together.xyz/v1', tier: 'strong', key: 'https://api.together.ai/settings/api-keys', free: true, tools: true },
    { id: 'fireworks', name: 'Fireworks AI', url: 'https://api.fireworks.ai/inference/v1', tier: 'strong', key: 'https://fireworks.ai/account/api-keys', free: false, tools: true },
    { id: 'xai', name: 'xAI (Grok)', url: 'https://api.x.ai/v1', tier: 'frontier', key: 'https://console.x.ai', free: false, tools: true, vision: true },
    { id: 'cerebras', name: 'Cerebras', url: 'https://api.cerebras.ai/v1', tier: 'mid', key: 'https://cloud.cerebras.ai', free: true, tools: true },
    { id: 'sambanova', name: 'SambaNova', url: 'https://api.sambanova.ai/v1', tier: 'mid', key: 'https://cloud.sambanova.ai', free: true, tools: true },
    { id: 'nvidia', name: 'NVIDIA NIM', url: 'https://integrate.api.nvidia.com/v1', tier: 'strong', key: 'https://build.nvidia.com', free: true, tools: true },
    // Account services: the pool key is a login token set (not a static API
    // key), the model set is fixed, and Test connection becomes Test account.
    { id: 'kiro', name: 'Kiro (Amazon Q)', url: 'https://runtime.us-east-1.kiro.dev', tier: 'strong', api: 'kiro', account: true, free: true, tools: true, reasoning: true,
      models: ['claude-sonnet-4.5', 'claude-opus-4.5', 'prism', 'deepseek-3.2', 'glm-5', 'minimax-m2.5', 'minimax-m2.1', 'qwen3-coder-next'],
      hint: 'Log in once with the Kiro IDE, then open ~/.aws/sso/cache/kiro-auth-token.json and paste the WHOLE file (or just its refreshToken).' },
    { id: 'qoder', name: 'Qoder', url: 'https://gateway.qoder.com.cn', tier: 'strong', api: 'qoder', account: true, free: true, tools: true,
      models: ['Qwen3.8-Max-Preview', 'Qwen3.7-Max', 'Qwen3.7-Plus', 'Qwen3.6-Flash', 'DeepSeek-V4-Pro', 'DeepSeek-V4-Flash', 'GLM-5.2', 'Kimi-K2.7-Code', 'MiniMax-M2.7'],
      hint: 'Paste the PAT from the Qoder CLI SDK (docs.qoder.com → CLI → SDK authentication). Sessions renew on their own.' },
    { id: 'ollama', name: 'Ollama (local)', url: 'http://localhost:11434/v1', tier: 'mid', keyless: true, free: true, tools: true },
    { id: 'lmstudio', name: 'LM Studio (local)', url: 'http://localhost:1234/v1', tier: 'mid', keyless: true, free: true, tools: true },
    { id: 'vllm', name: 'vLLM (self-hosted)', url: 'http://localhost:8000/v1', tier: 'mid', keyless: true, free: true, tools: true }
  ];

  // Step 1 when ADDING: pick the provider out of the known list. Every router
  // starts a provider add this way — search, click, paste a key — so nobody has
  // to remember a base URL. Editing hides it: the fields are already filled and
  // a stray click would overwrite them.
  function providerPicker() {
    return '<div class="cp-sec"><div class="cp-sec-head"><span class="cp-n">1</span><span class="cp-title">Provider</span>' +
      '<span class="hint cp-sec-note">pick one, or use a custom endpoint</span></div>' +
      '<input id="cpPresetSearch" placeholder="Search — deepseek, groq, ollama…" autocomplete="off">' +
      '<div class="cp-presets" id="cpPresets">' +
      GATEWAY_PRESETS.map(function (p, i) {
        return '<button type="button" class="cp-preset" data-preset="' + i + '" data-name="' + esc((p.name + ' ' + p.id).toLowerCase()) + '" aria-pressed="false">' +
          '<b>' + esc(p.name) + '</b><span>' + esc(p.url.replace(/^https?:\/\//, '')) + '</span></button>';
      }).join('') +
      '<button type="button" class="cp-preset" data-preset="-1" data-name="custom anything else" aria-pressed="false">' +
      '<b>Custom endpoint</b><span>anything OpenAI-compatible</span></button>' +
      '</div>' +
      '<div class="eyebrow" style="margin-top:13px">From the TierMux catalog <span class="faint">— the full provider list; refresh with <code class="inline">npm run known:update</code></span></div>' +
      '<div class="cp-presets" id="cpKnown"><div class="cp-empty">loading the reference list…</div></div>' +
      '</div>';
  }

  // The cost band a model falls into from its per-million prices. Shared by
  // the Models tab and the Add-provider dialog so a row cannot read as Free in
  // one and "under $2" in the other. The average of input and output is what
  // is bucketed; a free model is its own band, and a pair carrying no prices
  // at all is unset rather than free.
  function costBand(free, inputPrice, outputPrice) {
    if (free) return 'free';
    var input = Number(inputPrice) || 0;
    var output = Number(outputPrice) || 0;
    if (!input && !output) return 'unset';
    var avg = (input + output) / 2;
    return avg < 0.5 ? 'lt05' : (avg < 2 ? 'lt2' : 'gte2');
  }
  var COST_BANDS = [['free', 'Free'], ['lt05', 'under $0.50'], ['lt2', '$0.50 – $2'], ['gte2', '$2 and up'], ['unset', 'price not set']];
  var CTX_FLOORS = [['32768', '32k+'], ['131072', '128k+'], ['204800', '200k+'], ['1048576', '1M+']];

  // The attr argument names the state field the select is wired to (see each
  // [data-map-filt]); a select with none is read on click, not on change.
  function selectHtml(id, label, first, opts, current, attr) {
    return '<select id="' + id + '" aria-label="' + label + '"' + (attr ? ' data-map-filt="' + attr + '"' : '') + '>' +
      '<option value=""' + (!current ? ' selected' : '') + '>' + first + '</option>' +
      opts.map(function (o) { return '<option value="' + o[0] + '"' + (String(current) === String(o[0]) ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') +
      '</select>';
  }

  // One row of the Add-provider model list: a tick plus whatever the listing
  // said about the model — FREE or its prices, context, and the capability
  // letters (T / V / R). The data attributes are what the filters read; a row
  // with no information carries none, so a filter hides it rather than
  // guessing on its behalf.
  function cpModelRow(info, on) {
    var id = typeof info === 'string' ? info : info.model_id;
    var attrs = 'data-mid="' + esc(id) + '"';
    var extras = '';
    if (info && typeof info === 'object') {
      attrs += ' data-mfree="' + (info.free ? '1' : '0') + '"' +
        ' data-mtools="' + (info.tools ? '1' : '0') + '"' +
        ' data-mvision="' + (info.vision ? '1' : '0') + '"' +
        ' data-mreason="' + (info.reasoning ? '1' : '0') + '"' +
        ' data-mctx="' + (info.context_window || 0) + '"' +
        ' data-mcost="' + costBand(info.free, info.input_price, info.output_price) + '"';
      if (info.free) extras += '<span class="flag free">FREE</span>';
      else if (Number(info.input_price) > 0 || Number(info.output_price) > 0) extras += '<span class="cp-meta">$' + esc(info.input_price) + ' / $' + esc(info.output_price) + '</span>';
      if (info.context_window) extras += '<span class="cp-meta">' + Math.round(info.context_window / 1024) + 'k</span>';
      var caps = [];
      if (info.tools) caps.push('T');
      if (info.vision) caps.push('V');
      if (info.reasoning) caps.push('R');
      if (caps.length) extras += '<span class="cp-meta">' + caps.join(' ') + '</span>';
    } else {
      attrs += ' data-mfree="0" data-mtools="0" data-mvision="0" data-mreason="0" data-mctx="0" data-mcost="unset"';
    }
    return '<label class="cp-model" ' + attrs + '><input type="checkbox" data-cp-model value="' + esc(id) + '"' + (on ? ' checked' : '') + '>' +
      '<span class="cp-mid">' + esc(id) + '</span>' + extras + '</label>';
  }

  function splitIds(text) {
    return String(text || '').split(/[\n,]/).map(function (s) { return s.trim(); }).filter(Boolean);
  }

  // Add (or edit: same id replaces) an OpenAI-compatible endpoint of the
  // installer's own. Ollama, vLLM, LM Studio, a company proxy, a paid
  // provider the free-tier catalog does not carry.
  //
  // Three steps, the shape every other router uses: choose the provider, prove
  // the connection with the key, then tick the models the endpoint lists. The
  // model list comes from the endpoint itself — there is no second place to
  // keep it in step.
  function customServiceForm(d) {
    var f = state.customForm || {};
    var n = (d.custom_providers || []).length;
    var editing = !!(f.provider_id && f.editing);
    var saved = f.models || [];
    // On an edit, what the endpoint listed but the operator left unticked
    // comes back unticked: visible, not routed, one click from being routed.
    var declined = editing ? (f.declined || []) : [];
    var step = editing ? 1 : 2;
    return '<div class="panel-head" style="padding-left:0;padding-right:0"><h3>' + (editing ? 'Edit ' + esc(f.display_name || f.provider_id) : 'Add a provider') + '</h3>' +
      '<span class="eyebrow">' + n + ' of ' + (d.custom_limit || 32) + ' · OpenAI-compatible</span></div>' +
      (editing ? '' : providerPicker()) +

      '<div class="cp-sec">' +
      '<div class="cp-sec-head"><span class="cp-n">' + step + '</span><span class="cp-title">Connect</span></div>' +
      '<div class="row-form">' +
      '<label class="field">Id<input id="cpId" value="' + esc(f.provider_id || '') + '" placeholder="ollama" autocomplete="off"' + (editing ? ' readonly' : '') + '></label>' +
      '<label class="field">Name<input id="cpName" value="' + esc(f.display_name || '') + '" placeholder="Ollama on my laptop" autocomplete="off"></label>' +
      '<label class="field" style="flex:2 1 320px">Base URL<input id="cpUrl" value="' + esc(f.base_url || '') + '" placeholder="http://localhost:11434/v1" autocomplete="off"></label>' +
      // The wire protocol. Almost everything is OpenAI-compatible; the native
      // Anthropic shape is what keeps thinking blocks and prompt caching
      // working when the key behind it is Anthropic's own. Kiro and Qoder are
      // account services: the "key" is a login token set, the model set is
      // fixed, and Test connection becomes Test account.
      '<label class="field">API shape<select id="cpApi">' +
      '<option value="openai"' + (!f.api || f.api === 'openai' ? ' selected' : '') + '>OpenAI-compatible</option>' +
      '<option value="anthropic"' + (f.api === 'anthropic' ? ' selected' : '') + '>Anthropic (native)</option>' +
      '<option value="kiro"' + (f.api === 'kiro' ? ' selected' : '') + '>Kiro / Amazon Q (account)</option>' +
      '<option value="qoder"' + (f.api === 'qoder' ? ' selected' : '') + '>Qoder (account)</option>' +
      '</select></label>' +
      '</div>' +
      '<div class="row-form" style="margin-top:11px;align-items:flex-end">' +
      '<label class="field"><span id="cpKeyLabel">API key</span> <span class="faint" id="cpKeyHint">(empty for a keyless endpoint)</span>' +
      '<input id="cpKey" type="password" placeholder="sk-…" autocomplete="new-password"></label>' +
      '<label class="field" style="flex-direction:row;align-items:center;gap:8px;flex:0 0 auto;padding-bottom:9px">' +
      '<input type="checkbox" id="cpKeyless" style="width:auto"' + (f.keyless ? ' checked' : '') + '> keyless</label>' +
      '<button class="secondary" id="btnTestCustom">Test connection</button>' +
      '</div>' +
      '<div class="cp-status-row"><span id="cpStatus" class="cp-status" role="status" aria-live="polite"></span>' +
      '<a id="cpKeyLink" target="_blank" rel="noopener" style="display:none;font-size:12.5px;white-space:nowrap"></a></div>' +
      '<p class="hint tight" id="cpKeyNote" style="display:none;margin-top:4px"></p>' +
      '</div>' +

      '<div class="cp-sec">' +
      '<div class="cp-sec-head"><span class="cp-n">' + (step + 1) + '</span><span class="cp-title">Models</span>' +
      '<span class="eyebrow" id="cpModelCount" style="margin-left:auto"></span></div>' +
      '<div class="toolbar" style="margin-bottom:8px">' +
      '<input id="cpModelSearch" placeholder="Filter models" autocomplete="off" style="flex:1 1 200px">' +
      '<button class="filter" data-cpflag="free" aria-pressed="false">Free</button>' +
      '<button class="filter" data-cpflag="tools" aria-pressed="false">Tools</button>' +
      '<button class="filter" data-cpflag="vision" aria-pressed="false">Vision</button>' +
      '<button class="filter" data-cpflag="reasoning" aria-pressed="false">Reasoning</button>' +
      selectHtml('cpCtxSel', 'Minimum context', 'Context: any', CTX_FLOORS, '') +
      selectHtml('cpCostSel', 'Cost band', 'Cost: any', COST_BANDS, '') +
      '<button class="filter" id="cpAll" type="button">Select all</button>' +
      '<button class="filter" id="cpNone" type="button">None</button>' +
      '</div>' +
      '<div class="cp-models" id="cpModels">' +
      ((saved.length || declined.length)
        ? saved.map(function (m) { return cpModelRow(m, true); }).join('') +
          declined.map(function (m) { return cpModelRow(m, false); }).join('')
        : '<div class="cp-empty">Test the connection and the endpoint\'s models appear here, ticked. Or type ids by hand below.</div>') +
      '</div>' +
      '<label class="field" style="margin-top:10px">Model ids the endpoint does not list <span class="faint">(optional — one per line or comma-separated)</span>' +
      '<textarea id="cpExtra" rows="2" placeholder="deepseek-chat, deepseek-reasoner" autocomplete="off"></textarea></label>' +
      '<p class="hint tight">Only ticked models are routed. <strong>Refresh</strong> on a saved service adds what the endpoint lists newly; it never brings back a model you left unticked. ' +
      'Context, price and capabilities are read from the endpoint\'s own model list where it publishes them — nothing to type here; adjust a single model later under Models. ' +
      'On Cloudflare Workers a <code class="inline">localhost</code> URL is unreachable — use a tunnel or the Docker/Node build for a local model.</p>' +
      '</div>' +

      '<div class="row-form" style="margin-top:16px">' +
      '<span style="flex:1"></span>' +
      '<button class="ghost" id="btnCancelCustom">Cancel</button>' +
      '<button class="primary" id="btnSaveCustom">' + (editing ? 'Save changes' : 'Add provider') + '</button>' +
      '</div>';
  }

  // The form lives in a <dialog>, opened from the Services head or a
  // service's Edit button, so the page itself stays a list. Buttons inside
  // are wired here rather than in wire(): the dialog is not part of #view.
  function openCustomDialog(prefill) {
    state.customForm = prefill ? Object.assign({ editing: true }, prefill) : null;
    var dlg = document.createElement('dialog');
    dlg.className = 'auth-card custom-dialog';
    dlg.innerHTML = customServiceForm(state.data || {});
    document.body.appendChild(dlg);
    var close = function () {
      state.customForm = null;
      if (dlg.open) dlg.close();
      if (dlg.parentNode) dlg.parentNode.removeChild(dlg);
    };
    var el = function (id) { return dlg.querySelector('#' + id); };
    var v = function (id) { var x = el(id); return x ? x.value.trim() : ''; };
    var listEl = el('cpModels');
    var statusEl = el('cpStatus');
    var setStatus = function (text, tone) {
      statusEl.textContent = text || '';
      statusEl.className = 'cp-status' + (tone ? ' ' + tone : '');
    };
    var rows = function () { return Array.prototype.slice.call(listEl.querySelectorAll('.cp-model')); };    var boxes = function () { return Array.prototype.slice.call(listEl.querySelectorAll('input[data-cp-model]')); };
    var ticked = function () { return boxes().filter(function (x) { return x.checked; }).map(function (x) { return x.value; }); };
    var count = function () {
      var all = boxes().length;
      el('cpModelCount').textContent = all ? ticked().length + ' of ' + all + ' ticked' : 'none listed yet';
    };
    // Service-wide defaults the server still stores, now without asking: the
    // preset's judgement (or, on an edit, the values the service was saved
    // with) is the fallback every listed model starts from, and the
    // endpoint's own per-model listing overrides it row by row. Quality band,
    // context and limits are per-model material — the Models tab editor is
    // where they are adjusted, not this dialog.
    var svcDefaults = { tier: 'mid', context_window: '', free: true, tools: true, vision: false, reasoning: false, rpm: '', rpd: '' };
    if (state.customForm && state.customForm.editing) {
      var pf = state.customForm;
      svcDefaults = { tier: pf.tier || 'mid', context_window: pf.context_window || '', free: pf.free !== false,
        tools: pf.tools !== false, vision: !!pf.vision, reasoning: !!pf.reasoning, rpm: pf.rpm || '', rpd: pf.rpd || '' };
    }
    // What each model carries, by id: seeded from the edit prefill, from every
    // discovery read, or a bare id typed by hand. The save sends the object
    // when one is known, so a listing's price and capabilities survive.
    var known = Object.create(null);
    var seedInfo = function (m) {
      var info = typeof m === 'string' ? { model_id: m } : m;
      if (info && info.model_id) known[info.model_id] = Object.assign({}, known[info.model_id], info);
    };
    ((state.customForm && state.customForm.models) || []).forEach(seedInfo);
    ((state.customForm && state.customForm.declined) || []).forEach(seedInfo);
    // Filters combine: the search, the capability chips and the two selects
    // all narrow the same list, and Select all / None act on what survives.
    var cpFlags = { free: false, tools: false, vision: false, reasoning: false };
    var cpCtxVal = '';
    var cpCostVal = '';
    var visible = function (row) { return row.style.display !== 'none'; };
    var filterModels = function () {
      var q = v('cpModelSearch').toLowerCase();
      rows().forEach(function (row) {
        var ok = true;
        if (q && row.getAttribute('data-mid').toLowerCase().indexOf(q) === -1) ok = false;
        if (ok && cpFlags.free && row.getAttribute('data-mfree') !== '1') ok = false;
        if (ok && cpFlags.tools && row.getAttribute('data-mtools') !== '1') ok = false;
        if (ok && cpFlags.vision && row.getAttribute('data-mvision') !== '1') ok = false;
        if (ok && cpFlags.reasoning && row.getAttribute('data-mreason') !== '1') ok = false;
        if (ok && cpCtxVal && Number(row.getAttribute('data-mctx') || 0) < Number(cpCtxVal)) ok = false;
        if (ok && cpCostVal && row.getAttribute('data-mcost') !== cpCostVal) ok = false;
        row.style.display = ok ? '' : 'none';
      });
    };
    listEl.addEventListener('change', count);
    count();

    el('cpModelSearch').addEventListener('input', filterModels);
    Array.prototype.forEach.call(dlg.querySelectorAll('[data-cpflag]'), function (b) {
      b.addEventListener('click', function () {
        var k = b.getAttribute('data-cpflag');
        cpFlags[k] = !cpFlags[k];
        b.setAttribute('aria-pressed', cpFlags[k] ? 'true' : 'false');
        filterModels();
      });
    });
    var cpCtxSel = el('cpCtxSel');
    if (cpCtxSel) cpCtxSel.addEventListener('change', function () { cpCtxVal = cpCtxSel.value; filterModels(); });
    var cpCostSel = el('cpCostSel');
    if (cpCostSel) cpCostSel.addEventListener('change', function () { cpCostVal = cpCostSel.value; filterModels(); });
    // Select all / None act on what the filter shows, so "deepseek" + Select all
    // is how you keep three models out of a list of four hundred.
    el('cpAll').addEventListener('click', function () {
      rows().filter(visible).forEach(function (r) { r.querySelector('input').checked = true; });
      count();
    });
    el('cpNone').addEventListener('click', function () {
      rows().filter(visible).forEach(function (r) { r.querySelector('input').checked = false; });
      count();
    });

    // One call does both jobs the other routers split into "test" and "sync":
    // the endpoint's /models is the proof that the key works AND the model
    // list, so a green status line means the service is ready to save.
    //
    // Reading the SAME endpoint again keeps every tick where it is: an untick
    // is a decision, and a second read (a key pasted after the first, a
    // keyless box ticked) must not undo it. A different base URL is a
    // different endpoint, and its list starts over. On an edit the form opens
    // on the saved endpoint's list, so that is what the list was read from.
    var listedFrom = state.customForm ? { url: state.customForm.base_url, api: state.customForm.api } : null;
    var sync = function (btn) {
      var url = v('cpUrl');
      var apiShape = v('cpApi');
      if (!url) { setStatus('Base URL first — the models are read from that endpoint.', 'bad'); return Promise.resolve(); }
      if (apiShape === 'kiro' || apiShape === 'qoder') {
        setStatus('Account services carry a fixed model set — nothing to discover. Test account verifies the token.');
        return Promise.resolve();
      }
      var same = !!listedFrom &&
        String(listedFrom.url || '').replace(/\/+$/, '') === url.replace(/\/+$/, '') && (listedFrom.api || 'openai') === apiShape;
      // The state each id comes back with, and the ticked ids to keep in front
      // when the endpoint does not list them: one typed by hand would
      // otherwise leave the form without being seen.
      var was = Object.create(null);
      var tickedNow = [];
      if (same) {
        boxes().forEach(function (x) {
          was[x.value] = x.checked;
          if (x.checked) tickedNow.push(x.value);
        });
      }
      setStatus('Asking ' + url.replace(/\/+$/, '') + (apiShape === 'anthropic' ? '/v1/models…' : '/models…'));
      return api('/panel/api/custom-providers/discover', {
        // The id lets an edit fetch with the key already stored: the panel
        // never gets the secret back to re-send it. A known pick adds the
        // reference provider, so unsaid fields are filled from the dataset.
        method: 'POST', body: { base_url: url, api_key: v('cpKey'), provider_id: v('cpId'), api: apiShape, known_provider: knownAlias || undefined }
      }).then(function (r) {
        var found = r.models || [];
        var listed = Object.create(null);
        var rows = found.map(function (info) {
          var id = typeof info === 'string' ? info : info.model_id;
          listed[id] = true;
          seedInfo(info);
          return cpModelRow(known[id], !same || was[id] !== false);
        });
        if (same) {
          rows = tickedNow.filter(function (id) { return !listed[id]; })
            .map(function (id) { seedInfo(id); return cpModelRow(known[id], true); })
            .concat(rows);
        }
        listEl.innerHTML = rows.length ? rows.join('')
          : '<div class="cp-empty">The endpoint answered but listed no models — type the ids by hand below.</div>';
        listedFrom = { url: url, api: apiShape };
        count();
        filterModels();
        setStatus('Connected · ' + found.length + ' model' + (found.length === 1 ? '' : 's') + ' listed' +
          (found.length > 200 ? ' — a service holds at most 200, untick the rest' : ''), 'ok');
      }).catch(function (e) {
        setStatus('Could not connect: ' + e.message, 'bad');
      });
    };

    // The TierMux catalog list, and the provider a known pick came from: the
    // curated presets above stay the front door, this is everyone else. A
    // known pick tells the discovery route who to enrich ids against.
    var knownList = [];
    var knownAlias = null;
    var selectKnown = function (btn, k) {
      Array.prototype.forEach.call(dlg.querySelectorAll('[data-preset],[data-known]'), function (x) { x.setAttribute('aria-pressed', 'false'); });
      if (btn) btn.setAttribute('aria-pressed', 'true');
      setStatus('');
      if (!k) return;
      knownAlias = k.provider_id;
      el('cpId').value = k.provider_id;
      el('cpName').value = k.display_name;
      el('cpUrl').value = k.base_url;
      el('cpApi').value = 'openai';
      keyUi();
      el('cpKeyless').checked = false;
      // The dataset prices every model, so a service-wide "free to run" would
      // contradict it; the per-model rows below carry the truth.
      svcDefaults = { tier: 'mid', context_window: '', free: false, tools: false, vision: false, reasoning: false, rpm: '', rpd: '' };
      var link = el('cpKeyLink');
      link.style.display = 'none';
      setStatus('Reading the TierMux catalog reference for ' + k.display_name + '…');
      api('/panel/api/known-models?provider=' + encodeURIComponent(k.provider_id), {}).then(function (r) {
        var rows = r.models || [];
        rows.forEach(function (info) { seedInfo(info); });
        listEl.innerHTML = rows.length ? rows.map(function (info) { return cpModelRow(known[info.model_id], true); }).join('')
          : '<div class="cp-empty">The reference lists no models for this provider — test the connection instead.</div>';
        // The reference stands in for the endpoint until the real read: a
        // same-endpoint Test connection then keeps every tick and reconciles.
        listedFrom = { url: k.base_url, api: 'openai' };
        count();
        filterModels();
        setStatus(rows.length + ' known model' + (rows.length === 1 ? '' : 's') + ' — paste the key; Test connection confirms the real list.');
        el('cpKey').focus();
      }).catch(function () {
        setStatus('Could not load the reference model list — Test connection still works.', 'bad');
        el('cpKey').focus();
      });
    };

    // The preset picker: one click fills the whole form from the known
    // provider, shows where the key comes from, and puts the focus where the
    // next keystroke belongs — the key field, or straight to the model sync
    // for a keyless local endpoint.
    // The key field's label, hint and button wording follow the API shape: an
    // account service takes a login token set, verified by Test account.
    var keyUi = function () {
      var shape = el('cpApi').value;
      var acct = shape === 'kiro' || shape === 'qoder';
      el('cpKeyLabel').textContent = acct ? 'Account token' : 'API key';
      el('cpKeyHint').textContent = acct ? 'paste the login token' : '(empty for a keyless endpoint)';
      el('btnTestCustom').textContent = acct ? 'Test account' : 'Test connection';
      var hintEl = el('cpKeyNote');
      var hint = '';
      if (acct) {
        var chosen = GATEWAY_PRESETS.filter(function (p) { return p.id === el('cpId').value; })[0];
        hint = (chosen && chosen.hint) ||
          (shape === 'kiro'
            ? 'Kiro IDE → ~/.aws/sso/cache/kiro-auth-token.json — paste the whole file (or just its refreshToken).'
            : 'Paste the PAT from the Qoder CLI SDK (docs.qoder.com → CLI → SDK authentication).');
      }
      if (hintEl) { hintEl.textContent = hint; hintEl.style.display = hint ? '' : 'none'; }
    };
    el('cpApi').addEventListener('change', keyUi);
    keyUi();

    var selectPreset = function (btn, p) {
      Array.prototype.forEach.call(dlg.querySelectorAll('[data-preset]'), function (x) { x.setAttribute('aria-pressed', 'false'); });
      if (btn) btn.setAttribute('aria-pressed', 'true');
      setStatus('');
      if (!p) { keyUi(); el('cpUrl').focus(); return; }
      el('cpId').value = p.id;
      el('cpName').value = p.name;
      el('cpUrl').value = p.url;
      el('cpApi').value = p.api || 'openai';
      el('cpKeyless').checked = !!p.keyless;
      svcDefaults = { tier: p.tier || 'mid', context_window: '', free: p.free !== false, tools: p.tools !== false,
        vision: !!p.vision, reasoning: !!p.reasoning, rpm: '', rpd: '' };
      var link = el('cpKeyLink');
      if (p.key) { link.href = p.key; link.style.display = ''; link.textContent = 'Get a ' + p.name + ' API key →'; }
      else link.style.display = 'none';
      keyUi();
      // An account preset fills its fixed model set right away: there is no
      // /models endpoint to discover, and the models are why you came.
      if (p.account && Array.isArray(p.models) && p.models.length) {
        p.models.forEach(function (id) { seedInfo({ model_id: id }); });
        listEl.innerHTML = p.models.map(function (id) { return cpModelRow(known[id], true); }).join('');
        listedFrom = { url: p.url, api: p.api };
        count();
        filterModels();
        setStatus(p.models.length + ' models of the ' + p.name + ' account — paste the token and Test account verifies it.');
        el('cpKey').focus();
        return;
      }
      if (p.keyless) sync(el('btnTestCustom')); else el('cpKey').focus();
    };
    Array.prototype.forEach.call(dlg.querySelectorAll('[data-preset]'), function (b) {
      b.addEventListener('click', function () {
        var i = Number(b.getAttribute('data-preset'));
        selectPreset(b, i >= 0 ? GATEWAY_PRESETS[i] : null);
      });
    });
    var search = el('cpPresetSearch');
    if (search) search.addEventListener('input', function () {
      var q = search.value.trim().toLowerCase();
      Array.prototype.forEach.call(dlg.querySelectorAll('[data-preset],[data-known]'), function (b) {
        b.style.display = !q || (b.getAttribute('data-name') || '').indexOf(q) !== -1 ? '' : 'none';
      });
    });

    // Load the TierMux catalog list once per open. Skips the curated ids so
    // no provider appears twice. An edit hides the picker entirely, so the
    // load is add-only.
    if (!state.customForm) {
      api('/panel/api/known-providers', {}).then(function (r) {
        var curated = {};
        GATEWAY_PRESETS.forEach(function (p) { curated[p.id] = true; });
        knownList = (r.providers || []).filter(function (k) { return !curated[k.provider_id]; });
        var host = el('cpKnown');
        if (!host) return;
        host.innerHTML = knownList.length ? knownList.map(function (k, i) {
          return '<button type="button" class="cp-preset" data-known="' + i + '" data-name="' + esc((k.display_name + ' ' + k.provider_id).toLowerCase()) + '" aria-pressed="false">' +
            '<b>' + esc(k.display_name) + '</b><span>' + esc(String(k.base_url || '').replace(/^https?:\/\//, '')) + '</span></button>';
        }).join('') : '<div class="cp-empty">No reference providers — regenerate with <code class="inline">npm run known:update</code>.</div>';
        Array.prototype.forEach.call(host.querySelectorAll('[data-known]'), function (b) {
          b.addEventListener('click', function () {
            selectKnown(b, knownList[Number(b.getAttribute('data-known'))]);
          });
        });
        if (search && search.value) search.dispatchEvent(new Event('input'));
      }).catch(function () {
        var host = el('cpKnown');
        if (host) host.innerHTML = '<div class="cp-empty">Reference list could not be loaded — the curated presets above still work.</div>';
      });
    }

    el('btnTestCustom').addEventListener('click', function () {
      var shape = el('cpApi').value;
      if (shape === 'kiro' || shape === 'qoder') {
        var tok = v('cpKey');
        if (!tok) { setStatus('Paste the account token first — the hint above says where it lives.', 'bad'); return; }
        run(el('btnTestCustom'), api('/panel/api/token-test', { method: 'POST', body: { api: shape, token: tok } })
          .then(function (r) {
            // The provider rotates the refresh token on every mint, so the
            // RETURNED set is what the save must store — the pasted one dies
            // with this test.
            el('cpKey').value = r.token;
            setStatus('Account ' + (r.account || 'ok') + ' verified — token refreshed, valid until ' +
              new Date(r.expires_at).toLocaleString() + '. Save now.');
          })
          .catch(function (e) { setStatus('Token rejected: ' + e.message, 'bad'); }));
        return;
      }
      run(el('btnTestCustom'), sync());
    });
    // Pasting a key is the moment the answer is known: sync on the way out of
    // the field rather than making the operator hunt for a second button.
    var lastKey = '';
    el('cpKey').addEventListener('blur', function () {
      var k = v('cpKey');
      if (k && k !== lastKey && v('cpUrl')) { lastKey = k; run(el('btnTestCustom'), sync()); }
    });
    el('cpKeyless').addEventListener('change', function () {
      if (el('cpKeyless').checked && v('cpUrl')) run(el('btnTestCustom'), sync());
    });

    el('btnCancelCustom').addEventListener('click', close);
    dlg.addEventListener('cancel', function (e) { e.preventDefault(); close(); });
    el('btnSaveCustom').addEventListener('click', function () {
      var ids = [];
      ticked().concat(splitIds(v('cpExtra'))).forEach(function (id) { if (ids.indexOf(id) === -1) ids.push(id); });
      if (!ids.length) { setStatus('Tick at least one model, or type an id by hand.', 'bad'); return; }
      if (ids.length > 200) { setStatus('A service holds at most 200 models — untick ' + (ids.length - 200) + '.', 'bad'); return; }
      // The rows left unticked, so a Refresh of this service does not bring
      // them back. An id typed by hand below is routed whatever its row says.
      var declined = boxes().filter(function (x) { return !x.checked; })
        .map(function (x) { return x.value; })
        .filter(function (id) { return ids.indexOf(id) === -1; });
      var body = {
        provider_id: v('cpId'), display_name: v('cpName'), base_url: v('cpUrl'), api_key: v('cpKey'),
        api: v('cpApi'),
        tier: svcDefaults.tier, context_window: svcDefaults.context_window, keyless: el('cpKeyless').checked,
        free: svcDefaults.free, tools: svcDefaults.tools, vision: svcDefaults.vision, reasoning: svcDefaults.reasoning,
        rpm: svcDefaults.rpm, rpd: svcDefaults.rpd,
        // Objects where the form knows something about the model, bare ids
        // where it does not — the server accepts both.
        models: ids.map(function (id) { return known[id] ? Object.assign({}, known[id]) : id; }),
        declined: declined
      };
      run(el('btnSaveCustom'), api('/panel/api/custom-providers', { method: 'POST', body: body })
        .then(function (r) {
          close();
          state.openSvc[r.provider_id] = true;
          toast(r.provider_id + ' saved with ' + r.model_count + ' model' + (r.model_count === 1 ? '' : 's'));
          return load();
        }));
    });
    if (dlg.showModal) dlg.showModal();
    var first = el('cpPresetSearch') || el('cpId');
    if (first && !(first.readOnly)) first.focus();
  }

  /* ---------------- add or price a model ---------------- */

  // One model on one service: the row the gateway routes to, with the price,
  // context and capabilities the operator says it has.
  //
  // Editing a CATALOG row is allowed and is the point: a gateway that sells
  // access needs to price models the catalog calls free, and a catalog's
  // context window is not always what a given key is allowed to send. The
  // override is stored separately (custom_models) so the rest of that
  // service's list keeps updating from the seed.
  function modelDialogHtml(d, f) {
    var providers = (d.providers || []).slice().sort(function (a, b) {
      return String(a.display_name || a.provider_id).localeCompare(String(b.display_name || b.provider_id));
    });
    var tiers = ['frontier', 'strong', 'mid', 'small'];
    var editing = !!f.editing;
    var band = tiers.indexOf(f.tier) === -1 ? 'mid' : f.tier;
    return '<div class="panel-head" style="padding-left:0;padding-right:0"><h3>' + (editing ? 'Edit model' : 'Add a model') + '</h3>' +
      '<span class="eyebrow">' + (editing ? esc(f.provider_id) : providers.length + ' services') + '</span></div>' +
      '<div class="row-form">' +
      '<label class="field">Service<select id="mdProvider"' + (editing ? ' disabled' : '') + '>' +
      providers.map(function (p) {
        return '<option value="' + esc(p.provider_id) + '"' + ((f.provider_id || '') === p.provider_id ? ' selected' : '') + '>' +
          esc(p.display_name || p.provider_id) + ' · ' + (p.model_count || (p.models || []).length) + ' models</option>';
      }).join('') + '</select></label>' +
      '<label class="field" style="flex:2 1 260px">Model id<input id="mdModel" value="' + esc(f.model_id || '') + '" placeholder="deepseek-chat" autocomplete="off"' + (editing ? ' readonly' : '') + '></label>' +
      '</div>' +
      '<div class="row-form" style="margin-top:11px">' +
      '<label class="field" style="flex:1 1 220px">Display name<input id="mdName" value="' + esc(f.display_name || '') + '" placeholder="optional — shown on the site" autocomplete="off"></label>' +
      '<label class="field">Quality band<select id="mdTier">' + tiers.map(function (t) {
        return '<option value="' + t + '"' + (band === t ? ' selected' : '') + '>' + t + '</option>';
      }).join('') + '</select></label>' +
      '<label class="field">Context window<input id="mdCtx" value="' + esc(f.context_window || '') + '" placeholder="128000" inputmode="numeric" autocomplete="off"></label>' +
      '</div>' +
      '<div class="row-form" style="margin-top:11px">' +
      '<label class="field">Price in / 1M<input id="mdPriceIn" value="' + esc(f.input_price || '') + '" placeholder="0" inputmode="decimal" autocomplete="off"></label>' +
      '<label class="field">Price out / 1M<input id="mdPriceOut" value="' + esc(f.output_price || '') + '" placeholder="0" inputmode="decimal" autocomplete="off"></label>' +
      '<label class="field" style="flex-direction:row;align-items:center;gap:8px;flex:0 0 auto"><input type="checkbox" id="mdFree" style="width:auto"' + (f.free !== false ? ' checked' : '') + '> free to run</label>' +
      '</div>' +
      '<div class="row-form" style="margin-top:11px;align-items:center">' +
      '<label class="field" style="flex-direction:row;align-items:center;gap:8px;flex:0 0 auto"><input type="checkbox" id="mdTools" style="width:auto"' + (f.tools ? ' checked' : '') + '> tools</label>' +
      '<label class="field" style="flex-direction:row;align-items:center;gap:8px;flex:0 0 auto"><input type="checkbox" id="mdVision" style="width:auto"' + (f.vision ? ' checked' : '') + '> vision</label>' +
      '<label class="field" style="flex-direction:row;align-items:center;gap:8px;flex:0 0 auto"><input type="checkbox" id="mdReasoning" style="width:auto"' + (f.reasoning ? ' checked' : '') + '> reasoning</label>' +
      '</div>' +
      '<div class="row-form" style="margin-top:14px">' +
      (editing ? '<button class="danger" type="button" id="btnDeleteModel"' + (f.shared ? ' data-remove-from-picker="1"' : '') + '>Remove</button>' : '') +
      '<span style="flex:1"></span>' +
      '<button class="ghost" type="button" id="btnCancelModel">Cancel</button>' +
      '<button class="primary" type="button" id="btnSaveModel">Save model</button>' +
      '</div>' +
      (editing && f.shared ? '<p class="hint tight">This id is a fixed part of <strong>' + esc(f.provider_id) +
        '</strong>\'s own list, so it cannot be removed here — switching it off is what stops it serving. ' +
        'Remove takes it out of every one of your models, and it stays switched off until you switch it back on.</p>' : '') +
      '<p class="hint tight">The service keeps the rest of its list — this changes one row. ' +
      '<strong>free to run</strong> is what the price table shows as $0; the two prices are per million tokens and feed the cost column and the storefront. ' +
      'The band is what <code class="inline">auto</code> ranks on, and the capabilities decide which requests may be routed to it.</p>';
  }

  // One of your models, opened on one pair: untick it there to take it out of
  // that chain, or tick it under every other service carrying the same model.
  // The way back from a catalog row to the names that serve it -- a row a
  // chain chose exists because of that chain, and only the chain can retire it.
  function modelPickerAt(provider, model) {
    state.tab = 'routes';
    state.map = {
      name: '', strategy: 'ordered', selected: [], off: [], ids: true, editing: '', open: true,
      title: '', desc: '', ctx: '', priceIn: '', priceOut: '', tools: false, vision: false, reasoning: false, capsTouched: false,
      weights: {}, caps: {}, serve: 'any', cost: 'all', minCtx: '', sort: '',
      // "This one" mode shows the pair regardless; the box starts on the
      // model's short name so switching back to every service lists the other
      // services carrying it, not just the one this was clicked from.
      q: String(model || '').split('/').pop(),
      pair: provider + '/' + model
    };
    render();
    // The page is rendered, not navigated to: the nav's highlight follows.
    Array.prototype.forEach.call(document.querySelectorAll('.nav button'), function (b) {
      b.classList.toggle('active', b.getAttribute('data-tab') === 'mapping');
    });
    var panel = document.getElementById('mapFormPanel');
    if (panel) panel.scrollIntoView({ block: 'center' });
  }

  function openModelDialog(prefill) {
    prefill = Object.assign({}, prefill || {});
    // Editing a row that is a fixed part of its service's list: there is
    // nothing to delete, so the button changes what it means.
    if (prefill.editing) {
      var src = (state.data.providers || []).filter(function (x) { return x.provider_id === prefill.provider_id; })[0];
      var row = src ? (src.models || []).filter(function (x) { return x.model_id === prefill.model_id; })[0] : null;
      prefill.shared = !(row && row.custom);
    }
    var dlg = document.createElement('dialog');
    dlg.className = 'auth-card custom-dialog';
    dlg.innerHTML = modelDialogHtml(state.data || {}, prefill);
    document.body.appendChild(dlg);
    var el = function (id) { return dlg.querySelector('#' + id); };
    var v = function (id) { var x = el(id); return x ? x.value.trim() : ''; };
    var close = function () {
      if (dlg.open) dlg.close();
      if (dlg.parentNode) dlg.parentNode.removeChild(dlg);
    };

    el('btnCancelModel').addEventListener('click', close);
    dlg.addEventListener('cancel', function (e) { e.preventDefault(); close(); });

    el('btnSaveModel').addEventListener('click', function () {
      var body = {
        provider_id: el('mdProvider').value,
        model_id: v('mdModel'),
        display_name: v('mdName'),
        tier: v('mdTier'),
        context_window: v('mdCtx'),
        free: el('mdFree').checked,
        input_price: v('mdPriceIn'),
        output_price: v('mdPriceOut'),
        tools: el('mdTools').checked,
        vision: el('mdVision').checked,
        reasoning: el('mdReasoning').checked
      };
      run(el('btnSaveModel'), api('/panel/api/models/custom', { method: 'POST', body: body })
        .then(function (r) {
          close();
          toast(body.model_id + (r.is_new ? ' added to ' : ' updated on ') + body.provider_id);
          return load();
        }));
    });

    var del = el('btnDeleteModel');
    if (del && del.getAttribute('data-remove-from-picker')) {
      // A catalog row has no delete: it is there because a service lists it.
      // Removing it means taking it out of the names of yours that carry it,
      // so the picker opens on the pair and the chain is unticked there.
      del.addEventListener('click', function () {
        close();
        modelPickerAt(prefill.provider_id, prefill.model_id);
      });
    } else if (del) {
      del.addEventListener('click', function () {
        run(del, api('/panel/api/models/custom/delete', {
          method: 'POST', body: { provider_id: prefill.provider_id, model_id: prefill.model_id }
        }).then(function () {
          close();
          toast(prefill.model_id + ' no longer carries your override');
          return load();
        }));
      });
    }

    if (dlg.showModal) dlg.showModal();
    var first = el('mdModel');
    if (first && !first.readOnly) first.focus();
  }

  function modelChip(m, providerId) {
    var flags = '';
    // The band first: it is the catalog's quality judgement and the first thing
    // auto weighs, so it belongs where the eye lands before the capabilities.
    if (m.tier && m.tier !== 'unknown') flags += '<span class="flag tier ' + esc(m.tier) + '">' + esc(m.tier.toUpperCase()) + '</span>';
    if (m.free) flags += '<span class="flag free">FREE</span>';
    if (m.tools) flags += '<span class="flag">TOOLS</span>';
    if (m.vision) flags += '<span class="flag">VISION</span>';
    var isOn = m.enabled !== false;
    if (providerId) {
      return '<button type="button" role="switch" aria-checked="' + (isOn ? 'true' : 'false') + '" ' +
        'class="chip chip-toggle' + (isOn ? '' : ' off') + '" ' +
        'data-toggle-model="' + esc(providerId) + '" data-model="' + esc(m.model_id) + '" ' +
        'title="' + esc((isOn ? 'Click to turn OFF · ' : 'Click to turn ON · ') + (m.display_name || m.model_id)) + '">' +
        '<span class="chip-dot" aria-hidden="true"></span>' +
        esc(m.model_id) + flags + '</button>';
    }
    return '<span class="chip' + (isOn ? '' : ' off') + '" title="' + esc(m.display_name || m.model_id) + '">' + esc(m.model_id) + flags + '</span>';
  }

  /* ================= models ================= */

  function viewModels(d) {
    var total = d.providers.reduce(function (n, p) { return n + p.models.length; }, 0);
    var h = pageHead('Models',
      'All models available behind <code class="inline">prism</code>. Toggle any model on or off.',
      '<div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;justify-content:flex-end">' +
      '<span class="eyebrow">' + d.providers.length + ' providers · ' + fmt(total) + ' models' +
      (d.config ? ' · v' + esc(d.config.version) : '') + '</span>' +
      '<button class="primary" id="btnAddModel">Add model</button></div>');

    h += '<div class="body">';
    if (!d.providers.length) return h + '<div class="panel">' + empty('No providers yet', 'Models arrive with a service — add one under Services, then its models are listed here.') + '</div></div>';


    var rows = flatModels(d);
    // Which of your models carry each pair, so a card says so without a query.
    var refs = {};
    (d.routes || []).forEach(function (a) {
      var pairs = String(a.match || '').split(',').map(function (x) { return x.trim(); }).filter(Boolean);
      pairs = pairs.concat(((d.mapping_off || {})[a.alias] || []));
      pairs.forEach(function (pair) { (refs[pair] = refs[pair] || []).push(a.alias); });
    });
    rows.forEach(function (r) {
      r.names = refs[r.provider.provider_id + '/' + r.model_id] || [];
      // The "YOURS" tag is for a row the operator made here. A row that only a
      // chain chose is named by that chain instead.
      r.custom = r.custom && !r.owned;
    });
    var q = state.modelSearch.toLowerCase();
    var f = state.modelFlags || {};
    var pv = state.modelProvider;
    var band = function (r) { return costBand(r.free, r.input_price, r.output_price); };
    var shown = rows.filter(function (r) {
      if (pv && r.provider.provider_id !== pv) return false;
      if (q && r.model_id.toLowerCase().indexOf(q) === -1 && r.provider.display_name.toLowerCase().indexOf(q) === -1) return false;
      // Free and Paid are opposites, and a pair with no prices at all is
      // neither: it matches no cost filter until someone says what it costs.
      if (f.free && !r.free) return false;
      if (f.paid && (r.free || band(r) === 'unset')) return false;
      if (f.tools && !r.tools) return false;
      if (f.vision && !r.vision) return false;
      if (f.reasoning && !r.reasoning) return false;
      if (state.modelCtx && (!r.context_window || r.context_window < Number(state.modelCtx))) return false;
      if (state.modelCost && band(r) !== state.modelCost) return false;
      if (state.modelBand && (r.tier || 'mid') !== state.modelBand) return false;
      return true;
    });
    // Sorts leave the routing order alone unless one is picked, and break
    // ties by id so a re-render never shuffles rows. Unmeasured rows go last
    // in the observed sorts — unknown is not fast, and unknown is not reliable.
    if (state.modelSort) {
      var byId = function (a, b) { return a.model_id.localeCompare(b.model_id); };
      shown = shown.slice().sort(function (a, b) {
        if (state.modelSort === 'price') {
          var rank = { free: 0, lt05: 1, lt2: 2, gte2: 3, unset: 9 };
          return (rank[band(a)] - rank[band(b)]) || byId(a, b);
        }
        if (state.modelSort === 'ctx') return (b.context_window || 0) - (a.context_window || 0) || byId(a, b);
        var la = a.observed && a.observed.latency_ms, lb = b.observed && b.observed.latency_ms;
        var sa = a.observed && a.observed.samples >= 3 && a.observed.success_rate != null ? a.observed.success_rate : null;
        var sb = b.observed && b.observed.samples >= 3 && b.observed.success_rate != null ? b.observed.success_rate : null;
        var ta = a.observed && a.observed.tok_per_sec, tb = b.observed && b.observed.tok_per_sec;
        if (state.modelSort === 'ttfb') return (la && lb ? la - lb : (la ? -1 : (lb ? 1 : 0))) || byId(a, b);
        if (state.modelSort === 'tokps') return (ta && tb ? tb - ta : (ta ? -1 : (tb ? 1 : 0))) || byId(a, b);
        return (sa !== null && sb !== null ? sb - sa : (sa !== null ? -1 : (sb !== null ? 1 : 0))) || byId(a, b);
      });
    }

    var anyFilter = state.modelProvider || state.modelCtx || state.modelCost || state.modelBand || state.modelSort ||
      Object.keys(state.modelFlags || {}).some(function (k) { return state.modelFlags[k]; });
    var yours = rows.filter(function (r) { return r.custom; }).length;
    var keyed = {};
    d.providers.forEach(function (p) { if (p.key_count || p.keyless) keyed[p.provider_id] = 1; });
    var serve = rows.filter(function (r) { return keyed[r.provider.provider_id]; }).length;

    // A slim figure strip, not five cards floating apart: the numbers are a
    // caption for the grid below, so they read as one bar.
    h += '<div class="mstats">' +
      '<div><b>' + fmt(rows.length) + '</b><span>models</span></div>' +
      '<div><b>' + fmt(rows.filter(function (r) { return r.free; }).length) + '</b><span>free</span></div>' +
      '<div><b>' + fmt(serve) + '</b><span>servable now</span></div>' +
      '<div><b>' + fmt(yours) + '</b><span>yours</span></div>' +
      '<div><b>' + fmt(d.providers.length) + '</b><span>services</span></div></div>';

    // The provider is a dropdown, not a chip per service: forty-nine buttons
    // wrapping three rows deep is a wall, and the one question it answers --
    // "which of this service's models are here" -- a select answers in a line.
    // Primary row: search, provider, sort. Secondary row: the capability and
    // cost refinements, which most visits never touch.
    var provOpts = d.providers.map(function (p) {
      return [p.provider_id, p.display_name + ' · ' + p.model_count + (p.enabled ? '' : ' (off)')];
    });
    h += '<div class="toolbar mmt-primary">' +
      '<div class="search">' + svg('search', 14) +
      '<input id="modelSearch" placeholder="Search model or provider" value="' + esc(state.modelSearch) + '" autocomplete="off"></div>' +
      selectHtml('modelProvider', 'Provider', 'All providers · ' + d.providers.length, provOpts, pv) +
      selectHtml('modelSort', 'Sort order', 'Sort: routing order',
        [['price', 'cheapest first'], ['ctx', 'largest context'], ['ttfb', 'fastest first byte'], ['tokps', 'fastest generation'], ['success', 'most reliable']], state.modelSort) +
      '<span class="eyebrow tally">' + fmt(shown.length) + ' of ' + fmt(rows.length) + '</span></div>';

    h += '<div class="toolbar mmt-secondary">' +
      ['free', 'paid', 'tools', 'vision', 'reasoning'].map(function (k) {
        return '<button class="filter" data-mflag="' + k + '" aria-pressed="' + (!!(state.modelFlags || {})[k]) + '"' +
          (k === 'paid' ? ' title="Not free, and carrying a price"' : '') + '>' +
          k.charAt(0).toUpperCase() + k.slice(1) + '</button>';
      }).join('') +
      selectHtml('modelCtx', 'Minimum context', 'Context: any', CTX_FLOORS, state.modelCtx) +
      selectHtml('modelCost', 'Cost band', 'Cost: any', COST_BANDS, state.modelCost) +
      selectHtml('modelBand', 'Quality band', 'Band: any', [['frontier', 'frontier'], ['strong', 'strong'], ['mid', 'mid'], ['small', 'small']], state.modelBand) +
      (anyFilter ? '<button class="filter" id="modelClear">Clear</button>' : '') +
      '</div>';

    if (!shown.length) {
      h += '<div class="panel">' + empty('Nothing matches', 'No model or provider matches the current search and filter.') + '</div></div>';
      return h;
    }

    // One card per model, not one row per pair. The table answered "what does
    // this service carry"; the operator's question is "what can a caller ask
    // for, what does it cost, and is it on" -- and the same answer can be
    // asked by several services, which is the whole point of a router.
    // One section per service: the Models tab answers "what does this
    // service carry and which of its models are on", so the provider is the
    // heading and its models sit under it, with one switch for the whole list.
    var groups = [], byPid = {};
    shown.forEach(function (r) {
      var pid = r.provider.provider_id;
      if (!byPid[pid]) { byPid[pid] = { provider: r.provider, rows: [] }; groups.push(byPid[pid]); }
      byPid[pid].rows.push(r);
    });
    h += '<div class="mgroups">';
    groups.forEach(function (g) {
      var onCount = g.rows.filter(function (r) { return r.enabled; }).length;
      var gst = serviceState(g.provider);
      h += '<section class="mgroup">';
      h += '<div class="mgroup-head">' +
        '<span class="avatar ' + gst.tone + '">' + esc(initials(g.provider.display_name)) + '</span>' +
        '<div class="mgroup-id"><div class="mgroup-name">' + esc(g.provider.display_name) +
          (g.provider.custom ? ' <span class="svc-tag">custom</span>' : '') + '</div>' +
          '<div class="mgroup-count">' + esc(g.provider.base_url) + '</div></div>' +
        '<div class="mgroup-acts">' +
          '<span class="eyebrow">' + onCount + ' of ' + g.rows.length + ' on</span>' +
          '<button class="svc-act" data-models-bulk="' + esc(g.provider.provider_id) + '" data-on="1" title="Switch every model of this service on">All on</button>' +
          '<button class="svc-act" data-models-bulk="' + esc(g.provider.provider_id) + '" data-on="0" title="Switch every model of this service off">All off</button>' +
        '</div></div>';
      h += '<div class="mcards">';
      g.rows.forEach(function (r) {
      var st = serviceState(r.provider);
      var caps = [];
      if (r.custom) caps.push('YOURS');
      if (r.tools) caps.push('TOOLS');
      if (r.vision) caps.push('VISION');
      if (r.reasoning) caps.push('THINK');
      if (r.recommended) caps.push('PICK');
      var siblings = (r.siblings || []).filter(function (s2) { return s2 !== r.model_id; });
      var price = r.free ? 'free' : (r.input_price || r.output_price)
        ? '$' + (r.input_price || 0) + ' in · $' + (r.output_price || 0) + ' out'
        : 'not priced';
      h += '<article class="mcard' + (r.enabled && r.provider.enabled ? '' : ' off') + '">' +
        '<header class="mcard-top">' +
          '<button class="mcard-id mono" data-edit-model="' + esc(r.provider.provider_id) + '" data-model="' + esc(r.model_id) + '" ' +
            'title="Price, context and capabilities for ' + esc(r.model_id) + '">' + esc(r.model_id) + '</button>' +
          '<button class="switch" role="switch" aria-checked="' + (r.enabled ? 'true' : 'false') + '" ' +
            'data-toggle-model="' + esc(r.provider.provider_id) + '" data-model="' + esc(r.model_id) + '" ' +
            'aria-label="' + (r.enabled ? 'Switch off ' : 'Switch on ') + esc(r.model_id) + ' on ' + esc(r.provider.display_name) + '"></button>' +
        '</header>' +
        '<div class="mcard-meta">' +
          '<button class="mcard-svc" data-open-svc="' + esc(r.provider.provider_id) + '" title="Open keys for ' + esc(r.provider.display_name) + '">' +
            '<span class="mark ' + st.tone + '"></span>' + esc(r.provider.display_name) + '</button>' +
          '<span class="mcard-tier">' + esc(r.tier || 'mid') + '</span>' +
        '</div>' +
        '<dl class="mcard-facts">' +
          '<div><dt>Context</dt><dd>' + (r.context_window ? Math.round(r.context_window / 1024) + 'k' : '—') + '</dd></div>' +
          '<div><dt>Price / 1M</dt><dd class="' + (r.free ? 'ok' : '') + '">' + esc(price) + '</dd></div>' +
          '<div><dt>Today</dt><dd>' + esc(observedCell(r)) + '</dd></div>' +
        '</dl>' +
        (caps.length ? '<div class="mcard-caps">' + caps.map(function (c) { return '<span>' + esc(c) + '</span>'; }).join('') + '</div>' : '') +
        (siblings.length ? '<div class="mcard-also">also ' + esc(siblings.slice(0, 3).join(', ')) + (siblings.length > 3 ? ' +' + (siblings.length - 3) : '') + '</div>' : '') +
        // Which names of yours this pair sits in: the row's place in the
        // storefront, and the way back to the chain that put it there.
        (r.names && r.names.length ? '<div class="mcard-also">in ' + '<button type="button" class="linkish" data-model-refs="' + esc(r.provider.provider_id) + '" data-model="' + esc(r.model_id) + '" ' +
          'title="See this model in your own models, or add it to one">' + esc(r.names.join(', ')) + '</button></div>' : '') +
      '</article>';
      });
      h += '</div></section>';
    });
    h += '</div>';
    h += '</div>';
    h += '</div>';

    h += '</div>';
    return h;
  }

  // "1.2s · 95% · 3/50": observed time to first byte, observed success rate,
  // and requests today against the catalog's daily cap when one is known.
  // A pair this install has never sent anything to shows a dash, on purpose:
  // an unobserved pair is not a bad one.
  function observedCell(r) {
    var o = r.observed;
    var parts = [];
    if (o && o.latency_ms) parts.push(o.latency_ms >= 1000 ? (o.latency_ms / 1000).toFixed(1) + 's' : o.latency_ms + 'ms');
    if (o && o.tok_per_sec) parts.push(Math.round(o.tok_per_sec) + ' tok/s');
    if (o && o.success_rate !== null && o.success_rate !== undefined && o.samples >= 3) parts.push(Math.round(o.success_rate * 100) + '%');
    if (r.rpd) parts.push(((o && o.day_count) || 0) + '/' + r.rpd);
    if (o && o.cooldown_until) return '<span style="color:var(--warn)">paused</span>';
    return parts.length ? esc(parts.join(' · ')) : '—';
  }

  // Every row the Models tab can draw, with the other spellings of the same
  // model attached: a card says "also deepseek-ai/DeepSeek-V4.1-Flash" instead
  // of the operator finding out by scrolling past a duplicate. Siblings are
  // the ids that resolve to the same normalized key (config.js), which is also
  // the set a request fails over between.
  function flatModels(d) {
    var out = [];
    var byKey = {};
    d.providers.forEach(function (p) {
      p.models.forEach(function (m) {
        var key = m.key || normalizeKey(m.model_id);
        m.$key = key;
        out.push({
          model_id: m.model_id, provider: p, free: m.free, tools: m.tools,
          vision: m.vision, reasoning: m.reasoning, context_window: m.context_window,
          input_price: m.input_price, output_price: m.output_price, enabled: m.enabled,
          recommended: m.recommended, rpm: m.rpm, rpd: m.rpd, observed: m.observed,
          // The band the router ranks on, so the Models tab can filter on the
          // same judgement auto makes.
          tier: m.tier, key: key,
          custom: m.custom,
          // Only one of your models' own pick: the card says which, and the
          // chain that chose it is the only thing that can retire the row.
          owned: !!m.owned
        });
        (byKey[key] = byKey[key] || []).push(m.model_id);
      });
    });
    out.forEach(function (r) { r.siblings = byKey[r.key] || [r.model_id]; });
    return out;
  }

  // Fallback normalizer for a model that arrived without one: same rule the
  // server uses, so a row that predates the key field still groups.
  function normalizeKey(id) {
    return String(id || '').toLowerCase().replace(/^@+/, '').split('/').pop()
      .replace(/:/g, '-').replace(/[-_.](19|20)\d{2}([-_.]\d{1,2}){0,2}$/, '')
      .split(/[-_.\s]+/).filter(Boolean).join('').replace(/[^a-z0-9]/g, '');
  }

  /* ================= connect ================= */

  // Connect is the first screen after a key exists, so it is laid out as three
  // numbered steps -- endpoint, key, client -- with an icon naming each one.
  // The only controls that matter are the copy buttons, and every value is
  // copyable on its own rather than as one wall of text.
  var CX_ICON = {
    globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3c2.4 2.5 3.7 5.6 3.7 9s-1.3 6.5-3.7 9c-2.4-2.5-3.7-5.6-3.7-9S9.6 5.5 12 3Z"/>',
    key: '<circle cx="8" cy="15.5" r="4.2"/><path d="m11 12.5 8-8"/><path d="m16.2 6.3 2.1 2.1"/><path d="m18.4 4.1 2.1 2.1"/>',
    terminal: '<rect x="2.5" y="4" width="19" height="16" rx="3"/><path d="m7 9 3 3-3 3"/><path d="M13 15h4"/>',
    lock: '<rect x="4.5" y="10" width="15" height="10.5" rx="2"/><path d="M8 10V7.5a4 4 0 0 1 8 0V10"/>',
    plus: '<path d="M12 5v14"/><path d="M5 12h14"/>',
    copy: ICON_COPY,
    trash: ICON_TRASH,
    spark: '<path d="M12 2.5v19"/><path d="m3.8 7.3 16.4 9.4"/><path d="m20.2 7.3-16.4 9.4"/>',
    code: '<path d="m8 7-5 5 5 5"/><path d="m16 7 5 5-5 5"/>',
    cube: '<path d="M12 2.8 3.2 7.4v9.2L12 21.2l8.8-4.6V7.4L12 2.8Z"/><path d="m3.2 7.4 8.8 4.6 8.8-4.6"/><path d="M12 12v9.2"/>',
    prompt: '<path d="m5 7 4.5 5L5 17"/><path d="M12.5 17H19"/>',
    bolt: '<path d="M13 2 3 14h8l-1 8 10-12h-8l1-8Z"/>',
    warn: '<path d="M12 3 2.5 20h19L12 3Z"/><path d="M12 9v5"/><path d="M12 17h.01"/>'
  };

  var AGENTS = [
    ['kilo', 'Kilo Code', 'cube'],
    ['claude', 'Claude Code', 'spark'],
    ['codex', 'Codex CLI', 'terminal'],
    ['cline', 'Cline', 'terminal'],
    ['roo', 'Roo Code', 'terminal'],
    ['sdk', 'OpenAI SDK', 'code'],
    ['curl', 'curl', 'prompt']
  ];

  function cxHead(icon, n, title, sub, side) {
    return '<div class="cx-head">' +
      '<span class="cx-badge">' + ico(icon) + '</span>' +
      '<div class="cx-headtext"><span class="eyebrow">Step ' + n + '</span>' +
      '<h3>' + title + '</h3>' + (sub ? '<p>' + sub + '</p>' : '') + '</div>' +
      (side ? '<div class="cx-side">' + side + '</div>' : '') + '</div>';
  }

  function cxPill(text, tone) {
    return '<span class="cx-pill' + (tone ? ' ' + tone : '') + '">' + esc(text) + '</span>';
  }

  // Icon-only on purpose: the value sits next to it, so a word would repeat
  // what the button already means. The label stays for screen readers.
  function copyCell(value) {
    return '<button class="fcopy" type="button" data-copy="' + esc(value) + '" title="Copy" aria-label="Copy ' + esc(value) + '">' +
      ico(ICON_COPY, 13) + '</button>';
  }

  function epTile(icon, name, value, note, primary) {
    return '<div class="cx-ep' + (primary ? ' primary' : '') + '">' +
      '<div class="cx-ep-top"><span class="cx-ep-ico">' + ico(icon) + '</span>' +
      '<span class="cx-ep-name">' + name + '</span>' + copyCell(value) + '</div>' +
      '<code class="cx-ep-val">' + esc(value) + '</code>' +
      '<span class="cx-ep-note">' + note + '</span></div>';
  }

  function keyRow(k) {
    var limits = [];
    if (k.rate_limit_rpm) limits.push(k.rate_limit_rpm + '/min');
    if (k.rate_limit_rpd) limits.push(k.rate_limit_rpd + '/day');
    return '<div class="cx-key">' +
      '<span class="cx-key-ico">' + ico(CX_ICON.key) + '</span>' +
      '<div class="cx-key-id"><b>' + esc(k.name) + '</b>' +
      '<span class="cell-sub">tmx_&bull;&bull;&bull;&bull;' + esc(k.key_hint) + ' · ' + esc(limits.join(' · ') || 'no limit') + '</span></div>' +
      '<div class="cx-key-stats">' +
      '<span><b>' + fmt(k.request_count) + '</b><em>calls</em></span>' +
      '<span><b>' + esc(relTime(k.last_used_at)) + '</b><em>last used</em></span></div>' +
      '<button class="cx-icon-btn" type="button" data-revoke-key="' + esc(k.id) + '" title="Revoke ' + esc(k.name) + '" aria-label="Revoke ' + esc(k.name) + '">' +
      ico(CX_ICON.trash) + '</button></div>';
  }

  function viewConnect(d) {
    var origin = location.origin;
    var live = d.api_keys.filter(function (k) { return !k.revoked; });
    var K = state.freshKey || state.pastedKey || 'YOUR_KEY';
    var haveKey = K !== 'YOUR_KEY';
    var agent = AGENTS.filter(function (a) { return a[0] === state.agent; })[0] || AGENTS[0];
    var modelCount = d.config ? (d.config.model_count || 0) : 0;

    var h = pageHead('API Keys', 'Create keys and connect your apps or coding agents to Prism.');

    h += '<div class="body">';

    // A one-glance summary: endpoint, key state, client. The same three things
    // the step panels below ask for, so the page answers "am I connected?" at
    // the top before anyone scrolls.
    h += '<div class="cx-summary">' +
      '<div class="cx-sum-item"><span class="cx-sum-ico">' + ico(CX_ICON.globe) + '</span>' +
      '<div class="cx-sum-body"><span class="eyebrow">Gateway endpoint</span><b class="mono">' + esc(origin) + '</b></div></div>' +
      '<div class="cx-sum-item"><span class="cx-sum-ico ' + (live.length ? 'ok' : 'warn') + '">' + ico(CX_ICON.key) + '</span>' +
      '<div class="cx-sum-body"><span class="eyebrow">Gateway keys</span><b>' +
      (live.length ? live.length + ' active' + (state.freshKey ? ' · one just created' : '') : 'None yet — create one below') +
      '</b></div></div>' +
      '<div class="cx-sum-item"><span class="cx-sum-ico">' + ico(CX_ICON.terminal) + '</span>' +
      '<div class="cx-sum-body"><span class="eyebrow">Client</span><b>' + esc(agent[1]) + '</b></div></div>' +
      '</div>';

    /* ---- 1. the endpoint ---- */

    h += '<div class="panel cx-panel">' +
      cxHead(CX_ICON.globe, 1, 'Your endpoint', 'The same gateway answers three URL shapes. Copy the one that matches the client you are wiring up.', cxPill('3 shapes')) +
      '<div class="panel-pad">' +
      '<div class="cx-ep-grid">' +
      epTile(CX_ICON.bolt, 'OpenAI-compatible clients', origin + '/v1', 'Appends /chat/completions or /responses to this.', true) +
      epTile(CX_ICON.terminal, 'Codex CLI', origin + '/v1', 'Uses the Responses API through the same base URL.', false) +
      epTile(CX_ICON.spark, 'Claude Code', origin, 'Adds /v1/messages itself — do not append /v1.', false) +
      '</div>' +
      '<div class="notice info cx-notice">' + ico(ICON_INFO) +
      '<div><strong>The difference is not a typo.</strong> OpenAI clients append <code class="inline">/chat/completions</code> to what you give them, so theirs ends in <code class="inline">/v1</code>. Claude Code appends <code class="inline">/v1/messages</code> itself — give it a URL ending in <code class="inline">/v1</code> and every call goes to <code class="inline">/v1/v1/messages</code> and 404s.</div></div>' +
      '</div></div>';

    /* ---- 2. the key ---- */

    h += '<div class="panel cx-panel">' +
      cxHead(CX_ICON.key, 2, 'Create and manage keys', 'Every key is shown once and stored as a hash. One per client and machine keeps a later revoke small.', cxPill(live.length + ' active', live.length ? 'ok' : 'warn')) +
      '<div class="panel-pad cx-stack">';

    if (state.freshKey) {
      h += '<div class="reveal cx-reveal"><span class="cx-reveal-ico">' + ico(CX_ICON.lock) + '</span>' +
        '<div class="cx-reveal-body"><div class="reveal-title">Copy this now — it is stored as a hash and never shown again.</div>' +
        '<div class="reveal-row"><code>' + esc(state.freshKey) + '</code>' +
        '<button class="primary cx-btn" id="btnCopyKey" type="button">' + ico(CX_ICON.copy, 14) + 'Copy</button></div></div></div>';
    }

    if (!live.length && !state.freshKey) {
      h += '<div class="cx-none"><span class="cx-none-ico">' + ico(CX_ICON.warn) + '</span>' +
        '<div><b>No key yet</b><span>There is no open mode: <code class="inline">/v1/*</code> refuses every request until a key exists. Create one below.</span></div></div>';
    } else if (live.length) {
      h += '<div class="cx-keys">' + live.map(keyRow).join('') + '</div>';
    }

    h += '<div class="cx-form-card">' +
      '<div class="cx-form-head"><span class="cx-form-ico">' + ico(CX_ICON.plus) + '</span><b>Create a key</b>' +
      '<span class="hint">Name it after the client and the machine.</span></div>' +
      '<div class="row-form cx-create">' +
      '<label class="field" style="flex:2 1 240px">Name<input id="newKeyName" placeholder="Kilo Code — laptop"></label>' +
      '<label class="field" style="flex:1 1 150px">Requests per minute<input id="newKeyRpm" type="number" min="0" placeholder="0">' +
      '<span class="hint" style="font-size:11.5px"><strong>0 = no limit.</strong> A burst cap.</span></label>' +
      '<label class="field" style="flex:1 1 150px">Requests per day<input id="newKeyRpd" type="number" min="0" placeholder="0">' +
      '<span class="hint" style="font-size:11.5px"><strong>0 = no limit.</strong> A daily budget.</span></label>' +
      '<button class="primary cx-btn" id="btnCreateKey" type="button" style="margin-top:21px">' + ico(CX_ICON.plus, 14) + 'Create key</button>' +
      '</div></div>';

    // Keys are hashed, so this page cannot show an old one. It can take it back
    // for the length of a visit, so every example below reads with the real
    // value instead of YOUR_KEY.
    h += '<div class="cx-form-card soft">' +
      '<div class="cx-form-head"><span class="cx-form-ico">' + ico(CX_ICON.key) + '</span><b>' +
      (haveKey ? 'Examples are filled with your key' : 'Already have a key?') + '</b>' +
      '<span class="hint">Stays in this page only.</span></div>' +
      '<div class="row-form">' +
      '<label class="field" style="flex:1 1 260px">' +
      (haveKey ? 'Replace the key used in every example' : 'Paste it to fill every example below') +
      '<input id="fillKey" type="password" placeholder="tmx_…" autocomplete="new-password" value="' + esc(state.pastedKey) + '"></label>' +
      '<button class="secondary" id="btnFillKey" type="button">' + (haveKey ? 'Replace' : 'Use it') + '</button>' +
      (haveKey ? '<button class="secondary" id="btnClearFill" type="button">Clear</button>' : '') +
      '</div>' +
      '<p class="hint tight">Not sent to the gateway and not written to disk — gone when you reload. A lost key is revoked and replaced, never recovered.</p>' +
      '</div>';

    h += '</div></div>';

    /* ---- 3. the client ---- */

    h += '<div class="panel cx-panel">' +
      cxHead(CX_ICON.terminal, 3, 'Connect your client', 'Pick a client and the guide below uses its own field names, so the words match the screen in front of you.', cxPill(fmt(modelCount) + ' models')) +
      '<div class="panel-pad">' +
      '<div class="cx-agents">' + AGENTS.map(function (a) {
        return '<button class="cx-agent" type="button" data-agent="' + a[0] + '" aria-pressed="' +
          (state.agent === a[0]) + '"><span class="cx-agent-ico">' + ico(CX_ICON[a[2]]) + '</span>' +
          '<span class="cx-agent-name">' + esc(a[1]) + '</span></button>';
      }).join('') + '</div>' +
      agentGuide(state.agent, origin, K) +
      '<p class="hint tight">Ask for <code class="inline">auto</code> and the gateway picks a model that is up and ' +
      'carries what you need. A model id from the Models tab pins it. An alias routes across a whole set. Clients that ' +
      'read <code class="inline">/v1/models</code> fill their own picker from this gateway.</p>' +
      '</div></div>';

    h += '</div>';
    return h;
  }

  function step(n, html) {
    return '<li><span class="gn">' + n + '</span><span>' + html + '</span></li>';
  }

  // Every row copyable on its own, because these are pasted one field at a
  // time into a form -- and the whole block copyable too, for the clients that
  // take a config rather than a form.
  function fields(rows) {
    return '<span class="fieldmap">' + rows.map(function (r) {
      return '<span class="fieldrow"><span class="fname">' + r[0] + '</span><span class="fval">' + esc(r[1]) + '</span>' +
        (r[2] === false ? '<span></span>' : copyCell(r[1])) + '</span>';
    }).join('') +
    '<span class="fieldmap-foot"><span class="hint">Paste them one at a time, or take the lot.</span>' +
    '<button class="secondary cx-btn" data-copy="' + esc(rows.filter(function (r) { return r[2] !== false; })
      .map(function (r) { return r[0] + ': ' + r[1]; }).join('\n')) + '" type="button">' + ico(ICON_COPY, 13) + 'Copy all</button></span>' +
    '</span>';
  }

  // A screenshot from the client's own docs, loaded from their servers. It is
  // the only third-party request this panel makes, so it says so out loud, and
  // an image that fails to load takes the caption with it rather than leaving
  // a broken frame over the instructions.
  function shot(src, alt, credit) {
    return '<img class="shot" src="' + esc(src) + '" alt="' + esc(alt) + '" loading="lazy" ' +
      'referrerpolicy="no-referrer" onerror="this.remove();var c=document.getElementById(this.dataset.cap);if(c)c.remove();" ' +
      'data-cap="cap-' + esc(credit.id) + '">' +
      '<span class="shot-cap" id="cap-' + esc(credit.id) + '">Screenshot from ' +
      '<a href="' + esc(credit.href) + '" target="_blank" rel="noreferrer">' + esc(credit.name) + '</a>' +
      ' — loaded from their servers, not stored here.</span>';
  }

  function agentGuide(which, origin, K) {
    var base = origin + '/v1';

    if (which === 'claude') {
      return '<ol class="guide">' +
        step(1, 'Claude Code is configured by environment, not by a settings page. Put these in your shell profile ' +
          '(<code class="inline">~/.zshrc</code>) or run them in the terminal you launch <code class="inline">claude</code> from.') +
        step(2, 'Note the base URL has <strong>no</strong> <code class="inline">/v1</code> — Claude Code adds ' +
          '<code class="inline">/v1/messages</code> itself.' +
          snippetInline('export ANTHROPIC_BASE_URL=' + origin + '\n' +
            'export ANTHROPIC_AUTH_TOKEN=' + K + '\n' +
            'export CLAUDE_CODE_ENABLE_GATEWAY_MODEL_DISCOVERY=1\n' +
            'export CLAUDE_CODE_ATTRIBUTION_HEADER=0')) +
        step(3, 'Start it with <code class="inline">claude</code>. Model discovery reads ' +
          '<code class="inline">/v1/models</code> from this gateway, so <code class="inline">/model</code> lists what you actually have.') +
        '</ol>';
    }

    if (which === 'codex') {
      return '<ol class="guide">' +
        step(1, 'Codex is configured by file, not by a settings page. Put this in ' +
          '<code class="inline">~/.codex/config.toml</code> — the top two lines before the table header, ' +
          'or TOML puts them inside it.' +
          snippetInline('model = "auto"\n' +
            'model_provider = "tiermux"\n\n' +
            '[model_providers.tiermux]\n' +
            'name = "TierMux Gateway"\n' +
            'base_url = "' + base + '"\n' +
            'env_key = "TIERMUX_API_KEY"\n' +
            'wire_api = "responses"\n' +
            'requires_openai_auth = false')) +
        step(2, '<code class="inline">env_key</code> names an environment variable, not the key itself. Export it ' +
          'in the shell you start Codex from:' +
          snippetInline('export TIERMUX_API_KEY=' + K)) +
        step(3, '<code class="inline">wire_api = "responses"</code> is not optional. Codex removed its ' +
          'chat-completions wire protocol, so it talks to <code class="inline">/v1/responses</code> and nothing ' +
          'else — this gateway serves that endpoint and translates it to whatever your services actually speak.') +
        step(4, 'Start it with <code class="inline">codex</code>. Codex takes its model from the config rather than ' +
          'from <code class="inline">/v1/models</code>, so <code class="inline">auto</code> above lets the gateway ' +
          'choose; put a model id from the Models tab there instead to pin one.') +
        '</ol>';
    }

    if (which === 'kilo') {
      return '<ol class="guide">' +
        step(1, 'Open the settings <strong>gear icon</strong> and go to the <strong>Providers</strong> tab.') +
        step(2, 'Scroll to the bottom of the provider list and choose <strong>Custom provider</strong>.' +
          shot('https://kilo.ai/docs/img/custom-models/custom-provider-button.png',
            'The Custom provider button at the bottom of Kilo Code\'s Providers tab',
            { id: 'kilo1', name: 'the Kilo Code docs', href: 'https://kilo.ai/docs/ai-providers/openai-compatible' })) +
        step(3, 'Fill the dialog in exactly these fields:' +
          fields([
            ['Provider ID', 'tiermux'],
            ['Display name', 'TierMux Gateway'],
            ['Provider API', 'OpenAI Compatible'],
            ['Base URL', base],
            ['API key', K],
            ['Models', 'fetched automatically from this gateway', false]
          ]) +
          shot('https://kilo.ai/docs/img/custom-models/custom-provider-details.png',
            'Kilo Code\'s custom provider dialog with Provider ID, Display name, Provider API, Base URL and API key',
            { id: 'kilo2', name: 'the Kilo Code docs', href: 'https://kilo.ai/docs/ai-providers/openai-compatible' })) +
        step(4, 'Click <strong>Submit</strong>. The gateway\'s models appear in the model picker — pick one, or type ' +
          '<code class="inline">auto</code> and let the gateway choose.') +
        '</ol>';
    }

    if (which === 'cline' || which === 'roo') {
      var name = which === 'cline' ? 'Cline' : 'Roo Code';
      var docs = which === 'cline'
        ? 'https://docs.cline.bot/provider-config/openai-compatible'
        : 'https://docs.roocode.com/providers/openai-compatible';
      return '<ol class="guide">' +
        step(1, 'Open the <strong>&#9881; settings</strong> icon in the ' + name + ' panel.') +
        step(2, 'Set <strong>API Provider</strong> to <strong>OpenAI Compatible</strong>. This is the field that decides ' +
          'everything else: any other provider ignores the base URL below and calls its own servers.') +
        step(3, 'Fill in the rest:' + fields([
          ['Base URL', base],
          ['API Key', K],
          ['Model', 'prism', true]
        ])) +
        step(4, 'The remaining boxes (Max Output Tokens, Context Window, Image Support, prices) are ' + name + '\'s own ' +
          'bookkeeping — the gateway ignores them. Leave them alone unless ' + name + ' complains. ' +
          '<a href="' + docs + '" target="_blank" rel="noreferrer">' + name + '\'s own docs</a> has no screenshot of this screen.') +
        '</ol>';
    }

    if (which === 'sdk') {
      return '<ol class="guide">' +
        step(1, 'Point the official OpenAI SDK at the gateway. Nothing else changes — same methods, same shapes.' +
          snippetInline('from openai import OpenAI\n\n' +
            'client = OpenAI(\n' +
            '    base_url="' + base + '",\n' +
            '    api_key="' + K + '",\n' +
            ')\n\n' +
            'r = client.chat.completions.create(\n' +
            '    model="auto",\n' +
            '    messages=[{"role": "user", "content": "hi"}],\n' +
            ')\n' +
            'print(r.choices[0].message.content)')) +
        step(2, 'Node is the same shape:' +
          snippetInline('import OpenAI from "openai";\n\n' +
            'const client = new OpenAI({\n' +
            '  baseURL: "' + base + '",\n' +
            '  apiKey: "' + K + '",\n' +
            '});')) +
        step(3, 'Streaming, tool calls and <code class="inline">/v1/models</code> all work as they do against OpenAI.') +
        '</ol>';
    }

    return '<ol class="guide">' +
      step(1, 'The OpenAI shape:' +
        snippetInline('curl -X POST "' + base + '/chat/completions" \\\n' +
          '  -H "Authorization: Bearer ' + K + '" \\\n' +
          '  -H "content-type: application/json" \\\n' +
          '  -d \'{"model":"auto","messages":[{"role":"user","content":"hi"}]}\'')) +
      step(2, 'The Anthropic shape — note the base URL has no <code class="inline">/v1</code> of its own:' +
        snippetInline('curl -X POST "' + origin + '/v1/messages" \\\n' +
          '  -H "Authorization: Bearer ' + K + '" \\\n' +
          '  -H "anthropic-version: 2023-06-01" \\\n' +
          '  -H "content-type: application/json" \\\n' +
          '  -d \'{"model":"auto","max_tokens":16,"messages":[{"role":"user","content":"hi"}]}\'')) +
      step(3, 'The Responses shape, which is what Codex CLI and the OpenAI Agents SDK speak:' +
        snippetInline('curl -X POST "' + base + '/responses" \\\n' +
          '  -H "Authorization: Bearer ' + K + '" \\\n' +
          '  -H "content-type: application/json" \\\n' +
          '  -d \'{"model":"auto","input":"hi"}\'')) +
      step(4, 'What is available right now:' +
        snippetInline('curl -H "Authorization: Bearer ' + K + '" "' + base + '/models"')) +
      '</ol>';
  }

  function snippetInline(body) {
    return '<span class="snip" style="display:block;margin-top:9px">' +
      '<span class="snip-head"><span class="snip-title" style="font-size:12px;color:var(--text-faint)"></span>' +
      '<button class="secondary cx-btn" data-copy="' + esc(body) + '" type="button">' + ico(ICON_COPY, 12) + 'Copy</button></span>' +
      '<pre class="code">' + esc(body) + '</pre></span>';
  }

  /* ================= activity ================= */

  function viewActivity() {
    var h = pageHead('Logs', 'Recent requests, routed model, latency, and failover status.',
      '<button class="secondary" id="btnRefreshLogs">Refresh</button>');
    h += '<div class="body">';

    // The counts come from the rows on screen, so the strip always adds up to
    // the list beneath it rather than to some other query's totals.
    var nOk = 0, nBad = 0, latSum = 0, latN = 0, errors = Object.create(null);
    state.logs.forEach(function (e) {
      if (e.status >= 200 && e.status < 300) nOk++;
      else {
        nBad++;
        if (e.error_code) errors[e.error_code] = (errors[e.error_code] || 0) + 1;
      }
      if (e.latency_ms != null) { latSum += e.latency_ms; latN++; }
    });
    var errorTop = Object.keys(errors).sort(function (a, b) { return errors[b] - errors[a]; }).slice(0, 2)
      .map(function (code) { return code + ' × ' + fmt(errors[code]); }).join(' · ');
    var pct = function (n) {
      return state.logs.length ? Math.round(n * 100 / state.logs.length) + '% of shown' : 'nothing shown';
    };
    var stat = function (label, value, tone, note) {
      return '<div class="act-stat"><span class="eyebrow">' + esc(label) + '</span>' +
        '<b' + (tone ? ' class="' + tone + '"' : '') + '>' + value + '</b>' +
        (note ? '<em title="' + esc(note) + '">' + esc(note) + '</em>' : '') + '</div>';
    };
    h += '<div class="act-stats">' +
      stat('Shown', fmt(state.logs.length), '', logFiltered() ? 'filtered view' : 'newest first') +
      stat('Succeeded', fmt(nOk), 'ok', pct(nOk)) +
      stat('Failed', fmt(nBad), nBad ? 'bad' : '', errorTop || pct(nBad)) +
      stat('Avg latency', latN ? fmt(Math.round(latSum / latN)) + ' ms' : '—', '',
        latN ? 'over ' + fmt(latN) + ' requests' : 'no timings') +
      '</div>';

    // The filters are sent to the server, not applied to the page: filtering
    // the last 100 rows in the browser would answer "the failures among the
    // most recent hundred" while looking like it answered "the failures".
    h += '<div class="toolbar">' +
      '<div class="search">' + svg('search', 14) +
      '<input id="logSearch" placeholder="Search model, service, name, address or agent" value="' + esc(state.logQuery) + '" autocomplete="off"></div>' +
      '<select id="logRequested" class="filter" aria-label="Filter by requested name" title="Show only requests that asked for this name">' +
        '<option value="">Requested name: any</option>' +
        (state.logNames || []).concat(state.logRequested && (state.logNames || []).indexOf(state.logRequested) === -1 ? [state.logRequested] : [])
          .map(function (n) {
            return '<option value="' + esc(n) + '"' + (state.logRequested === n ? ' selected' : '') + '>' + esc(n) + '</option>';
          }).join('') +
      '</select>' +
      '<button class="filter" data-logfilter="ok" aria-pressed="' + (state.logStatus === 'ok') + '">Succeeded</button>' +
      '<button class="filter" data-logfilter="failed" aria-pressed="' + (state.logStatus === 'failed') + '">Failed</button>' +
      '<button class="filter" data-logstream="1" aria-pressed="' + (state.logStream ? 'true' : 'false') + '">Streaming</button>' +
      '<button class="filter" data-logformat="openai" aria-pressed="' + (state.logFormat === 'openai') + '">OpenAI</button>' +
      '<button class="filter" data-logformat="anthropic" aria-pressed="' + (state.logFormat === 'anthropic') + '">Anthropic</button>' +
      '<button class="filter" data-logformat="responses" aria-pressed="' + (state.logFormat === 'responses') + '">Responses</button>' +
      '<button class="filter" data-logformat="gemini" aria-pressed="' + (state.logFormat === 'gemini') + '">Gemini</button>' +
      '<button class="filter" data-logformat="playground" aria-pressed="' + (state.logFormat === 'playground') + '">Playground</button>' +
      (logFiltered() ? '<button class="filter" id="logClear">Clear</button>' : '') +
      '<span class="tally eyebrow">' + (state.logBusy ? 'searching…' : state.logs.length + ' shown') + '</span>' +
      '</div>';

    h += '<div class="panel">';
    if (!state.logs.length) {
      h += logFiltered()
        ? empty('Nothing matches', 'No request matches this search. The log keeps the most recent ' + fmt(5000) + ' requests.')
        : empty('Nothing yet', 'Requests appear here as clients start using the gateway.');
    } else {
      // The key list is looked up once per render, not per row: a row names the
      // credential that made the call, and a revoked one says so.
      var keyById = Object.create(null);
      (state.data.api_keys || []).forEach(function (k) { keyById[k.id] = k; });
      var routes = state.data.routes || [];
      // Which of your own names point at the pair that served a request. Exact
      // pairs and a trailing /* wildcard are the two forms a route match takes;
      // the reverse lookup is what makes one row answer both "which model ran"
      // and "which of my models was that".
      var aliasesFor = function (providerId, modelId) {
        if (!providerId || !modelId) return [];
        var pair = providerId + '/' + modelId;
        var out = [];
        routes.forEach(function (r) {
          String(r.match || '').split(',').forEach(function (raw) {
            var m = raw.trim();
            if (!m) return;
            if ((m === pair || (m.slice(-2) === '/*' && pair.indexOf(m.slice(0, -1)) === 0)) &&
              out.indexOf(r.alias) === -1) out.push(r.alias);
          });
        });
        return out;
      };
      var openRows = state.logOpen || {};
      h += '<div class="act-list">';
      state.logs.forEach(function (e) {
        var good = e.status >= 200 && e.status < 300;
        var tok = e.prompt_tokens != null || e.completion_tokens != null;
        var key = e.api_key_id ? keyById[e.api_key_id] : null;
        var keyText = e.api_key_id ? (key ? key.name : 'deleted key')
          : (e.format === 'playground' ? 'panel session' : 'no key');
        var keyTitle = key
          ? (key.revoked ? 'revoked' : 'active') + (key.key_hint ? ' · ends ' + key.key_hint : '')
          : (e.api_key_id ? 'not in the key list any more' : 'the request carried no valid key');
        var requested = e.requested_model || '';
        var served = e.provider_id ? e.provider_id + ' / ' + (e.model_id || '') : '';
        // A name that is both what was asked for and what served it is not
        // news: only the OTHER names pointing at the same pair are worth a chip.
        var via = aliasesFor(e.provider_id, e.model_id).filter(function (a) { return a !== requested; });
        var open = !!openRows[e.id];

        var meta = [];
        meta.push('<span title="' + esc(new Date(e.ts).toLocaleString()) + '">' + esc(relTime(e.ts)) + '</span>');
        meta.push('<span>' + esc(e.format || '—') + (e.stream ? ' · stream' : '') + '</span>');
        meta.push('<span title="' + esc(keyTitle) + '">' + (e.api_key_id ? 'key ' : '') + esc(keyText) +
          (key && key.revoked ? ' · revoked' : '') + '</span>');
        if (e.latency_ms != null) meta.push('<span><b>' + fmt(e.latency_ms) + ' ms</b></span>');
        if (tok) meta.push('<span><b>' + fmtTokens((e.prompt_tokens || 0) + (e.completion_tokens || 0)) + '</b> tok</span>');
        if (e.cost_usd != null) meta.push('<span>' + fmtUsd(e.cost_usd) + '</span>');
        if ((e.attempt || 1) > 1) meta.push('<span>try ' + (e.attempt || 1) + '</span>');

        // The expanded record: every column the log carries, in words rather
        // than in a tooltip, so a failure can be read and copied out.
        var det = function (label, value, bad) {
          var v = value == null || value === '' ? '—' : String(value);
          return '<div><span class="eyebrow">' + esc(label) + '</span>' +
            '<span class="v' + (bad ? ' bad' : '') + '">' + esc(v) + '</span></div>';
        };
        var detail = '';
        if (open) {
          detail = '<div class="act-detail">' +
            det('Requested', requested) +
            det('Profile', e.profile) +
            det('Served', served) +
            det('Your names', via.join(', ')) +
            det('Key', keyText + (key && key.revoked ? ' (revoked)' : '')) +
            det('Format', e.format + (e.stream ? ' · stream' : '')) +
            det('Status', e.status) +
            det('Error', e.error_code, !!e.error_code) +
            det('Attempt', e.attempt || 1) +
            det('Latency', e.latency_ms == null ? '' : e.latency_ms + ' ms') +
            det('Prompt tokens', tok ? e.prompt_tokens || 0 : '') +
            det('Completion tokens', tok ? e.completion_tokens || 0 : '') +
            det('Cost', e.cost_usd == null ? '' : fmtUsd(e.cost_usd)) +
            det('List cost', e.list_usd == null ? '' : fmtUsd(e.list_usd)) +
            det('When', new Date(e.ts).toLocaleString()) +
            det('Log row', e.id) +
            det('Reason', e.fallback_reason, !!e.fallback_reason) +
            det('Client', e.client) +
            '</div>';
        }

        h += '<div class="act' + (open ? ' open' : '') + '" data-logrow="' + esc(String(e.id)) + '"' +
          ' role="button" tabindex="0" aria-expanded="' + (open ? 'true' : 'false') + '">' +
          '<span class="act-mark ' + (good ? 'ok' : 'bad') + '"></span>' +
          '<span class="act-main">' +
            '<span class="act-flow">' +
              (requested || served
                ? '<span class="act-req' + (requested ? '' : ' dim') + '">' + esc(requested || 'no model requested') + '</span>' +
                  (e.profile ? '<span class="act-chip">' + esc(e.profile) + '</span>' : '') +
                  '<span class="act-arrow">→</span>' +
                  '<span class="act-served">' + esc(served || 'nothing served it') + '</span>'
                : '<span class="act-req dim">no model reached the router</span>') +
              via.map(function (a) { return '<span class="act-chip via" title="one of your own model names">via ' + esc(a) + '</span>'; }).join('') +
            '</span>' +
            '<span class="act-meta">' + meta.join('') + '</span>' +
            (e.fallback_reason ? '<span class="act-reason">' + esc(e.fallback_reason) + '</span>' : '') +
            (!good && e.client ? '<span class="act-client">' + esc(e.client) + '</span>' : '') +
          '</span>' +
          '<span class="act-side">' +
            '<span class="act-status ' + (good ? 'ok' : 'bad') + '">' + esc(e.status == null ? '—' : e.status) + '</span>' +
            '<span class="eyebrow">' + esc(e.error_code || (good ? 'ok' : 'failed')) + '</span>' +
          '</span>' +
          detail +
          '</div>';
      });
      h += '</div>';
      if (state.logs.length >= 100) {
        h += '<div class="panel-pad" style="border-top:1px solid var(--hairline)">' +
          '<p class="hint">Showing the most recent 100 matches. Narrow the search to see further back — ' +
          'the log itself keeps the last ' + fmt(5000) + ' requests and trims itself as it goes.</p></div>';
      }
    }
    h += '</div></div>';
    return h;
  }

  function openReportAliasPop(alias) {
    var reportAlias = ((state.reports && state.reports.aliases) || []).filter(function (row) {
      return row.alias === alias;
    })[0];
    if (!reportAlias) return;

    var data = state.data || {};
    var providers = Object.create(null);
    var usableKeys = Object.create(null);
    (data.providers || []).forEach(function (provider) { providers[provider.provider_id] = provider; });
    (data.health || []).forEach(function (health) {
      usableKeys[health.provider_id] = (health.keys || []).filter(function (key) {
        return !key.dead && !key.disabled;
      }).length;
    });

    var activePairs = String(reportAlias.match || '').split(',').map(function (pair) { return pair.trim(); }).filter(Boolean);
    var offPairs = ((data.mapping_off || {})[alias] || []).filter(function (pair) {
      return activePairs.indexOf(pair) === -1;
    });
    var pairs = activePairs.concat(offPairs);
    var pairStats = Object.create(null);
    (reportAlias.pairs || []).forEach(function (ps) {
      pairStats[ps.provider_id + '/' + ps.model_id] = ps;
    });
    var hasOwn = Object.prototype.hasOwnProperty;
    function badge(text, tone, title) {
      return '<span class="report-config-badge ' + tone + '"' +
        (title ? ' title="' + esc(title) + '"' : '') + '>' + esc(text) + '</span>';
    }

    var rows = pairs.map(function (pair, index) {
      var cut = pair.indexOf('/');
      var providerId = cut < 0 ? '' : pair.slice(0, cut);
      var modelId = cut < 0 ? '' : pair.slice(cut + 1);
      var provider = providers[providerId];
      var model = provider && (provider.models || []).filter(function (item) {
        return item.model_id === modelId;
      })[0];
      var enabled = !offPairs.includes(pair);
      var keyCount = Number(provider && provider.key_count) || 0;
      var keyless = !!(provider && provider.keyless);
      var hasHealth = !!(provider && hasOwn.call(usableKeys, providerId));
      var usableCount = hasHealth ? usableKeys[providerId] : 0;
      var keyText = !provider ? 'Provider missing'
        : keyless ? 'Keyless'
        : !keyCount ? 'No key'
        : hasHealth ? usableCount + '/' + keyCount + ' usable'
        : keyCount + ' configured · unchecked';
      var keyTone = !provider || (!keyless && !keyCount) || (hasHealth && !usableCount) ? 'off'
        : !hasHealth && !keyless ? 'unknown' : 'ready';
      var serviceText = !provider ? 'Service missing' : provider.enabled === false ? 'Service off' : 'Service on';
      var serviceTone = !provider || provider.enabled === false ? 'off' : 'ready';
      var modelText = !model ? 'Model missing' : model.enabled === false ? 'Model off' : 'Model on';
      var modelTone = !model || model.enabled === false ? 'off' : 'ready';
      var modelName = model && model.display_name || modelId || pair;
      var observed = model && model.observed;
      var observedSamples = Number(observed && observed.samples) || 0;
      var observedRate = observed && observed.success_rate;
      var runtimeText = 'Unknown';
      var runtimeTone = 'unknown';
      var runtimeNote = 'Fewer than 3 recent model observations';
      if (!provider || !model) {
        runtimeNote = 'Provider or model is missing from the current configuration';
      } else if (!enabled || provider.enabled === false || model.enabled === false) {
        runtimeText = 'Paused';
        runtimeTone = 'unknown';
        runtimeNote = 'Not currently serving because it is excluded or switched off';
      } else if (provider.circuit === 'OPEN') {
        runtimeText = 'Down';
        runtimeTone = 'off';
        runtimeNote = 'Provider circuit is open' + (provider.last_error ? ': ' + provider.last_error : '');
      } else if (provider.circuit === 'HALF-OPEN') {
        runtimeText = 'Recovering';
        runtimeTone = 'unknown';
        runtimeNote = 'Provider circuit is testing recovery';
      } else if (observed && observed.cooldown_until && Date.parse(observed.cooldown_until) > Date.now()) {
        runtimeText = 'Down';
        runtimeTone = 'off';
        runtimeNote = 'Model is temporarily sidelined until ' + new Date(observed.cooldown_until).toLocaleString();
      } else if (observedSamples >= 3 && observedRate != null) {
        runtimeText = observedRate >= 99 ? 'Operational' : observedRate >= 90 ? 'Degraded' : 'Down';
        runtimeTone = observedRate >= 99 ? 'ready' : observedRate >= 90 ? 'unknown' : 'off';
        runtimeNote = observedSamples + ' observed requests · ' + Number(observedRate).toFixed(1) + '% success';
      }
      var ps = pairStats[pair];
      var statLine = ps && ps.requests ? '<div class="report-config-stats">' + fmt(ps.requests) + ' requests · ' +
        (ps.success_rate == null ? '—' : ps.success_rate.toFixed(1) + '% ok') + ' · ' +
        fmtTokens(ps.tokens || 0) + ' tokens · ' + fmtUsd(ps.cost_usd) + '</div>' : '';
      return '<li class="report-config-item"><div class="report-config-model"><span class="report-config-order">' + (index + 1) +
        '</span><div><strong>' + esc(modelName) + '</strong><code>' + esc(pair) + '</code>' + statLine + '</div></div>' +
        '<div class="report-config-states">' + badge(enabled ? 'In chain' : 'Excluded', enabled ? 'ready' : 'off') +
        badge(serviceText, serviceTone) + badge(modelText, modelTone) + badge(keyText, keyTone) +
        badge(runtimeText, runtimeTone, runtimeNote) + '</div></li>';
    });

    var old = document.querySelector('.pop-veil');
    if (old) old.remove();
    var veil = document.createElement('div');
    veil.className = 'pop-veil';
    veil.innerHTML = '<div class="pop-card report-config-dialog" role="dialog" aria-modal="true" aria-label="Configuration status for ' +
      esc(alias) + '"><div class="pop-head"><span class="prov">' + esc(alias) + '</span><button type="button" class="pop-x" aria-label="Close">✕</button></div>' +
      '<p class="hint report-config-note">Configuration and latest gateway-observed health; health is not a live provider probe. Hover a status for details.</p>' +
      (rows.length ? '<ul class="report-config-list">' + rows.join('') + '</ul>' :
        '<p class="hint">No provider models are configured for this alias.</p>') + '</div>';
    document.body.appendChild(veil);
    function close() { veil.remove(); document.removeEventListener('keydown', onKey); }
    function onKey(event) { if (event.key === 'Escape') close(); }
    veil.addEventListener('click', function (event) { if (event.target === veil) close(); });
    var closeButton = veil.querySelector('.pop-x');
    if (closeButton) closeButton.addEventListener('click', close);
    document.addEventListener('keydown', onKey);
  }

  function viewReports() {
    var report = state.reports;
    var h = pageHead('Reports', 'Usage, reliability, and estimated cost over time.',
      '<button class="secondary" id="btnRefreshReports"' + (state.reportBusy ? ' disabled' : '') + '>' +
      (state.reportBusy ? 'Refreshing…' : 'Refresh reports') + '</button>');
    h += '<div class="body">';
    if (!report) {
      h += '<div class="panel"><div class="panel-pad"><p class="hint">' +
        esc(state.reportError || (state.reportBusy ? 'Loading the last 24 hours of reports…' : 'Reports have not loaded yet.')) +
        '</p></div></div></div>';
      return h;
    }

    var overall = report.overall || {};
    var usage = report.usage_24h || {};
    var saved = Math.max(0, (usage.list_usd || 0) - (usage.cost_usd || 0));
    var successTone = overall.success_rate == null ? '' : overall.success_rate >= 99 ? 'ok' : overall.success_rate < 90 ? 'bad' : 'warn';
    h += '<div class="notice info reports-source"><div><strong>Trailing 24 hours</strong> · measured from requests handled by this gateway. ' +
      'TTFT uses streaming requests only; a successful failover counts as a successful request, not separate provider attempts.</div></div>';
    if (report.truncated) {
      h += '<div class="notice reports-warning"><div><strong>History limit reached.</strong> Results cover the most recent ' +
        fmt(report.retained_request_limit || 5000) + ' retained requests, so older requests in this window may be missing.</div></div>';
    }
    h += '<div class="kpi-grid report-kpis">' +
      kpiCard(ICO_REQ, '', fmt(overall.requests || 0), '', 'Requests · 24h',
        (overall.successes || 0) + ' successful · ' + Math.max(0, (overall.requests || 0) - (overall.successes || 0)) + ' failed') +
      kpiCard(ICO_CHECK, successTone, overall.success_rate == null ? '—' : overall.success_rate.toFixed(1), overall.success_rate == null ? '' : '%',
        'Success rate', overall.requests ? 'Final response seen by clients' : 'Waiting for first request') +
      kpiCard(ICO_CLOCK, '', overall.ttft_median_ms == null ? '—' : fmt(overall.ttft_median_ms), overall.ttft_median_ms == null ? '' : 'ms',
        'Median TTFT', overall.ttft_samples ? 'Across ' + fmt(overall.ttft_samples) + ' streaming responses' : 'No streaming TTFT recorded') +
      kpiCard(ICO_COIN, saved ? 'ok' : '', usage.requests ? fmtUsd(usage.cost_usd) : '—', '',
        'Estimated cost · 24h', saved ? fmtUsd(saved) + ' saved on free tiers' : (usage.requests ? 'From reported token usage' : 'No usage recorded')) +
      '</div>';

    if (state.reportError) {
      h += '<div class="notice bad reports-warning"><div><strong>Refresh failed.</strong> Showing the last loaded report. ' +
        esc(state.reportError) + '</div></div>';
    }
    var query = String(state.reportQuery || '').trim().toLowerCase();
    var models = (report.models || []).filter(function (row) { return !query || row.model.toLowerCase().indexOf(query) !== -1; });
    var aliases = (report.aliases || []).filter(function (row) {
      return !query || row.alias.toLowerCase().indexOf(query) !== -1 || String(row.match || '').toLowerCase().indexOf(query) !== -1;
    });
    var costs = (report.usage_pairs_24h || []).filter(function (row) {
      return !query || String(row.provider_id + ' ' + row.model_id).toLowerCase().indexOf(query) !== -1;
    });
    var sections = [
      { id: 'models', label: 'Models', count: (report.models || []).length },
      { id: 'aliases', label: 'My model aliases', count: (report.aliases || []).length },
      { id: 'costs', label: 'Costs', count: (report.usage_pairs_24h || []).length }
    ];
    h += '<div class="report-tabs" role="group" aria-label="Report sections">' +
      sections.map(function (section) {
        var active = state.reportSection === section.id;
        return '<button type="button" class="report-tab' + (active ? ' active' : '') +
          '" aria-pressed="' + active + '" data-report-section="' + section.id + '">' +
          section.label + '<span>' + fmt(section.count) + '</span></button>';
      }).join('') + '</div>';
    var visibleCount = state.reportSection === 'aliases' ? aliases.length
      : state.reportSection === 'costs' ? costs.length : models.length;
    h += '<div class="report-tools"><label class="field">Search reports<input type="search" id="reportSearch" value="' +
      esc(state.reportQuery) + '" placeholder="Model, alias, or provider" autocomplete="off"></label>' +
      '<span class="eyebrow">' + fmt(visibleCount) + ' matching rows</span></div>';

    function statusFor(row) {
      if (!row.requests || row.requests < 5 || row.success_rate == null) return { text: 'Not enough data', tone: 'unknown' };
      if (row.success_rate >= 99) return { text: 'Operational', tone: 'operational' };
      if (row.success_rate >= 90) return { text: 'Degraded', tone: 'degraded' };
      return { text: 'Down', tone: 'down' };
    }
    function reliabilityCells(row, name, target) {
      var status = statusFor(row);
      var modelCell = name === 'Alias'
        ? '<button type="button" class="report-alias-trigger" data-report-alias="' + esc(row.alias) +
          '" aria-label="Show configuration status for ' + esc(row.alias) + '" title="Show provider configuration">' +
          '<code>' + esc(row.alias) + '</code>' + ico(ICON_CHEVR, 12) + '</button>'
        : '<code>' + esc(row.model) + '</code>';
      return '<span class="cell-name" data-label="' + name + '">' + modelCell + '</span>' +
        (target ? '<span class="report-targets mono muted" data-label="Mapped to" title="' + esc(row.match || '') + '">' + esc(row.match || 'No provider chain') + '</span>' : '') +
        '<span class="mono muted" data-label="Requests">' + fmt(row.requests || 0) + '</span>' +
        '<span class="mono muted" data-label="Success · 24h">' + (row.success_rate == null ? '—' : row.success_rate.toFixed(1) + '%') + '</span>' +
        '<span class="mono muted" data-label="Median TTFT">' + (row.ttft_median_ms == null ? '—' : fmt(row.ttft_median_ms) + ' ms') + '</span>' +
        '<span class="mono muted" data-label="Tokens">' + (row.requests ? fmtTokens(row.tokens || ((row.prompt_tokens || 0) + (row.completion_tokens || 0))) : '—') + '</span>' +
        '<span class="mono muted" data-label="Est. cost">' + (row.requests ? fmtUsd(row.cost_usd) : '—') + '</span>' +
        '<span data-label="Status"><span class="report-status ' + status.tone +
        '" title="Needs at least 5 requests; operational at 99%+, degraded at 90%+, otherwise down.">' + status.text + '</span></span>';
    }
    function reliabilityPanel(title, note, rows, target, emptyText) {
      var columns = target ? 'minmax(120px,1.1fr) minmax(160px,1.4fr) 78px 100px 100px 92px 90px 120px'
        : 'minmax(160px,1.6fr) 78px 100px 100px 92px 90px 120px';
      var headers = '<span class="eyebrow">' + (target ? 'Alias' : 'Model') + '</span>' +
        (target ? '<span class="eyebrow">Mapped to</span>' : '') +
        '<span class="eyebrow">Requests</span><span class="eyebrow">Success · 24h</span>' +
        '<span class="eyebrow">Median TTFT</span><span class="eyebrow">Tokens</span><span class="eyebrow">Est. cost</span><span class="eyebrow">Status</span>';
      return '<div class="panel report-panel"><div class="panel-head"><div><h3>' + title + '</h3><p class="hint">' + note + '</p></div>' +
        '<span class="eyebrow">' + rows.length + ' shown</span></div>' +
        (rows.length ? '<div class="report-table-scroll"><div class="rows"><div class="row-head report-table-head" style="grid-template-columns:' + columns + '">' + headers + '</div>' +
          rows.map(function (row) {
            return '<div class="row report-row" style="grid-template-columns:' + columns + '">' +
              reliabilityCells(row, target ? 'Alias' : 'Model', target) + '</div>';
          }).join('') + '</div></div>'
          : '<div class="panel-pad"><p class="hint">' + emptyText + '</p></div>') +
        '</div>';
    }

    models.sort(function (a, b) { return b.requests - a.requests || a.model.localeCompare(b.model); });
    aliases.sort(function (a, b) { return b.requests - a.requests || a.alias.localeCompare(b.alias); });
    if (state.reportSection === 'aliases') {
      h += reliabilityPanel('My model aliases', 'Your mapped names, measured across the provider chain clients received.', aliases, true,
        query ? 'No aliases match this search.' : 'Add a mapping under My models to track its reliability here.');
    } else if (state.reportSection === 'costs') {
      h += '<div class="panel report-panel"><div class="panel-head"><div><h3>Cost by provider model</h3>' +
        '<p class="hint">Estimated from reported token usage · top 50 by tokens</p></div><span class="eyebrow">' + fmt(costs.length) + ' shown</span></div>';
      if (costs.length) {
        var costColumns = 'minmax(120px,1fr) minmax(160px,1.4fr) 78px 100px 110px 110px';
        h += '<div class="report-table-scroll"><div class="rows"><div class="row-head report-table-head" style="grid-template-columns:' + costColumns + '">' +
          '<span class="eyebrow">Service</span><span class="eyebrow">Model</span><span class="eyebrow">Calls</span>' +
          '<span class="eyebrow">Tokens</span><span class="eyebrow">Gateway cost</span><span class="eyebrow">List value</span></div>' +
          costs.map(function (row) {
            return '<div class="row report-row" style="grid-template-columns:' + costColumns + '">' +
              '<span class="cell-name" data-label="Service">' + esc(row.provider_id) + '</span>' +
              '<span class="mono muted" data-label="Model">' + esc(row.model_id) + '</span>' +
              '<span class="mono muted" data-label="Calls">' + fmt(row.requests || 0) + '</span>' +
              '<span class="mono muted" data-label="Tokens">' + fmtTokens(row.tokens || 0) + '</span>' +
              '<span class="mono muted" data-label="Gateway cost">' + fmtUsd(row.cost_usd) + '</span>' +
              '<span class="mono muted" data-label="List value">' + fmtUsd(row.list_usd) + '</span></div>';
          }).join('') + '</div></div>';
      } else {
        h += '<div class="panel-pad"><p class="hint">' + (query ? 'No cost rows match this search.' : 'No token usage to report in this 24-hour window.') + '</p></div>';
      }
      h += '</div>';
    } else {
      h += reliabilityPanel('Models', 'Direct requests to model names, grouped by the name clients requested.', models, false,
        query ? 'No models match this search.' : 'No direct model requests in this 24-hour window.');
    }
    h += '</div>';
    return h;
  }

  function logFiltered() {
    return !!(state.logQuery || state.logStatus || state.logFormat || state.logStream || state.logRequested);
  }

  function refreshLogs() {
    var qs = ['limit=100'];
    if (state.logQuery) qs.push('q=' + encodeURIComponent(state.logQuery));
    if (state.logStatus) qs.push('status=' + state.logStatus);
    if (state.logFormat) qs.push('format=' + state.logFormat);
    if (state.logStream) qs.push('stream=1');
    if (state.logRequested) qs.push('requested=' + encodeURIComponent(state.logRequested));
    state.logBusy = true;
    return api('/panel/api/logs?' + qs.join('&')).then(function (r) {
      state.logs = r.entries || [];
      state.logNames = r.requested_names || [];
      state.logBusy = false;
      render();
    }).catch(function (e) { state.logBusy = false; toast(e.message, true); });
  }

  function refreshReports() {
    if (state.reportBusy) return Promise.resolve();
    state.reportBusy = true;
    state.reportError = '';
    render();
    return api('/panel/api/reports').then(function (report) {
      state.reports = report;
      state.reportBusy = false;
      render();
    }).catch(function (e) {
      state.reportBusy = false;
      state.reportError = e.message;
      render();
      toast(e.message, true);
    });
  }

  // Typing is a network round trip here, so it waits for a pause rather than
  // firing per keystroke.
  var logTimer = null;
  function refreshLogsSoon() {
    clearTimeout(logTimer);
    logTimer = setTimeout(function () {
      refreshLogs().then(function () {
        var again = document.getElementById('logSearch');
        if (again && document.activeElement !== again) {
          again.focus();
          again.setSelectionRange(again.value.length, again.value.length);
        }
      });
    }, 300);
  }

  /* ================= my models (mappings) ================= */

  // "provider/model-id" to "model-id", split at the FIRST slash because model
  // ids carry their own ("deepseek-ai/DeepSeek-V4.1-Flash-1017"). These are the
  // names a client that never heard of "deepseek" will ask for.
  function idsOf(match) {
    var out = [];
    String(match || '').split(',').forEach(function (part) {
      var p = part.trim();
      var at = p.indexOf('/');
      if (at === -1) return;
      var id = p.slice(at + 1).trim();
      if (id && out.indexOf(id) === -1) out.push(id);
    });
    return out;
  }

  // Where an operator turns "deepseek" into a name this gateway serves from
  // several providers at once.
  //
  // A mapping IS an alias: one name, resolved to a comma-separated chain of
  // provider/model pairs. With "ordered" that chain is a fallback list -- the
  // first provider answers, and a rate limit, a dead key or a 5xx on it moves
  // the same request to the next one -- and NOTHING ELSE ever answers that
  // name: no catalog model, no other service. That is the contract the rest of
  // the panel (and the router) is written around.
  //
  // The picker exists because writing that list by hand means remembering how
  // each service spells each model; here the services you added are searched
  // instead.
  function viewMyModels(d) {
    var routes = d.routes || [];
    var map = state.map;
    map.caps = map.caps || {};
    // key_count counts the pool, dead keys included, so it says nothing about
    // whether a pair can answer. Health does: a key is usable unless it is
    // dead (the service rejected it) or switched off by the operator. Declared
    // before the rows below, which read it while building them.
    var usableKeys = Object.create(null);
    (d.health || []).forEach(function (h) {
      usableKeys[h.provider_id] = (h.keys || []).filter(function (k) { return !k.dead && !k.disabled; }).length;
    });
    var flat = [];
    (d.providers || []).forEach(function (p) {
      (p.models || []).forEach(function (m) {
        var keyCount = p.key_count || 0;
        var hasKeyHealth = Object.prototype.hasOwnProperty.call(usableKeys, p.provider_id);
        var keysUsable = hasKeyHealth ? usableKeys[p.provider_id] : null;
        var keyless = !!p.keyless;
        var serviceOn = p.enabled !== false;
        var modelOn = m.enabled !== false;
        var keyReady = keyless || (keysUsable == null ? keyCount > 0 : keysUsable > 0);
        flat.push({
          pair: p.provider_id + '/' + m.model_id,
          provider: p.provider_id,
          pname: p.display_name || p.provider_id,
          model: m.model_id,
          // Can this service actually answer right now? A mapping onto a
          // provider with no credential resolves to nothing: the router drops
          // an unreachable candidate, so the name would silently fall through
          // to the fallback. That has to be visible HERE, not discovered later.
          ready: keyReady,
          canAnswer: serviceOn && modelOn && keyReady,
          keyless: keyless,
          keys: keyCount,
          keysUsable: keysUsable,
          modelOn: modelOn,
          switchedOn: serviceOn,
          free: !!m.free, tools: !!m.tools, vision: !!m.vision, reasoning: !!m.reasoning, ctx: m.context_window || 0, key: m.key || '',
          // What a search for this model should look like: an id a provider
          // prefaces with its own namespace ("@cf/meta/llama-3.1-8b") is
          // otherwise findable only by that namespace.
          keyword: String(m.model_id || '').split('/').pop() || m.model_id,
          priceIn: m.input_price || 0, priceOut: m.output_price || 0, disp: m.display_name || m.model_id,
          baseUrl: p.base_url || '', api: p.api || ''
        });
      });
    });
    var byPair = {};
    flat.forEach(function (x) { byPair[x.pair] = x; });
    function canServe(pair) {
      var hit = byPair[pair];
      if (!hit) return false;
      if (hit.switchedOn === false) return false;
      if (hit.modelOn === false) return false;
      if (hit.keyless) return true;
      var n = usableKeys[hit.provider];
      return n == null ? hit.ready : n > 0;
    }

    // Every row the picker filters over, each fact tested the same way as on
    // the Models tab so a chip there and a row here mean the same thing.
    var pick = {
      q: String(map.q || '').toLowerCase(),
      only: false,
      caps: map.caps || {},
      serve: map.serve || 'any',
      cost: map.cost || 'all',
      minCtx: Number(map.minCtx) || 0,
      sort: map.sort || 'name'
    };
    var PICK_ORDER = { free: 0, lt05: 1, lt2: 2, gte2: 3, unset: 9 };
    var pickPrice = function (x) {
      if (!x.free && !x.priceIn && !x.priceOut) return 'unset';
      var hi = Math.max(x.priceOut || 0, (x.priceIn || 0) * 3);
      return x.free || !hi ? 'free' : hi < 0.5 ? 'lt05' : hi < 2 ? 'lt2' : 'gte2';
    };
    var pickHas = function (x, k) {
      if (k === 'off') return !x.canAnswer;
      return !!x[k];
    };
    // "provider|model": the service list plus, optionally, the one model under
    // the name being edited. pick.only is that second form.
    var park = String(map.pair || '');
    var cut = park.indexOf('|');
    pick.provider = cut === -1 ? park : park.slice(0, cut);
    pick.model = cut === -1 ? '' : park.slice(cut + 1);
    pick.only = !!(pick.provider && pick.model);
    // "This one" mode is this pair, full stop: the search is only there so
    // switching back to every service starts from what was typed.
    var anchor = pick.only ? park : '';
    // A model carried by several services: "4 places carry it" is a question
    // the picker answers with one search.
    var alt = {};
    flat.forEach(function (x) { alt[x.key || x.model] = (alt[x.key || x.model] || 0) + 1; });
    var rows = flat.filter(function (x) {
      if (pick.provider && x.provider !== pick.provider) return false;
      if (pick.only && x.pair !== anchor) return false;
      if (pick.q && x.pair.toLowerCase().indexOf(pick.q) === -1 &&
        x.keyword.toLowerCase().indexOf(pick.q) === -1 &&
        String(x.model || '').toLowerCase().indexOf(pick.q) === -1 &&
        String(x.disp || '').toLowerCase().indexOf(pick.q) === -1 &&
        x.pname.toLowerCase().indexOf(pick.q) === -1) return false;
      for (var k in pick.caps) {
        if (!pick.caps[k]) continue;
        // "off" is a fact about right now; the rest are what the model is.
        if (k !== 'off' && map.selected.indexOf(x.pair) === -1) continue;
        if (!pickHas(x, k)) return false;
      }
      if (pick.serve === 'ready' && !x.canAnswer) return false;
      if (pick.serve === 'nokey' && x.ready) return false;
      if (pick.serve === 'on' && x.switchedOn === false) return false;
      if (pick.cost !== 'all' && pickPrice(x) !== pick.cost) return false;
      if (pick.minCtx && (x.ctx || 0) < pick.minCtx) return false;
      return true;
    });
    rows.forEach(function (x) { x.alt = alt[x.key || x.model] || 1; });
    // Keep the large catalog predictable by default; price and context remain
    // available when those facts matter more than finding a model by name.
    if (pick.sort) {
      rows = rows.slice().sort(function (a, b) {
        var r;
        if (pick.sort === 'price') r = PICK_ORDER[pickPrice(a)] - PICK_ORDER[pickPrice(b)];
        else if (pick.sort === 'ctx') r = (b.ctx || 0) - (a.ctx || 0);
        else if (pick.sort === 'provider') {
          r = String(a.pname || a.provider).localeCompare(String(b.pname || b.provider), undefined, { numeric: true, sensitivity: 'base' });
        } else {
          r = String(a.disp || a.model).localeCompare(String(b.disp || b.model), undefined, { numeric: true, sensitivity: 'base' });
        }
        return r || a.pair.localeCompare(b.pair);
      });
    }
    var CAP = 120;
    var shown = rows.slice(0, CAP);
    var modelGroups = [];
    var groupByKey = Object.create(null);
    shown.forEach(function (x) {
      var key = String(x.key || x.model || x.pair);
      var group = groupByKey[key];
      if (!group) {
        group = groupByKey[key] = { key: key, name: x.disp || x.model, rows: [] };
        modelGroups.push(group);
      }
      group.rows.push(x);
    });
    map.groupOpen = map.groupOpen || Object.create(null);

    var h = pageHead('Model Groups',
      'Map one custom name to a failover list of providers.',
      '<span class="eyebrow">' + routes.length + ' group' + (routes.length === 1 ? '' : 's') + '</span>');

    h += '<div class="body">';
    // Aliases first, because an alias resolves before any model name: a caller
    // who asks for one never reaches the model it happens to share a name
    // with. The list answers per hop -- which service, which model, whether it
    // can answer right now -- since "deepseek-v4.1" is only meaningful as the
    // chain behind it.
    var aliases = (d.routes && d.routes.length ? d.routes : (d.config && d.config.aliases) || []);
    var byProvider = {};
    d.providers.forEach(function (p) { byProvider[p.provider_id] = p; });
    var hopOf = function (pair) {
      var cut = pair.indexOf('/');
      if (cut < 0) return null;
      var pid = pair.slice(0, cut), mid = pair.slice(cut + 1);
      var p = byProvider[pid];
      var m = p && (p.models || []).filter(function (x) { return x.model_id === mid; })[0];
      return { provider_id: pid, model_id: mid, display_name: p && p.display_name || pid, provider: p, model: m || null };
    };
    var chainQuery = String(state.aliasChainQuery || '').trim().toLowerCase();
    var chainSort = state.aliasChainSort || 'order';
    var totalChainRows = 0;
    var visibleChainRows = 0;
    var aliasEntries = aliases.map(function (a) {
      var hops = String(a.match || '').split(/[\s,]+/).filter(Boolean).map(function (pair, i) {
        var hop = hopOf(pair);
        var provider = hop && hop.provider;
        var serviceOn = !!(provider && provider.enabled);
        var modelOn = !!(hop && hop.model && hop.model.enabled);
        var keyless = !!(provider && provider.keyless);
        var keyCount = Number(provider && provider.key_count) || 0;
        var hasKeyHealth = !!(provider && Object.prototype.hasOwnProperty.call(usableKeys, hop.provider_id));
        var usableCount = hasKeyHealth ? usableKeys[hop.provider_id] : 0;
        var keyState = !provider ? 'unknown' : keyless ? 'keyless' : !keyCount ? 'missing'
          : hasKeyHealth ? (usableCount ? 'ready' : 'inactive') : 'unchecked';
        var keyLabel = keyState === 'keyless' ? 'Keyless'
          : keyState === 'missing' ? 'No key'
          : keyState === 'ready' ? usableCount + '/' + keyCount + ' keys usable'
          : keyState === 'inactive' ? '0/' + keyCount + ' keys usable'
          : keyState === 'unchecked' ? keyCount + ' configured · unchecked' : 'Unknown';
        var providerName = hop ? hop.display_name : 'unknown service';
        var modelName = hop && hop.model && hop.model.display_name || hop && hop.model_id || pair;
        return {
          pair: pair, index: i, hop: hop, serviceOn: serviceOn, modelOn: modelOn,
          keyless: keyless, keyCount: keyCount, usableCount: usableCount, keyState: keyState, keyLabel: keyLabel,
          providerName: providerName, modelName: modelName,
          search: [providerName, hop && hop.provider_id, hop && hop.model_id, modelName, pair].join(' ').toLowerCase()
        };
      });
      var servicesOn = hops.filter(function (row) { return row.serviceOn; }).length;
      var modelsOn = hops.filter(function (row) { return row.modelOn; }).length;
      var keyCounts = { ready: 0, missing: 0, inactive: 0, unchecked: 0, keyless: 0, unknown: 0 };
      hops.forEach(function (row) { keyCounts[row.keyState] = (keyCounts[row.keyState] || 0) + 1; });
      totalChainRows += hops.length;
      var aliasSearch = (String(a.alias || '') + ' ' + String(a.title || '')).toLowerCase().indexOf(chainQuery) !== -1;
      var visible = !chainQuery || aliasSearch ? hops.slice() : hops.filter(function (row) {
        return row.search.indexOf(chainQuery) !== -1;
      });
      if (chainSort === 'provider') {
        visible.sort(function (a, b) {
          return a.providerName.localeCompare(b.providerName, undefined, { numeric: true, sensitivity: 'base' }) || a.index - b.index;
        });
      } else if (chainSort === 'model') {
        visible.sort(function (a, b) {
          return a.modelName.localeCompare(b.modelName, undefined, { numeric: true, sensitivity: 'base' }) || a.index - b.index;
        });
      }
      if (chainQuery && !aliasSearch && !visible.length) return null;
      visibleChainRows += visible.length;
      return { alias: a, hops: hops, visible: visible, servicesOn: servicesOn, modelsOn: modelsOn, keyCounts: keyCounts };
    }).filter(Boolean);
    // The bands live in their own sidebar column beside the list (.split is
    // 2fr list / 1fr bands, stacking on narrow screens), so only that wrapper
    // is opened when there is anything to tag.
    if (aliases.length) h += '<div class="split">';
    h += '<section class="alist"><div class="alist-head">' +
      '<h2>Your models</h2><span class="eyebrow">own names — resolved before any model name</span>' +
      '<button class="primary" id="btnMapNew" style="margin-left:auto">Add new mapping</button></div>';
    if (!aliases.length) {
      h += '<div class="acard"><p class="hint" style="margin:0">Nothing mapped yet. Add a model name — ' +
        (d.providers.length ? 'onto the services that carry it' : 'after adding a service under Services') +
        ' — and a client calling that name fails over between them, and only them.</p></div></section>';
    } else {
      h += '<div class="alias-tools">' +
        '<label class="field">Search providers or models<input id="aliasChainSearch" type="search" value="' + esc(state.aliasChainQuery) +
        '" placeholder="Provider name, model ID, or model name" autocomplete="off"></label>' +
        '<label class="field">Sort chain<select id="aliasChainSort">' +
        '<option value="order"' + (chainSort === 'order' ? ' selected' : '') + '>Saved serving order</option>' +
        '<option value="provider"' + (chainSort === 'provider' ? ' selected' : '') + '>Provider name A–Z</option>' +
        '<option value="model"' + (chainSort === 'model' ? ' selected' : '') + '>Model name A–Z</option>' +
        '</select></label>' +
        '<span class="eyebrow alias-count">' + fmt(visibleChainRows) + ' of ' + fmt(totalChainRows) +
        ' provider' + (totalChainRows === 1 ? '' : 's') + '</span></div>' +
        '<p class="hint tight alias-sort-note">Sorting changes only this view; order numbers show the saved failover order.</p>';
      if (!aliasEntries.length) {
        h += '<div class="acard"><p class="hint" style="margin:0">No mapped models or providers match that search.</p></div>';
      }
      aliasEntries.forEach(function (entry) {
        var a = entry.alias;
        var hops = entry.hops;
        var servicesOn = entry.servicesOn;
        var modelsOn = entry.modelsOn;
        var keyCounts = entry.keyCounts;
        var keySummary = [];
        if (keyCounts.ready) keySummary.push(keyCounts.ready + ' provider' + (keyCounts.ready === 1 ? ' has' : 's have') + ' usable keys');
        if (keyCounts.inactive) keySummary.push(keyCounts.inactive + ' provider' + (keyCounts.inactive === 1 ? ' has' : 's have') + ' no usable key');
        if (keyCounts.missing) keySummary.push(keyCounts.missing + ' provider' + (keyCounts.missing === 1 ? ' has' : 's have') + ' no key');
        if (keyCounts.keyless) keySummary.push(keyCounts.keyless + ' keyless provider' + (keyCounts.keyless === 1 ? '' : 's'));
        if (keyCounts.unchecked) keySummary.push(keyCounts.unchecked + ' provider' + (keyCounts.unchecked === 1 ? ' has' : 's have') + ' unchecked keys');
        if (keyCounts.unknown) keySummary.push(keyCounts.unknown + ' provider' + (keyCounts.unknown === 1 ? ' has' : 's have') + ' unknown key status');
        var ids = idsOf(a.match);
        var hasOpenState = Object.prototype.hasOwnProperty.call(state.aliasChainOpen || {}, a.alias);
        var chainOpen = hasOpenState ? !!state.aliasChainOpen[a.alias] : false;
        h += '<div class="acard">' +
          '<div class="acard-top"><span class="acard-alias">' + esc(a.alias) + '</span>' +
          '<span class="acard-tag">' + esc(a.strategy || 'ordered') + '</span>' +
          (a.bands || []).map(function (b) { return '<span class="acard-tag ok" title="Prism band">prism: ' + esc(b) + '</span>'; }).join('') +
          '<span class="acard-tag' + (hops.length && servicesOn === hops.length ? ' ok' : ' warn') + '">Service ' + servicesOn + '/' + hops.length + ' on</span>' +
          '<span class="acard-tag' + (hops.length && modelsOn === hops.length ? ' ok' : ' warn') + '">Model ' + modelsOn + '/' + hops.length + ' on</span>' +
          '<span class="acard-tag key-summary">Keys: ' + esc(keySummary.join(' · ') || 'none') + '</span>' +
          '<button type="button" class="chain-toggle" data-chain-toggle="' + esc(a.alias) + '" aria-expanded="' + chainOpen + '">' +
          (chainOpen ? 'Hide providers' : 'Show ' + (chainQuery ? entry.visible.length + ' matches' : hops.length + ' providers')) +
          '<span aria-hidden="true">' + ico(chainOpen ? ICON_CHEVD : ICON_CHEVR) + '</span></button>' +
          '<span class="racts">' +
          (a.ids === false ? '' : '<button class="ricon" data-copy="' + esc(ids.join(', ')) + '" title="Copy model ids" aria-label="Copy model ids">' + ico(ICON_COPY) + '</button>') +
          '<button class="ricon" data-fetch-model="' + esc(a.alias) + '" title="Fetch model — every catalog provider carrying this model" aria-label="Fetch model">' + ico(ICON_FETCH) + '</button>' +
          '<button class="ricon" data-map-edit="' + esc(a.alias) + '" title="Edit existing mapping" aria-label="Edit existing mapping">' + ico(ICON_EDIT) + '</button>' +
          '<button class="ricon del" data-map-del="' + esc(a.alias) + '" title="Delete" aria-label="Delete">' + ico(ICON_TRASH) + '</button>' +
          '</span></div>' +
          (chainOpen ? '<div class="achain-wrap"><div class="achain-head" aria-hidden="true"><span>Order</span><span>Provider</span><span>Model</span><span>Service · model · key</span></div>' +
          '<ol class="achain">' + entry.visible.map(function (row) {
            var hop = row.hop;
            var modelState = !hop || !hop.model ? 'Missing' : row.modelOn ? 'On' : 'Off';
            var serviceState = !hop || !hop.provider ? 'Missing' : row.serviceOn ? 'On' : 'Off';
            var serviceClass = row.serviceOn ? ' on' : ' off';
            var modelClass = row.modelOn ? ' on' : ' off';
            var keyClass = row.keyState === 'ready' || row.keyState === 'keyless' ? ' on'
              : row.keyState === 'unchecked' || row.keyState === 'unknown' ? ' unknown' : ' off';
            return '<li' + (row.serviceOn && row.modelOn ? '' : ' class="off"') + '>' +
              '<span class="achain-order"><span class="adot ' + (row.serviceOn && row.modelOn ? 'live' : 'dead') + '"></span>' +
              '<span class="an">' + (row.index + 1) + '</span></span>' +
              '<span class="asvc" title="' + esc(row.providerName) + '">' + esc(row.providerName) + '</span>' +
              '<span class="amodel-cell" title="' + esc(row.modelName) + '"><span class="amodel-title">' + esc(row.modelName) + '</span>' +
              (hop && row.modelName !== hop.model_id ? '<code class="amodel-id">' + esc(hop.model_id) + '</code>' : '') + '</span>' +
              '<span class="achain-meta"><span class="achain-status' + serviceClass + '" title="Provider/service enabled">' +
              'Service ' + serviceState + '</span>' +
              '<span class="achain-status' + modelClass + '" title="Model enabled">' +
              'Model ' + modelState + '</span>' +
              '<span class="achain-status key' + keyClass + '" title="' + esc(row.keyLabel) + '">' + esc(row.keyLabel) + '</span>' +
              // A row that exists only because this chain names it: unticking
              // it under My models is what removes it, not a delete here.
              (hop && hop.model && hop.model.owned ? '<span class="acard-tag">chosen in My models</span>' : '') +
              '</span></li>';
          }).join('') + '</ol></div>' : '') +
        '</div>';
        // The Fetch-model list for this name: every catalog pair carrying its
        // model, ticked to join the chain, unticked remembered as off.
        if (state.fetchFor === a.alias && state.fetchMatches) {
          h += '<div class="rfetch" style="margin:0">' +
            '<div class="rfetch-h">Same model in the catalog <span class="faint">— tick a pair to serve from it under this name; unticked pairs are remembered as off.</span></div>' +
            '<div class="rfetch-list">' + state.fetchMatches.map(function (m) {
              return '<label class="rfetch-i">' +
                '<input type="checkbox" class="fetch-pair" data-pair="' + esc(m.pair) + '"' + (m.state === 'on' ? ' checked' : '') + ' style="width:auto">' +
                '<code>' + esc(m.pair) + '</code>' +
                '<span class="faint">' + esc(m.provider_name) +
                (m.tools ? ' · tools' : '') + (m.vision ? ' · vision' : '') + (m.reasoning ? ' · reasoning' : '') +
                (m.context_window ? ' · ' + Math.round(m.context_window / 1000) + 'k' : '') + '</span>' +
                (m.state === 'new' ? '<span style="font-size:11px;color:var(--ok)">new in catalog</span>' : m.state === 'off' ? '<span class="faint" style="font-size:11px">off</span>' : '') +
                '</label>';
            }).join('') + '</div>' +
            '<div class="rfetch-f"><button class="primary" id="btnFetchApply">Apply</button>' +
            '<button class="secondary" id="btnFetchClose">Close</button></div>' +
            '</div>';
        }
      });
      h += '<p class="hint tight">A client only ever sends and receives the name on the left. The services behind it — yours alone to know — answer in this order' +
        (aliases.some(function (a) { return a.ids; }) ? ', and the alias also answers to the upstream ids in its chain' : '') +
        '. Exact alias → exact model id → normalized key → wildcard → fallback: that is the order the router resolves in, and the one above it is never reached when an alias matches.</p>' +
        '<p class="hint tight">Claude Code only lists models whose id contains <code class="inline">claude</code> or <code class="inline">anthropic</code> — ' +
        'an alias named that way is how a free model reaches its <code class="inline">/model</code> picker.</p></section>';
      // Prism bands: the wrap between prism and the providers. Prism picks a
      // band per task, then serves from the models tagged for it — attach a
      // model here and prism reaches for it in that band; detach it and
      // prism stops. One model can sit in several bands at once. Sidebar
      // column: band label above its chips so the narrow column reads well.
      h += '<aside class="panel" style="align-self:start"><div class="panel-head"><h3>Prism bands</h3>' +
        infoBtn('prism → band → tagged My models → provider chains. Click a model to attach it to that band or detach it again.', 'flex:1 1 100%') +
        '</div><div class="panel-pad"><p class="hint tight" style="margin-top:0">Strong for hard work, Mid for everyday turns, Small for quick ones — prism chooses per task and per reasoning effort. Attach the models each band should serve from; untagged models are still there when a client names them directly.</p>' +
        ['strong', 'mid', 'small'].map(function (band) {
          var chips = aliases.map(function (a) {
            var on = (a.bands || []).indexOf(band) !== -1;
            return '<button type="button" class="filter" data-band-toggle="' + esc(a.alias) + '|' + band + '" aria-pressed="' + on + '" title="' + esc(a.alias + ' is ' + (on ? 'in' : 'not in') + ' the ' + band + ' band — click to ' + (on ? 'detach' : 'attach')) + '">' + esc(a.title || a.alias) + '</button>';
          }).join(' ');
          return '<div style="margin-top:10px"><span class="eyebrow" style="display:block;margin-bottom:6px">' + band + '</span><div class="map-filter-chips">' + chips + '</div></div>';
        }).join('') +
        '</div></aside>' +
        '</div>';
    }

    var strategies = [
      ['ordered', 'Failover, in this order'],
      ['round_robin', 'Round robin (spread load)'],
      ['quota_aware', 'Budget-aware — skip a backend whose rpm/rpd is spent'],
      ['lowest_latency', 'Fastest measured first']
    ];

    var chain;
    if (!map.selected.length) {
      chain = '<p class="hint">Nothing mapped yet. Find the model below, in one service or across all of them, and tick every provider you want to serve it.</p>';
    } else {
      chain = '<div class="map-chain serve">' + map.selected.map(function (pair, i) {
        var hit = byPair[pair];
        var label = hit ? hit.model : pair;
        var isOff = map.off.indexOf(pair) !== -1;
        // Only a pair that is ON can be a problem: an off one is not tried at
        // all, so its missing key is not a warning about this name.
        var warn = !isOff && !canServe(pair);
        var why = isOff ? ' — switched off here: not tried by any request'
          : !hit ? ' — not in this catalog any more'
          : !hit.switchedOn ? ' — service switched off'
          : !canServe(pair) ? ' — no usable key for this service' : '';
        var detail = hit
          ? (hit.free ? 'free' : 'paid') +
            ' · context ' + (hit.ctx ? Math.round(hit.ctx / 1000) + 'k' : 'unknown') +
            (hit.tools ? ' · tools' : '') + (hit.vision ? ' · vision' : '') + (hit.reasoning ? ' · reasoning' : '')
          : pair;
        var w = map.weights[pair];
        CHIPINFO[(map.editing || map.name || '') + '|' + pair] = chipInfo(pair, (map.editing || map.name || 'this model'), i + 1, map.selected.length, isOff, hit, canServe(pair), (w == null ? null : w), map.strategy);
        return '<span class="map-chip' + (isOff ? ' is-off' : '') + '" data-chip="' + esc((map.editing || map.name || '') + '|' + pair) + '" title="' + esc(pair + why + ' — click for details') + '">' +
          '<span class="ord">' + (i + 1) + '</span>' +
          '<span class="mc">' + (hit
            ? '<span class="prov"' + (warn ? ' style="color:var(--warn)"' : '') + '>' + esc(hit.pname) + '</span>' +
              '<code class="mdl"' + (warn ? ' style="color:var(--warn)"' : '') + '>' + esc(label) + '</code>'
            : '<code' + (warn ? ' style="color:var(--warn)"' : '') + '>' + esc(label) + '</code>') +
          '<span class="mp">' + esc(detail) + '</span></span>' +
          // The share of this name's traffic this backend should take. Only
          // read by round robin and budget-aware; in an ordered chain the list
          // above IS the order and a weight would mean nothing.
          '<input class="map-weight" data-map-weight="' + i + '" inputmode="numeric" min="1" max="20" value="' +
          (w == null ? '' : esc(w)) + '" placeholder="1" aria-label="Weight for ' + esc(label) +
          '" title="Share of the traffic — 3 against 1 takes three turns for every one" style="width:38px;padding:2px 4px;text-align:center;font:inherit;font-size:11px;background:transparent;color:inherit;border:1px solid var(--border);border-radius:6px">' +
          '<button type="button" class="map-on" data-map-power="' + i + '" aria-pressed="' + (!isOff) +
          '" aria-label="' + (isOff ? 'Switch on ' : 'Switch off ') + esc(label) + '">' + (isOff ? 'off' : 'on') + '</button>' +
          '<button type="button" data-map-up="' + i + '" aria-label="Move up"' + (i === 0 ? ' disabled' : '') + '>\u2191</button>' +
          '<button type="button" data-map-down="' + i + '" aria-label="Move down"' + (i === map.selected.length - 1 ? ' disabled' : '') + '>\u2193</button>' +
          '<button type="button" data-map-remove="' + i + '" aria-label="Remove">\u2715</button>' +
          '</span>';
      }).join('') + '</div>';
    }

    // Counted, not guessed: a mapping is only as good as the credentials behind
    // the services it names. Pairs switched off are excluded -- they are not
    // part of the chain, so their missing key is not this name's problem.
    var unready = [];
    var offCount = 0;
    map.selected.forEach(function (pair) {
      if (map.off.indexOf(pair) !== -1) { offCount++; return; }
      var hit = byPair[pair];
      if (!hit) return;
      if (!canServe(pair)) unready.push(hit.pname + (hit.switchedOn === false ? ' (service off)' : ''));
    });
    if (unready.length) {
      chain += '<p class="hint tight" style="color:var(--warn)">No usable key yet for: ' + esc(unready.join(', ')) +
        ' — skipped automatically; each request goes straight to the next provider. Add a key under <strong>Services</strong> and it rejoins on its own.</p>';
    }
    if (offCount) {
      chain += '<p class="hint tight">' + offCount + ' provider' + (offCount === 1 ? '' : 's') +
        ' switched off here — not tried by any request. Save to apply.</p>';
    }

    // What the ticked models support, until the operator says otherwise: a
    // capability is claimed only when every switched-on pair carries it, so
    // failover never lands somewhere the promise does not hold.
    var selHits = map.selected.filter(function (p) { return map.off.indexOf(p) === -1; })
      .map(function (p) { return byPair[p]; }).filter(Boolean);
    var derivedCaps = {
      tools: selHits.length > 0 && selHits.every(function (h) { return h.tools; }),
      vision: selHits.length > 0 && selHits.every(function (h) { return h.vision; }),
      reasoning: selHits.length > 0 && selHits.every(function (h) { return h.reasoning; })
    };
    var capTools = map.capsTouched ? map.tools : derivedCaps.tools;
    var capVision = map.capsTouched ? map.vision : derivedCaps.vision;
    var capReasoning = map.capsTouched ? map.reasoning : derivedCaps.reasoning;

    function renderPickerRow(x) {
      var pinned = map.selected.indexOf(x.pair) !== -1;
      var keyLabel = x.keyless ? 'Keyless' : !x.keys ? 'No key'
        : x.keysUsable == null ? x.keys + ' key' + (x.keys === 1 ? '' : 's') + ' · unchecked'
        : x.keysUsable + '/' + x.keys + ' keys usable';
      var keyTone = x.keyless ? ' neutral' : !x.keys || x.keysUsable === 0 ? ' off'
        : x.keysUsable == null ? ' unknown' : ' on';
      var keyTitle = x.keyless ? 'This provider does not require an API key'
        : !x.keys ? 'No API key is configured for this provider'
        : x.keysUsable == null ? 'API keys are configured; current key health is not available'
        : x.keysUsable + ' of ' + x.keys + ' configured API keys are usable; disabled or rejected keys are excluded';
      return '<label class="map-item' + (pinned ? ' pinned' : '') + '"><input type="checkbox" data-map-toggle="' + esc(x.pair) + '"' +
        ' aria-label="' + (pinned ? 'Remove ' : 'Add ') + esc(x.disp || x.model) + ' from ' + esc(x.pname) + '"' +
        (pinned ? ' checked' : '') + '>' +
        '<span class="mm"><span class="map-identity"><span class="map-model-name">' + esc(x.disp || x.model) + '</span>' +
        (x.disp && x.disp !== x.model ? '<code class="map-model-id">' + esc(x.model) + '</code>' : '') +
        '</span><span class="map-provider"><span class="map-provider-name">' + esc(x.pname) + '</span><code>' + esc(x.provider) + '</code></span>' +
        '<span class="map-facts">' + (x.free ? 'free' : 'paid') +
        ' · context ' + (x.ctx ? Math.round(x.ctx / 1000) + 'k' : 'unknown') +
        (x.tools ? ' · tools' : '') + (x.vision ? ' · vision' : '') + (x.reasoning ? ' · reasoning' : '') +
        (x.alt > 1 ? ' · <button type="button" class="linkish" data-map-same="' + esc(x.keyword || x.key) + '">' + x.alt + ' places carry it</button>' : '') +
        '</span></span><span class="map-statuses">' +
        '<span class="map-state' + (x.switchedOn ? ' on' : ' off') + '" title="Provider/service ' + (x.switchedOn ? 'enabled' : 'disabled') + '">' +
        'Service ' + (x.switchedOn ? 'On' : 'Off') + '</span>' +
        '<span class="map-state' + (x.modelOn ? ' on' : ' off') + '" title="Model ' + (x.modelOn ? 'enabled' : 'disabled') + '">' +
        'Model ' + (x.modelOn ? 'On' : 'Off') + '</span>' +
        '<span class="map-state key' + keyTone + '" title="' + esc(keyTitle) + '">' + esc(keyLabel) + '</span>' +
        '</span></label>';
    }

    var formOpen = !!map.editing || !!map.open;
    var editor = '<div class="panel" id="mapFormPanel"' + (formOpen ? '' : ' style="display:none"') +
      '><div class="panel-head"><div class="map-editor-heading">' +
      '<span class="map-editor-mode ' + (map.editing ? 'edit' : 'new') + '">' +
      (map.editing ? 'EDITING EXISTING MAPPING' : 'CREATING NEW MAPPING') + '</span>' +
      '<h3>' + (map.editing ? 'Edit "' + esc(map.editing) + '"' : 'Create a model mapping') + '</h3>' +
      '<p>' + (map.editing
        ? 'Changes will update this existing name and its provider chain.'
        : 'Create a new name, then choose the providers and models that serve it.') + '</p>' +
      '</div>' + infoBtn('yours, not the catalog\'s', 'flex:1 1 100%') +
      '<button type="button" class="ricon map-editor-close" data-map-cancel title="Close editor" aria-label="Close editor">' + ico(ICON_X) + '</button></div>' +
      '<div class="panel-pad" style="padding-top:0">' +
      '<div class="form-grid">' +
      '<label class="field" style="grid-column:span 3">Your model name<input id="mapName" value="' + esc(map.name) + '" placeholder="deepseek" autocomplete="off"></label>' +
      '<label class="field" style="grid-column:span 3">On failure<select id="mapStrategy">' + strategies.map(function (s) {
        return '<option value="' + s[0] + '"' + (map.strategy === s[0] ? ' selected' : '') + '>' + s[1] + '</option>';
      }).join('') + '</select></label>' +
      // What the model is, as a customer reads it: a name of its own, a
      // description, the context it really carries and what this gateway
      // charges. The catalog describes what a provider lists; only you know what
      // you sell, so these are yours and every one is optional.
      '<label class="field" style="grid-column:span 4">Display name<input id="mapTitle" value="' + esc(map.title) + '" placeholder="DeepSeek V4.1 Flash" autocomplete="off"></label>' +
      '<label class="field" style="grid-column:span 2">Context (tokens)<input id="mapCtx" value="' + esc(map.ctx) + '" inputmode="numeric" placeholder="1048576"></label>' +
      '<label class="field" style="grid-column:span 2">Price in / 1M<input id="mapPriceIn" value="' + esc(map.priceIn) + '" inputmode="decimal" placeholder="0.03"></label>' +
      '<label class="field" style="grid-column:span 2">Price out / 1M<input id="mapPriceOut" value="' + esc(map.priceOut) + '" inputmode="decimal" placeholder="0.15"></label>' +
      '<label class="field" style="grid-column:span 2">Description<input id="mapDesc" value="' + esc(map.desc) + '" placeholder="what it is good for" autocomplete="off"></label>' +
      '</div>' +
      '<div class="row-form" style="margin-top:10px;align-items:center">' +
      '<span class="eyebrow" style="flex:0 0 auto">Supports</span>' + infoBtn('from the ticked models until you change it', 'flex:1 1 100%;order:99') +
      '<label style="display:flex;align-items:center;gap:8px;font-size:13px;white-space:nowrap"><input type="checkbox" id="mapTools"' + (capTools ? ' checked' : '') + ' style="width:auto"> tools</label>' +
      '<label style="display:flex;align-items:center;gap:8px;font-size:13px;white-space:nowrap"><input type="checkbox" id="mapVision"' + (capVision ? ' checked' : '') + ' style="width:auto"> vision</label>' +
      '<label style="display:flex;align-items:center;gap:8px;font-size:13px;white-space:nowrap"><input type="checkbox" id="mapReasoning"' + (capReasoning ? ' checked' : '') + ' style="width:auto"> reasoning</label>' +
      '</div>' +
      '<div class="row-form" style="margin-top:10px;align-items:center">' +
      '<span class="eyebrow" style="flex:0 0 auto">Prism bands</span>' + infoBtn('Which prism bands serve this model: prism picks a band per task (small / mid / strong), then serves from the models tagged for it. One model can carry several tags.', 'flex:1 1 100%;order:99') +
      ['strong', 'mid', 'small'].map(function (b) {
        return '<label style="display:flex;align-items:center;gap:8px;font-size:13px;white-space:nowrap"><input type="checkbox" id="mapBand-' + b + '"' + ((map.bands || []).indexOf(b) !== -1 ? ' checked' : '') + ' style="width:auto"> ' + b + '</label>';
      }).join('') +
      '</div>' +
      '<div class="row-form" style="margin-top:10px;align-items:center">' +
      '<label style="display:flex;align-items:center;gap:8px;font-size:13px;white-space:nowrap"><input type="checkbox" id="mapIds"' +
      (map.ids ? ' checked' : '') + ' style="width:auto"> Also answer to the model ids</label>' + infoBtn('A client asks for this name exactly as a catalog model: <code class="inline">"model": "deepseek"</code> — your name resolves first. Also answering to the model ids means an SDK with its own list gets this failover without adopting your name.', 'flex:1 1 100%;order:99') +
      '</div>' +
      '<div style="margin-top:16px"><div class="eyebrow" style="margin-bottom:7px">Serving order' +
      (map.selected.length ? ' · ' + (map.selected.length - offCount) + ' of ' + map.selected.length + ' switched on' : '') + infoBtn('Weight = turns this backend takes under round robin / budget-aware; blank is even. An ordered chain ignores weights and follows the list.') + '</div>' + chain +
      '</div>' +
      // The picker: what the services under Services carry, searched and
      // narrowed until the rows left are the ones worth ticking. Filters only
      // ever hide a row -- a ticked pair is in the chain above whatever the
      // filter says, and saving never reads this list.
      '<div class="map-pick">' +
      '<div class="row-form" style="margin-top:16px;align-items:center">' +
      '<label class="field">Search models and providers<input type="search" id="mapPickSearch" value="' + esc(map.q) + '" placeholder="Model name, model ID, or provider" autocomplete="off"></label>' +
      '<label class="field" style="flex:1 1 210px">Provider<select id="mapPickProv">' +
      '<option value="|"' + (pick.only ? '' : ' selected') + '>All services · ' + d.providers.length + '</option>' +
      d.providers.slice().sort(function (a, b) {
        return String(a.display_name || a.provider_id).localeCompare(String(b.display_name || b.provider_id));
      }).map(function (p) {
        // Two kinds of answer: a service and nothing else ("what does it
        // carry"), or a service and one of its models ("who else carries
        // this one"). The value carries both, so a re-render keeps it.
        var every = flat.filter(function (x) { return x.provider === p.provider_id; });
        return '<option value="' + esc(p.provider_id + '|') + '"' + (pick.provider === p.provider_id && !pick.only ? ' selected' : '') + '>' +
          esc(p.display_name || p.provider_id) + ' · ' + every.length + '</option>' +
          (pick.provider === p.provider_id && pick.model
            ? '<option value="' + esc(map.pair || '') + '" selected>↳ ' + esc(pick.model) + ' only</option>' : '');
      }).join('') +
      '</select></label>' +
      '<button class="secondary" id="btnMapAddAll"' + (rows.length ? '' : ' disabled') + '>Add ' + (rows.length === 1 ? 'this one' : 'all ' + rows.length) + '</button>' +
      '<button class="secondary" id="btnMapClear">Clear</button>' + infoBtn('Ticked rows are in the chain above; unticked rows stay out and keep their place there. Filters only narrow this list — they never change the chain.', 'flex:1 1 100%;order:99') +
      '</div>' +
      '<div class="map-filter-toolbar">' +
      '<div class="map-filter-chips">' +
      '<button class="filter" data-mapcap="tools" aria-pressed="' + (!!pick.caps.tools) + '">Tools</button>' +
      '<button class="filter" data-mapcap="vision" aria-pressed="' + (!!pick.caps.vision) + '">Vision</button>' +
      '<button class="filter" data-mapcap="reasoning" aria-pressed="' + (!!pick.caps.reasoning) + '">Reasoning</button>' +
      '<button class="filter" data-mapcap="off" aria-pressed="' + (!!pick.caps.off) + '" title="Service or model is off, or no usable key is available">Can\'t answer yet</button>' +
      '</div>' +
      '<div class="map-filter-controls">' +
      selectHtml('mapPickServe', 'Can answer', 'Any state', [['ready', 'ready to serve'], ['nokey', 'no usable key yet'], ['on', 'service switched on']], pick.serve === 'any' ? '' : pick.serve, 'serve') +
      selectHtml('mapPickCost', 'Cost', 'Free and paid', [['free', 'free'], ['lt05', 'under $0.50 / 1M'], ['lt2', 'under $2 / 1M'], ['gte2', '$2 / 1M and up'], ['unset', 'not priced']], pick.cost === 'all' ? '' : pick.cost, 'cost') +
      selectHtml('mapPickCtx', 'Minimum context', 'Context: any', CTX_FLOORS, pick.minCtx ? String(pick.minCtx) : '', 'minCtx') +
      selectHtml('mapPickSort', 'Sort', 'Sort by…', [['name', 'model name A–Z'], ['provider', 'provider A–Z'], ['price', 'cheapest first'], ['ctx', 'largest context']], pick.sort, 'sort') +
      '<span class="eyebrow tally">' + fmt(rows.length) + ' of ' + fmt(flat.length) + '</span></div></div>' +
      // Ticking the one service a named model belongs to shows that model
      // again: the filter is a question ("what else carries it?"), never a way
      // to lose the pair being edited.
      (pick.only ? '<p class="hint tight">Showing only <code class="inline">' + esc(map.pair) + '</code> — ' +
        '<button type="button" class="linkish" id="mapPickAny">back to every service</button>.</p>' : '') +
      '<div class="map-list" role="group" aria-label="Available models">' +
      '<div class="map-list-head" aria-hidden="true"><span></span><span class="map-columns"><span>Model</span><span>Provider</span></span><span>Status</span></div>' +
      (modelGroups.length ? modelGroups.map(function (group) {
        var open = !!map.groupOpen[group.key];
        var providerIds = Object.create(null);
        var serviceOn = 0, modelOn = 0, keyUsable = 0, noKey = 0, keyless = 0, keyInactive = 0, keyUnchecked = 0;
        var selected = 0;
        group.rows.forEach(function (x) {
          providerIds[x.provider] = true;
          if (x.switchedOn) serviceOn++;
          if (x.modelOn) modelOn++;
          if (map.selected.indexOf(x.pair) !== -1) selected++;
          if (x.keyless) keyless++;
          else if (!x.keys) noKey++;
          else if (x.keysUsable == null) keyUnchecked++;
          else if (x.keysUsable > 0) keyUsable++;
          else keyInactive++;
        });
        var providers = Object.keys(providerIds).length;
        var keySummary = [];
        if (keyUsable) keySummary.push(keyUsable + ' provider' + (keyUsable === 1 ? ' has' : 's have') + ' usable keys');
        if (keyInactive) keySummary.push(keyInactive + ' provider' + (keyInactive === 1 ? ' has' : 's have') + ' no usable key');
        if (noKey) keySummary.push(noKey + ' provider' + (noKey === 1 ? ' has' : 's have') + ' no key');
        if (keyless) keySummary.push(keyless + ' keyless provider' + (keyless === 1 ? '' : 's'));
        if (keyUnchecked) keySummary.push(keyUnchecked + ' provider' + (keyUnchecked === 1 ? ' has' : 's have') + ' unchecked keys');
        var first = group.rows[0];
        return '<section class="map-model-group">' +
          '<button type="button" class="map-group-toggle" data-model-group-toggle="' + esc(group.key) + '" aria-expanded="' + open + '">' +
          '<span class="map-group-identity"><span class="map-group-name">' + esc(group.name) + '</span>' +
          (group.name !== first.model ? '<code>' + esc(first.model) + '</code>' : '') + '</span>' +
          '<span class="map-group-health">' +
          '<span class="map-state' + (serviceOn === group.rows.length ? ' on' : ' off') + '">Service ' + serviceOn + '/' + group.rows.length + ' on</span>' +
          '<span class="map-state' + (modelOn === group.rows.length ? ' on' : ' off') + '">Model ' + modelOn + '/' + group.rows.length + ' on</span>' +
          '<span class="map-group-keys">Keys: ' + esc(keySummary.join(' · ') || 'none') + '</span></span>' +
          '<span class="map-group-count">' + providers + ' provider' + (providers === 1 ? '' : 's') +
          ' · ' + selected + ' selected' + '<span class="map-group-chevron" aria-hidden="true">' + ico(open ? ICON_CHEVD : ICON_CHEVR) + '</span></span>' +
          '</button>' +
          (open ? '<div class="map-group-rows">' + group.rows.map(renderPickerRow).join('') + '</div>' : '') +
          '</section>';
      }).join('') : '<div class="panel-pad"><p class="hint">Nothing matches. Widen the filters, or search for part of a model id — ' +
        (d.providers.length ? 'the rows come from the services under <strong>Services</strong>.' : 'first add a service under <strong>Services</strong>.') + '</p></div>') + '</div>' +
      (rows.length > shown.length ? '<p class="hint tight">Showing the first ' + shown.length + ' of ' + rows.length + ' matches — narrow the search to see the rest.</p>' : '') +
      '</div>' +
      '<div class="map-editor-actions">' +
      '<button type="button" class="secondary" data-map-cancel>Cancel</button>' +
      '<button type="button" class="primary" id="btnMapSave">' + (map.editing ? 'Save mapping changes' : 'Create mapping') + '</button>' +
      '</div></div></div>';

    // The names and their chains are at the top of the page; the editor comes
    // last, above the hint that says what a name means.
    h += editor;
    h += '</div>';
    return h;
  }

  /* ================= playground ================= */

  // One real request through this gateway, from the panel.
  //
  // It exists because the first question a new install has is "does any of this
  // actually work?", and the answer used to require a client, a key and a shell.
  // Same router, same key pools, same failover as a client gets -- and if it
  // fails, every service that was tried and why, which is what turns "it does
  // not work" into "add a key for ChatAnywhere".
  // A chat, not a form. The Playground exists because the first question a new
  // install has is "does any of this actually work?", and the answer used to
  // require a client, a key and a shell. It sends through the same router, the
  // same key pools and the same failover a client gets -- and when it fails it
  // names every service that was tried, which is what turns "it does not work"
  // into "add a key for ChatAnywhere".
  //
  // The thread lives in state.play.messages so it survives a re-render, and the
  // whole thread is sent on every turn: a model that cannot see the earlier
  // turns is not the model a client gets.
  // The router: which policy decides which model, in the operator's order, ar
  // ki hoy jokhon bachha model ta fail kore. Nyay: order = weight.
  function viewRouter(d) {
    var info = d.router || {};
    if (!state.routerDraft) {
      var c0 = info.config || {};
      state.routerDraft = {
        policies: (c0.policies || []).slice(),
        selector: c0.selector || 'argmax',
        fallback: c0.fallback || 'next-best'
      };
    }
    var draft = state.routerDraft;
    var all = info.policies || [];
    var on = draft.policies;
    var off = all.filter(function (p) { return on.indexOf(p.id) === -1; });
    function row(p, idx) {
      return '<div class="rt-policy">' +
        '<span class="rt-rank">' + (idx + 1) + '</span>' +
        '<div class="rt-body"><strong>' + esc(p.label) + '</strong><span class="hint tight">' + esc(p.hint) + '</span></div>' +
        '<div class="rt-acts">' +
        '<button class="ricon" data-rup="' + esc(p.id) + '"' + (idx === 0 ? ' disabled' : '') + ' title="Move up">\u2191</button>' +
        '<button class="ricon" data-rdown="' + esc(p.id) + '"' + (idx === on.length - 1 ? ' disabled' : '') + ' title="Move down">\u2193</button>' +
        '<button class="ricon" data-rremove="' + esc(p.id) + '" title="Remove this policy">\u2715</button>' +
        '</div></div>';
    }
    var h = pageHead('Routing',
      'Set how <code class="inline">prism</code> picks models and fails over on errors.',
      '<span class="eyebrow">' + (info.saved ? 'custom' : 'default') + '</span>');
    h += '<div class="body">';
    h += '<div class="grid-2"><div class="panel"><div class="panel-head"><h3>Policies</h3>' +
      infoBtn('Each policy scores every candidate; the policy on top weighs most. Order is weight — first counts most.') + '</div>' +
      '<div class="panel-pad">';
    if (!on.length) h += empty('No policies', 'Add at least one policy: without one the profile weights decide and prism is the old prism.');
    on.forEach(function (id) {
      var p = all.filter(function (x) { return x.id === id; })[0] || { id: id, label: id, hint: '' };
      h += row(p, on.indexOf(id));
    });
    h += '</div></div>';

    h += '<div class="panel"><div class="panel-head"><h3>Selection</h3></div><div class="panel-pad">' +
      selectHtml('routerSelector', 'Head selector', 'Best score', [['argmax', 'Best score — always the top candidate'], ['weighted-random', 'Weighted random — score decides the odds (A/B)']], draft.selector) +
      selectHtml('routerFallback', 'When it fails', 'Next best', [['next-best', 'Next best model (failover)'], ['retry-after-cooldown', 'Another provider, then back off'], ['abort', 'Abort after the first choice']], draft.fallback) +
      '<p class="hint tight">A request that names a model directly is never re-ranked by the router.</p>' +
      '<div class="row-form" style="margin-top:12px">' +
      '<button class="primary" id="btnRouterSave">Save router</button>' +
      '<button class="secondary" id="btnRouterReset">Reset to default</button>' +
      (info.saved ? '<span class="eyebrow">custom</span>' : '<span class="eyebrow">built-in default</span>') +
      '</div></div></div></div>';

    // Policies not in the stack yet: click to add.
    if (off.length) {
      h += '<div class="panel"><div class="panel-head"><h3>Available policies</h3></div><div class="panel-pad">' +
        '<div class="rt-off">' + off.map(function (p) {
          return '<button class="filter" data-radd="' + esc(p.id) + '" title="' + esc(p.hint) + '">+ ' + esc(p.label) + '</button>';
        }).join(' ') + '</div></div></div>';
    }

    // Weights actually applied, so the operator can see the arithmetic.
    if (info.weights) {
      var wk = Object.keys(info.weights).filter(function (k) { return info.weights[k] > 0; });
      h += '<div class="panel"><div class="panel-head"><h3>Weights in effect</h3></div><div class="panel-pad"><div class="rt-weights">' +
        wk.map(function (k) { return '<span class="rt-w"><code>' + esc(k) + '</code> ' + Math.round(info.weights[k] * 10) / 10 + '</span>'; }).join('') +
        '</div></div></div>';
    }

    var traces = state.routerTraces || [];
    h += '<div class="panel"><div class="panel-head"><h3>Recent decisions</h3>' +
      '<button class="secondary" id="btnRouterTraces" style="margin-left:auto">Refresh</button></div><div class="panel-pad">';
    if (!traces.length) h += '<p class="hint tight">No routing decisions yet in this worker — send a prism request and refresh.</p>';
    traces.slice(0, 12).forEach(function (t) {
      var tr = t.trace || {};
      h += '<div class="rt-trace"><div class="rt-trace-head"><span class="mono">' + esc(t.requested || '') + '</span> ' +
        '<span class="eyebrow">' + esc(t.via || '') + '</span>' +
        '<span class="eyebrow">' + esc(t.profile || '') + '</span>' +
        '<span class="faint" style="margin-left:auto">' + esc(new Date(t.at || 0).toLocaleTimeString()) + '</span></div>' +
        '<div class="rt-trace-picked">picked <code>' + esc(t.picked || '—') + '</code> of ' + esc(String(t.candidates || 0)) + ' candidates' +
        (tr.router ? ' · policies: ' + esc((tr.router.policies || []).join(' > ')) : ' · profile weights') + '</div>' +
        (tr.top && tr.top.length ? '<div class="rt-trace-top">' + tr.top.slice(0, 4).map(function (x, i) {
          return '<div class="rt-top-row"><span class="rt-rank">' + (i + 1) + '</span>' +
            '<span class="mono">' + esc(x.provider + '/' + x.model) + '</span>' +
            '<span class="faint">' + esc(x.tier || 'mid') + (x.free ? ' · free' : '') + '</span>' +
            '<span class="rt-score">' + esc(String(x.score)) + '</span></div>';
        }).join('') + '</div>' : '') +
        '</div>';
    });
    h += '</div></div>';
    h += '</div>';
    return h;
  }

  function viewPlay(d) {
    var p = state.play;
    var ready = d.providers.filter(function (x) { return x.enabled && (x.keyless || x.key_count); });
    var msgs = p.messages || [];

    // The picker offers only this install's own names — auto plus the models
    // under My models — by their display names. What stands behind a name
    // (the upstream ids, the catalog) stays in the alias map, not in a chat
    // box: a 400-row native dropdown is neither searchable nor responsive,
    // and the names this install exists to test are the ones in front.
    var own = (d.routes || []).map(function (r) {
      return { value: r.alias, label: (r.title && String(r.title).trim()) || r.alias };
    }).filter(function (o) { return o.value && o.value !== 'prism'; });
    var labelFor = function (value) {
      if (value === 'prism') return 'Prism — dynamic, gateway picks';
      var hit = own.filter(function (o) { return o.value === value; })[0];
      return hit ? hit.label : value;
    };
    var playLabel = labelFor(p.model);
    var pickQuery = String(p.pickerQuery || '').toLowerCase();
    var pickList = own.filter(function (o) {
      return !pickQuery || (o.label + ' ' + o.value).toLowerCase().indexOf(pickQuery) !== -1;
    });

    var h = '<div class="chat">';
    if (!ready.length) {
      h += '<div class="notice chat-notice">' + svg('warn', 17) +
        '<div><strong>No service can answer yet.</strong> Add a key under Providers — or use a keyless endpoint such as Ollama or LM Studio, which needs none.</div></div>';
    }

    // Minimal ChatGPT/Claude-style top bar: model picker on the left, live
    // readiness + Options + New chat on the right. No chunky banner above.
    h += '<div class="chat-head">' +
      '<div class="chat-model"><div class="chat-picker' + (p.pickerOpen ? ' open' : '') + '" id="playPicker">' +
      '<button type="button" class="chat-model-btn" id="playModelBtn" aria-haspopup="listbox" aria-expanded="' + (p.pickerOpen ? 'true' : 'false') + '">' +
      '<span class="chat-model-dot" aria-hidden="true"></span>' +
      '<span class="chat-model-label">' + esc(playLabel) + '</span><span class="chat-chev">' + svg('down', 14) + '</span></button>' +
      '<button class="ghost tiny" id="btnPlayRandom" type="button" title="Pick a random one of your models">Random</button>' +
      (p.pickerOpen ?
        '<div class="chat-menu" id="playMenu" role="listbox">' +
        '<input id="playSearch" type="search" placeholder="Search your models…" autocomplete="off" value="' + esc(p.pickerQuery || '') + '">' +
        '<div class="chat-menu-list">' +
        '<button type="button" class="chat-opt' + (p.model === 'prism' ? ' selected' : '') + '" data-playmodel="prism" data-search="prism dynamic gateway picks">' +
        '<span>Prism — dynamic, gateway picks</span>' + (p.model === 'prism' ? '<span class="chat-opt-check">✓</span>' : '') + '</button>' +
        pickList.map(function (o) {
          var sel = p.model === o.value;
          return '<button type="button" class="chat-opt' + (sel ? ' selected' : '') + '" data-playmodel="' + esc(o.value) + '" data-search="' + esc((o.label + ' ' + o.value).toLowerCase()) + '">' +
            '<span>' + esc(o.label) + '</span>' + (sel ? '<span class="chat-opt-check">✓</span>' : '') + '</button>';
        }).join('') +
        (!own.length ? '<div class="chat-menu-empty">No models yet — add one under Models.</div>' :
          (!pickList.length ? '<div class="chat-menu-empty">No model matches “' + esc(p.pickerQuery) + '”.</div>' : '')) +
        '<div class="chat-menu-empty q" style="display:none">No model matches.</div>' +
        '</div></div>' : '') +
      '</div></div>' +
      '<div class="chat-head-right">' +
      '<span class="chat-ready" title="' + ready.length + ' of ' + d.providers.length + ' providers can answer"><span class="chat-ready-dot' + (ready.length ? ' ok' : '') + '"></span>' + ready.length + ' ready</span>' +
      '<button class="ghost" id="btnPlayOpts" type="button" aria-expanded="' + (p.showOpts ? 'true' : 'false') + '">' + svg('settings', 14) + ' Options</button>' +
      '<button class="secondary chat-new-btn" id="btnPlayNew" type="button"' + (msgs.length ? '' : ' disabled') + '>+ New chat</button>' +
      '</div></div>';

    if (p.showOpts) {
      h += '<div class="chat-opts">' +
        '<label class="field">Max tokens<input id="playMax" inputmode="numeric" value="' + esc(p.maxTokens) + '"></label>' +
        '<label class="field">Temperature<input id="playTemp" inputmode="decimal" value="' + esc(p.temperature) + '" placeholder="provider default"></label>' +
        '<label class="field">Reasoning<select id="playReasoning">' +
        [['', 'provider default'], ['low', 'low'], ['medium', 'medium'], ['high', 'high']].map(function (o) {
          return '<option value="' + o[0] + '"' + ((p.reasoningEffort || '') === o[0] ? ' selected' : '') + '>' + o[1] + '</option>';
        }).join('') + '</select></label>' +
        '<label class="field">System<textarea id="playSystem" rows="2" placeholder="optional — a persona or an instruction the whole thread shares">' + esc(p.system || '') + '</textarea></label>' +
        '</div>';
    }

    // The thread, in a positioned wrap so the scroll-to-bottom pill can float
    // over it (ChatGPT's ↓). A greeting is not a message: it is what an empty
    // chat says, and it is gone the moment there is one.
    h += '<div class="chat-wrap" id="chatWrap">' +
      '<div class="chat-scroll" id="chatScroll">';
    if (!msgs.length) {
      h += '<div class="chat-welcome">' +
        '<span class="chat-mark">P</span>' +
        '<h3>What can Prism help you with?</h3>' +
        '<p>' + esc(p.model === 'prism' ? 'Smart-routed across your healthy providers with automatic failover. Nothing here is metered.' : 'Chatting directly with ' + playLabel + ' through your gateway.') + '</p>' +
        '<div class="chat-suggests">' + [
          ['Quick check', 'Say hello in one sentence.'],
          ['Model identity', 'What model are you?'],
          ['Coding test', 'Write a Python one-liner that reverses a string.'],
          ['Streaming test', 'Explain streaming vs non-streaming in one paragraph.']
        ].map(function (s) {
          return '<button type="button" class="chat-suggest-card" data-suggest="' + esc(s[1]) + '">' +
            '<strong>' + esc(s[0]) + '</strong><span>' + esc(s[1]) + '</span></button>';
        }).join('') + '</div>' +
        '</div>';
    }
    if (msgs.length) h += '<div class="chat-thread">';
    msgs.forEach(function (m, i) {
      var err = !!m.error;
      var body = err
        ? esc(m.content)
        : thinkingHtml(m, !!m.live) + '<div class="msg-answer md">' + mdHtml(m.content || '') + (m.live && m.content ? '<span class="stream-cursor" aria-hidden="true"></span>' : '') + '</div>';
      var footer = err ? traceHtml(m, false) : metaRowHtml(m);
      h += '<div class="msg ' + (m.role === 'user' ? 'user' : (err ? 'bot err' : 'bot')) + '">' +
        '<div class="msg-avatar">' + (m.role === 'user' ? 'You' : (err ? '!' : 'P')) + '</div>' +
        '<div class="msg-body"' + (m.role === 'assistant' && !err ? ' data-play-msg="' + i + '"' : '') + '><div class="msg-text">' + body + '</div>' +
        footer +
        '<div class="msg-tools">' +
        (err ? '' : '<button type="button" class="ghost tiny" data-copy-msg="' + i + '">Copy</button>') +
        '<button type="button" class="ghost tiny" data-del-msg="' + i + '" title="Remove this message">Delete</button>' +
        '</div></div></div>';
    });
    if (p.busy && !p.streaming) {
      h += '<div class="msg bot"><div class="msg-avatar">P</div>' +
        '<div class="msg-body"><div class="msg-text typing"><span></span><span></span><span></span></div></div></div>';
    }
    if (msgs.length) h += '</div>';
    h += '</div>' +
      '<button type="button" class="chat-pill" id="btnScrollBottom">' + svg('down', 13) +
      '<span data-pill-label>Latest</span></button></div>';

    // Floating pill composer dock. Enter sends, Shift+Enter adds a newline.
    h += '<div class="chat-composer-wrap">' +
      '<div class="chat-composer">' +
      '<textarea id="playPrompt" rows="1" placeholder="Message ' + esc(p.model === 'prism' ? 'Prism' : playLabel) + '…" autocomplete="off">' + esc(p.prompt) + '</textarea>' +
      '<button class="primary send" id="btnPlaySend" type="button"' + (p.busy ? ' disabled' : '') + ' aria-label="Send">' +
      (p.busy ? '…' : svg('send', 16)) + '</button></div>' +
      '<p class="chat-hint">Enter to send · Shift+Enter for new line · live failover traces shown under each reply</p>' +
      '</div>';
    h += '</div>';
    return h;
  }

  // The thread as the API wants it: a system turn when one was typed, then
  // every exchange in order. Assistant turns carry their own text only.
  function playPayload() {
    var p = state.play;
    var out = [];
    if (String(p.system || '').trim()) out.push({ role: 'system', content: String(p.system).trim() });
    (p.messages || []).forEach(function (m) {
      if (m.error) return; // a failed turn is not part of the conversation
      if (!String(m.content || '').trim()) return;
      out.push({ role: m.role, content: m.content });
    });
    return out;
  }

  // A reply's numbers, spelled out: what answered, how long it took, what it
  // burned and whether anything had to fail first. One dashed string was
  // unreadable ("23,339 ms · 663 in · 74 out · failover 8" says nothing about
  // which number is which), so each becomes its own labelled chip.
  function fmtMs(ms) {
    return ms >= 1000 ? (Math.round(ms / 100) / 10) + 's' : Math.round(ms) + 'ms';
  }
  function makeStats(pg, usage, ms, reasoningLen) {
    var d = (usage && usage.completion_tokens_details) || {};
    var rTok = d.reasoning_tokens != null ? d.reasoning_tokens
      : (usage && usage.reasoning_tokens != null ? usage.reasoning_tokens : null);
    if (rTok == null && reasoningLen) rTok = Math.max(1, Math.round(reasoningLen / 4));
    return {
      provider: pg && pg.provider, model: pg && pg.model,
      attempt: pg && pg.attempt, profile: pg && pg.profile,
      streamed: !!(pg && pg.streamed),
      attempts: (pg && Array.isArray(pg.attempts)) ? pg.attempts : [],
      ms: ms, ttft: pg && pg.ttft_ms != null ? pg.ttft_ms : null,
      inTok: usage && usage.prompt_tokens != null ? usage.prompt_tokens : null,
      outTok: usage && usage.completion_tokens != null ? usage.completion_tokens : null,
      reasonTok: rTok, estimated: (rTok != null && (d.reasoning_tokens == null && !(usage && usage.reasoning_tokens != null)))
    };
  }
  // ChatGPT / Claude-style collapsible thinking card: open with a pulsing dot
  // while reasoning tokens are arriving over SSE, then neatly collapsed once
  // the final answer begins.
  function thinkingHtml(m, isLive) {
    if (!m || !m.reasoning || !String(m.reasoning).trim()) return '';
    var activelyThinking = isLive && !String(m.content || '').trim();
    var label;
    if (activelyThinking) {
      label = '<span class="think-dot"></span><span>Thinking…</span>';
    } else if (m.thinkMs != null && m.thinkMs >= 100) {
      label = '<span>Thought for ' + esc(fmtMs(m.thinkMs)) + '</span>';
    } else {
      label = '<span>Reasoning</span>';
    }
    var tokMeta = (m.stats && m.stats.reasonTok > 0)
      ? '<span class="think-meta">' + (m.stats.estimated ? '≈ ' : '') + fmt(m.stats.reasonTok) + ' tok</span>'
      : '';
    return '<details class="msg-think' + (activelyThinking ? ' live' : '') + '"' + (activelyThinking ? ' open' : '') + '>' +
      '<summary>' + label + tokMeta + '</summary>' +
      '<div class="msg-think-body">' + esc(m.reasoning) + '</div></details>';
  }

  // Compact single-line meta bar under an assistant reply:
  //   kilo / upstage/solar-mini-4-5-free · 5.1s · TTFT 1.3s · 54→23 tok · 2 tries
  function statsHtml(s) {
    if (!s) return '';
    var chips = [];
    if (s.model || s.provider) chips.push('<span class="mc mc-model">' + esc([s.provider, s.model].filter(Boolean).join(' / ')) + '</span>');
    if (s.ms != null) chips.push('<span class="mc">' + esc(fmtMs(s.ms)) + '</span>');
    if (s.ttft != null) chips.push('<span class="mc">TTFT ' + esc(fmtMs(s.ttft)) + '</span>');
    if (s.inTok != null || s.outTok != null) chips.push('<span class="mc">' + esc((s.inTok != null ? fmt(s.inTok) : '?') + '→' + (s.outTok != null ? fmt(s.outTok) : '?') + ' tok') + '</span>');
    if (s.reasonTok > 0) chips.push('<span class="mc">' + (s.estimated ? '≈' : '') + fmt(s.reasonTok) + ' think</span>');
    if (s.attempt > 1) chips.push('<span class="mc mc-warn">' + s.attempt + ' tries</span>');
    return '<div class="msg-meta-bar">' + chips.join('<span class="mc-sep">·</span>') + '</div>';
  }

  // Failover attempts and raw SSE frames folded into one compact toggle.
  function traceHtml(m, won) {
    var att = (m && Array.isArray(m.attempts)) ? m.attempts : [];
    var sse = (m && Array.isArray(m.sse)) ? m.sse : [];
    if (!att.length && !sse.length) return '';
    var labelParts = [];
    if (att.length) labelParts.push(att.length + (att.length === 1 ? ' try' : ' tries'));
    if (sse.length) labelParts.push(sse.length + ' SSE');
    var attRows = att.length
      ? '<div class="trace-attempts">' + att.map(function (a, i) {
          var ok = won && i === att.length - 1;
          return '<div class="trace-row' + (ok ? ' ok' : ' fail') + '">' +
            '<span class="trace-dot"></span>' +
            '<span class="mono">' + esc(a.provider || '—') + '</span>' +
            '<span class="mono muted">' + esc(a.model || '—') + '</span>' +
            '<span class="trace-reason">' + esc(a.reason || (a.status ? 'HTTP ' + a.status : '—')) +
            (a.ms != null ? ' · ' + fmtMs(a.ms) : '') + (ok ? ' · ok' : '') + '</span></div>';
        }).join('') + '</div>'
      : '';
    var sseBlock = sse.length
      ? '<details class="trace-sse"><summary>Raw SSE (' + sse.length + ')</summary><pre>' + esc(sse.join('\n')) + '</pre></details>'
      : '';
    return '<details class="msg-trace"><summary>Trace · ' + esc(labelParts.join(' · ')) + '</summary>' + attRows + sseBlock + '</details>';
  }

  function metaRowHtml(m) {
    var st = statsHtml(m.stats);
    var tr = traceHtml(m, !m.error);
    if (!st && !tr) return '';
    return '<div class="msg-footer">' + st + tr + '</div>';
  }

  // Lightweight, XSS-safe Markdown renderer for assistant replies: fenced code
  // blocks (with language header + Copy button, including unclosed blocks mid-
  // stream), inline code, bold/italic, headings and clean paragraph breaks.
  function mdInline(raw) {
    var parts = String(raw || '').split(/(\\x60[^\\x60\\n]+\\x60)/g);
    return parts.map(function (seg) {
      if (seg.length >= 2 && seg.charAt(0) === '\\x60' && seg.charAt(seg.length - 1) === '\\x60') {
        return '<code class="md-inline">' + esc(seg.slice(1, -1)) + '</code>';
      }
      var s = esc(seg);
      s = s.replace(/\\*\\*([^*]+)\\*\\*/g, '<strong>$1</strong>');
      s = s.replace(/(^|[\\s(])\\*([^*\\n]+)\\*(?=[\\s).,!?:;]|$)/g, '$1<em>$2</em>');
      return s;
    }).join('');
  }
  function mdTextBlock(block) {
    if (!block) return '';
    var lines = block.replace(/^\\n+|\\n+$/g, '').split('\\n');
    var out = [];
    var i = 0;
    while (i < lines.length) {
      var line = lines[i];
      if (!line.trim()) { i++; continue; }
      var h = line.match(/^(#{1,3})\\s+(.*)$/);
      if (h) {
        var lvl = h[1].length + 2; // h3..h5 inside chat bubble
        out.push('<h' + lvl + ' class="md-h">' + mdInline(h[2]) + '</h' + lvl + '>');
        i++; continue;
      }
      if (/^\\s*[-*]\\s+/.test(line)) {
        var items = [];
        while (i < lines.length && /^\\s*[-*]\\s+/.test(lines[i])) {
          items.push('<li>' + mdInline(lines[i].replace(/^\\s*[-*]\\s+/, '')) + '</li>');
          i++;
        }
        out.push('<ul class="md-list">' + items.join('') + '</ul>');
        continue;
      }
      var para = [];
      while (i < lines.length && lines[i].trim() && !/^(#{1,3})\\s+/.test(lines[i]) && !/^\\s*[-*]\\s+/.test(lines[i])) {
        para.push(mdInline(lines[i]));
        i++;
      }
      out.push('<p class="md-p">' + para.join('<br>') + '</p>');
    }
    return out.join('');
  }
  function mdHtml(text) {
    var src = String(text || '');
    if (!src) return '';
    // Split out fenced code blocks; also supports a trailing unclosed fence while streaming.
    var re = /\\x60\\x60\\x60([a-zA-Z0-9_+-]*)[ \\t]*\\r?\\n([\\s\\S]*?)(?:\\x60\\x60\\x60|$)/g;
    var out = [], last = 0, m;
    while ((m = re.exec(src)) !== null) {
      if (m.index > last) out.push(mdTextBlock(src.slice(last, m.index)));
      var lang = m[1] || 'code';
      var code = m[2].replace(/\\r?\\n$/, '');
      out.push(
        '<div class="md-code">' +
        '<div class="md-code-head"><span class="md-lang">' + esc(lang) + '</span>' +
        '<button type="button" class="md-copy" data-copy-code="1">Copy</button></div>' +
        '<pre><code>' + esc(code) + '</code></pre></div>'
      );
      last = re.lastIndex;
    }
    if (last < src.length) out.push(mdTextBlock(src.slice(last)));
    return out.join('');
  }

  // While a streamed answer is arriving, repaint just its bubble in place --
  // a full render per token would rebuild the composer around the typist.
  function paintMsg(idx, m) {
    var bodyEl = document.querySelector('[data-play-msg="' + idx + '"]');
    if (!bodyEl) { render(); return; }
    var textEl = bodyEl.querySelector('.msg-text');
    if (textEl) {
      textEl.innerHTML = thinkingHtml(m, !!m.live) +
        '<div class="msg-answer md">' + mdHtml(m.content || '') + (m.live && m.content ? '<span class="stream-cursor" aria-hidden="true"></span>' : '') + '</div>';
    }
    var oldFoot = bodyEl.querySelector('.msg-footer');
    var footHtml = metaRowHtml(m);
    if (oldFoot) {
      if (footHtml) oldFoot.outerHTML = footHtml;
      else oldFoot.remove();
    } else if (footHtml) {
      var tools = bodyEl.querySelector('.msg-tools');
      if (tools) tools.insertAdjacentHTML('beforebegin', footHtml);
      else bodyEl.insertAdjacentHTML('beforeend', footHtml);
    }
  }

  function playSend() {
    var p = state.play;
    var promptEl = document.getElementById('playPrompt');
    var maxEl = document.getElementById('playMax');
    var tempEl = document.getElementById('playTemp');
    var sysEl = document.getElementById('playSystem');
    var reasonEl = document.getElementById('playReasoning');
    if (reasonEl) p.reasoningEffort = reasonEl.value;
    if (promptEl) p.prompt = promptEl.value;
    if (maxEl) p.maxTokens = maxEl.value || p.maxTokens;
    if (tempEl) p.temperature = tempEl.value;
    if (sysEl) p.system = sysEl.value;
    var text = String(p.prompt || '').trim();
    if (!text) { toast('Type a message first', true); return; }
    if (p.busy) return;

    // The optimistic user turn: waiting for the server to echo your own
    // message back is how a chat feels broken.
    p.messages = (p.messages || []).concat([{ role: 'user', content: text }]);
    p.prompt = '';
    p.busy = true;
    var sent = playPayload();
    var model = p.model;
    render();
    scrollChat();
    var startedAt = Date.now();
    function playStats(pg, usage, reasoningLen, ms, streamed) {
      var st = makeStats(pg, usage, ms != null ? ms : Date.now() - startedAt, reasoningLen);
      if (streamed) st.streamed = true;
      return st;
    }
    // Stick to the bottom only if the reader was there. A reply landing
    // while they are reading history must not yank the thread away — the
    // pill counts it instead.
    function afterMsg() {
      p.busy = false; p.streaming = false;
      render();
      if (p.atBottom !== false) scrollChat();
      else { p.unseen = (p.unseen || 0) + 1; syncChatPill(); }
    }
    function finishJson(r) {
      if (r.ok) {
        p.messages.push({
          role: 'assistant', content: String(r.text || '').trim() || '(the model returned an empty answer)',
          reasoning: typeof r.reasoning === 'string' ? r.reasoning : '',
          attempts: Array.isArray(r.attempts) ? r.attempts : [],
          stats: makeStats(
            { provider: r.provider, model: r.model, attempt: r.attempt, profile: r.profile, ttft_ms: r.ttft_ms,
              attempts: Array.isArray(r.attempts) ? r.attempts : [] },
            r.usage, r.ms, typeof r.reasoning === 'string' ? r.reasoning.length : 0)
        });
      } else {
        p.messages.push({ role: 'assistant', error: true, content: r.error || 'the request failed', attempts: r.attempts || [] });
      }
      afterMsg();
    }
    fetch('/panel/api/playground', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        model: model, messages: sent,
        max_tokens: Number(p.maxTokens) || 1024,
        reasoning_effort: p.reasoningEffort || null,
        temperature: String(p.temperature || '').trim() === '' ? null : Number(p.temperature)
      })
    })
      .then(function (res) {
        var ct = res.headers.get('content-type') || '';
        if (ct.indexOf('event-stream') === -1 || !res.body) {
          return res.json().then(finishJson).catch(function (e) { finishJson({ ok: false, error: e.message }); });
        }
        // Streamed: an assistant bubble goes up now and tokens paint into it
        // as they land — the answer starts in a second instead of arriving
        // whole at the end of a slow generation.
        var msg = { role: 'assistant', content: '', reasoning: '', stats: null, live: true, thinkStart: null, thinkMs: null };
        p.messages.push(msg);
        var idx = p.messages.length - 1;
        p.streaming = true;
        render();
        scrollChat();
        paintMsg(idx, msg);
        var reader = res.body.getReader();
        var dec = new TextDecoder();
        var buf = '', pg = null, usage = null, lastPaint = 0;
        // The same frames the browser received, kept for the Trace -> Raw SSE fold.
        var sseLog = [];
        msg.sse = sseLog;
        msg.streamed = true;
        function pump() {
          return reader.read().then(function (r) {
            if (r.done) {
              msg.live = false;
              if (msg.thinkStart != null && msg.thinkMs == null) msg.thinkMs = Date.now() - msg.thinkStart;
              msg.content = String(msg.content || '').trim() || '(the model returned an empty answer)';
              msg.stats = playStats(pg, usage, (msg.reasoning || '').length, null, true);
              afterMsg();
              return;
            }
            buf += dec.decode(r.value, { stream: true });
            var lines = buf.split('\n');
            buf = lines.pop();
            lines.forEach(function (line) {
              line = line.trim();
              if (line.indexOf('data:') !== 0) return;
              var data = line.slice(5).trim();
              if (!data || data === '[DONE]') return;
              var j;
              try { j = JSON.parse(data); } catch (e) { return; }
              if (sseLog.length < 200) sseLog.push(data.length > 400 ? data.slice(0, 400) + '…' : data);
              if (j.playground) {
                pg = j.playground;
                if (Array.isArray(pg.attempts) && pg.attempts.length) msg.attempts = pg.attempts;
                return;
              }
              if (j.usage) usage = j.usage;
              var d = j.choices && j.choices[0] && j.choices[0].delta;
              if (!d) return;
              var rt = d.reasoning_content || d.reasoning || '';
              if (rt) {
                if (msg.thinkStart == null) msg.thinkStart = Date.now();
                msg.reasoning = (msg.reasoning || '') + rt;
              }
              if (d.content) {
                if (msg.thinkStart != null && msg.thinkMs == null) msg.thinkMs = Date.now() - msg.thinkStart;
                msg.content += d.content;
              }
            });
            var now = Date.now();
            if (now - lastPaint > 90) {
              lastPaint = now;
              msg.stats = playStats(pg, usage, (msg.reasoning || '').length, null, true);
              paintMsg(idx, msg);
              if (p.atBottom !== false) scrollChat();
            }
            return pump();
          });
        }
        return pump().catch(function (e) {
          msg.error = true;
          msg.content = e.message;
          afterMsg();
        });
      })
      .catch(function (e) {
        afterMsg();
        p.messages.push({ role: 'assistant', error: true, content: e.message, attempts: [] });
        render();
      });
  }

  // A one-line box that grows with what is typed, up to a limit: a composer at
  // a fixed height either hides the fourth line or wastes the screen.
  function autoGrow(el) {
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = Math.min(200, Math.max(44, el.scrollHeight)) + 'px';
  }

  function scrollChat(instant) {
    var el = document.getElementById('chatScroll');
    if (!el) return;
    if (instant) { el.style.scrollBehavior = 'auto'; el.scrollTop = el.scrollHeight; el.style.scrollBehavior = ''; }
    else el.scrollTop = el.scrollHeight;
    state.play.atBottom = true;
    state.play.unseen = 0;
    syncChatPill();
  }

  // The ↓ pill and the stick-to-bottom memory, in one place. atBottom is
  // measured from the live scroller (within 80px of the end counts as there),
  // so a background re-render can neither lose the reader's place nor steal
  // it: render() restores the exact offset, this only reports it.
  function syncChatPill() {
    var sc = document.getElementById('chatScroll');
    var wrap = document.getElementById('chatWrap');
    if (!sc || !wrap) return;
    var remaining = sc.scrollHeight - sc.scrollTop - sc.clientHeight;
    var atBottom = remaining <= 80;
    state.play.atBottom = atBottom;
    if (atBottom) state.play.unseen = 0;
    var hasMsgs = !!(state.play.messages || []).length;
    wrap.classList.toggle('show-pill', !atBottom && hasMsgs);
    var label = wrap.querySelector('[data-pill-label]');
    if (label) label.textContent = state.play.unseen ? (state.play.unseen + ' new') : 'Latest';
  }

  function playNew(keepModel) {
    var prev = state.play;
    state.play = {
      model: keepModel ? prev.model : 'prism', prompt: '', system: '',
      maxTokens: prev.maxTokens, temperature: prev.temperature,
      busy: false, showOpts: prev.showOpts, messages: [], atBottom: true, unseen: 0,
      reasoningEffort: prev.reasoningEffort || '', pickerOpen: false, pickerQuery: '', pickerFocus: false
    };
    render();
  }

  /* ================= users ================= */

  // The customer side: who has an account, what plan they are on, and what they
  // have spent in the last 24 hours. A key with no owner never appears here --
  // the operator's own keys are not metered against anybody's plan.
  function viewUsers(d) {
    var users = d.users || [];
    var access = d.access || {};
    var active = users.filter(function (u) { return u.usage && u.usage.requests > 0; }).length;
    var paid = users.filter(function (u) { return u.plan === 'pro'; }).length;
    var caps = (access.caps || []).filter(function (c) { return c.enabled; });
    var total = d.users_total || users.length;

    var h = pageHead('Users',
      'Accounts that signed up for API keys and their usage.',
      '<div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;justify-content:flex-end">' +
      '<span class="eyebrow">' + fmt(total) + ' account' + (total === 1 ? '' : 's') + (total > users.length ? ' · newest ' + users.length + ' shown' : '') + '</span>' +
      '<a class="button secondary" href="/" target="_blank" rel="noopener">Open site</a></div>');

    h += '<div class="body">';

    h += '<div class="panel"><div class="panel-head"><h3>Access</h3><span class="eyebrow">' +
      (access.public_signup === '1' ? 'signups open' : 'signups closed') + '</span></div><div class="rows">' +
      kv('Accounts', fmt(total)) +
      kv('Requests in the last 24h', fmt(active) + ' account' + (active === 1 ? '' : 's') + ' with usage') +
      kv('On Pro', fmt(paid) + (paid ? ' of ' + fmt(total) : '')) +
      kv('Signups', access.public_signup === '1'
        ? 'open — ' + esc(d.site ? d.site.origin : '') + '/signup issues a key to anyone who asks'
        : 'closed — keys are issued from Connect only') +
      kv('Token caps', caps.length
        ? caps.map(function (c) { return fmtTokens(c.limit) + ' / ' + esc(c.label); }).join(' · ') + ' — every account, whatever its plan'
        : 'all lifted — no account-wide ceiling is being enforced') +
      kv('Payments', access.paystack_configured
        ? 'Paystack configured · ' + esc(access.pro_currency) + ' ' + fmt(access.pro_price_minor) + ' minor units per ' + fmt(access.pro_days) + ' days'
        : 'not configured — Pro is granted by hand below') +
      '</div><div class="panel-pad" style="border-top:1px solid var(--hairline)">' +
      '<div class="row-form"><a class="button secondary" href="/signup" target="_blank" rel="noopener">Open signup</a>' +
      '<a class="button secondary" href="/pricing" target="_blank" rel="noopener">Open pricing</a></div>' +
      '<p class="hint tight">The pricing page renders from the same numbers the quota engine enforces, so it cannot advertise something the gateway does not do.</p></div></div>';

    h += '<div class="panel"><div class="panel-head"><h3>Accounts</h3><span class="eyebrow">24h usage</span></div>';
    if (!users.length) {
      h += '<div class="panel-pad">' + empty('No accounts yet',
        access.public_signup === '1'
          ? 'Share the site URL — a signup shows up here immediately, with its first key already issued.'
          : 'Signups are closed. Issue a key on Connect for someone you trust.') + '</div>';
    } else {
      h += '<div class="rows"><div class="row-head" style="grid-template-columns:1.5fr 100px 80px 90px 60px 1.5fr">' +
        '<span class="eyebrow">Account</span><span class="eyebrow">Plan</span><span class="eyebrow">Requests</span>' +
        '<span class="eyebrow">Tokens</span><span class="eyebrow">Keys</span><span class="eyebrow">Actions</span></div>';
      users.forEach(function (u) {
        var pro = u.plan === 'pro';
        var blocked = u.status !== 'active';
        var actions = '<div style="display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end">' +
          (blocked
            ? '<button class="secondary" data-user-status="active" data-user="' + esc(u.id) + '">Unblock</button>'
            : '<button class="secondary" data-user-status="blocked" data-user="' + esc(u.id) + '">Block</button>') +
          '<button class="secondary" data-user-plan="' + esc(u.id) + '" data-days="' + fmt(access.pro_days || 30) + '">' + (pro ? 'Extend' : 'Pro') + '</button>' +
          (pro ? '<button class="secondary" data-user-free="' + esc(u.id) + '">Free</button>' : '') +
          '<button class="secondary" data-user-keys="' + esc(u.id) + '">New key</button>' +
          '<button class="secondary" data-user-credits="' + esc(u.id) + '">Credits</button>' +
          '<button class="secondary" data-user-revoke="' + esc(u.id) + '">Revoke keys</button>' +
          '</div>';
        h += '<div class="row" style="grid-template-columns:1.5fr 100px 80px 90px 60px 1.5fr">' +
          '<span data-label="Account"><span class="mono">' + esc(u.email) + '</span>' +
          (u.name ? ' <span class="faint">' + esc(u.name) + '</span>' : '') +
          (blocked ? ' <span class="state-pill down" style="margin-left:6px">BLOCKED</span>' : '') +
          '<div class="faint" style="font-size:12px">joined ' + esc(relTime(u.created_at)) +
          (u.last_login_at ? ' · last seen ' + esc(relTime(u.last_login_at)) : '') + '</div></span>' +
          '<span data-label="Plan"><span class="chip' + (pro ? '' : ' off') + '">' + (pro ? 'pro' : 'free') + '</span>' +
          (pro && u.plan_expires_at ? '<div class="faint" style="font-size:12px">until ' + esc(new Date(u.plan_expires_at).toLocaleDateString()) + '</div>' : '') +
          '<div class="faint" style="font-size:12px">' + fmt(u.credits ? u.credits.available : 0) + ' credits' +
          (u.credits && u.credits.held ? ' · ' + fmt(u.credits.held) + ' held' : '') +
          (u.credits && u.credits.overdraft ? ' · ' + fmt(u.credits.overdraft) + ' owed' : '') + '</div></span>' +
          '<span class="mono muted" data-label="Requests">' + fmt(u.usage ? u.usage.requests : 0) + '</span>' +
          '<span class="mono muted" data-label="Tokens">' + fmtTokens(u.usage ? u.usage.tokens : 0) + '</span>' +
          '<span class="mono muted" data-label="Keys">' + fmt(u.keys || 0) + '</span>' +
          '<span data-label="Actions">' + actions + '</span></div>';
      });
      h += '</div>';
    }
    h += '</div></div>';
    return h;
  }

  /* ================= settings ================= */

  // One page per concern instead of one long scroll: the Behaviour table alone
  // is a screen and a half, and the fields an admin actually edits were
  // somewhere beneath it. Everything here reads from the same /panel/api/state
  // payload the rest of the panel renders.
  function viewSettings(d) {
    var b = d.behavior || {};
    var h = pageHead('Settings', 'Prism mode, catalog auto-sync, privacy, and admin password.');
    h += '<div class="body">';

    var st = state.settingsTab || 'general';
    var tabs = [['general', 'General'], ['access', 'Access'], ['behaviour', 'Behaviour'], ['capacity', 'Capacity'], ['maintenance', 'Maintenance']];
    h += '<div class="toolbar" style="margin-bottom:14px">' + tabs.map(function (t) {
      return '<button class="filter" data-settingstab="' + t[0] + '" aria-pressed="' + (st === t[0]) + '">' + t[1] + '</button>';
    }).join('') + '</div>';

    if (st === 'general') {
      var cat = d.catalog || {};
      h += '<div class="panel"><div class="panel-head"><h3>Catalog</h3><span class="eyebrow">providers &amp; models reference</span></div><div class="panel-pad" style="padding-top:0">' +
        '<div class="row-form"><label class="field" style="flex:1;min-width:280px">Catalog URL<input id="catalogUrl" value="' + esc(cat.url || 'https://tiermux.cv/providers') + '" placeholder="https://tiermux.cv/providers"></label>' +
        '<button class="primary" id="btnSyncCatalog">Sync now</button></div>' +
        '<p class="hint tight">' + esc(cat.providers || 0) + ' providers · ' + esc(cat.models || 0) + ' models · ' + (cat.synced_at ? 'synced ' + esc(cat.synced_at) : 'bundled snapshot') + '.</p>' +
        '<div class="row-form" style="margin-top:12px"><label class="field" style="max-width:320px">Auto-sync<select id="catalogAutoSync">' +
        [['off', 'Off — only when I press Sync now'], ['6', 'Every 6 hours (default)'], ['12', 'Every 12 hours'], ['24', 'Every 24 hours']].map(function (o) {
          return '<option value="' + o[0] + '"' + (String(cat.auto_sync_hours || '6') === o[0] ? ' selected' : '') + '>' + esc(o[1]) + '</option>';
        }).join('') + '</select></label></div>' +
        '<p class="hint tight">' + (cat.last_auto_sync ? 'Last automatic check: ' + esc(cat.last_auto_sync) + '.' : 'No automatic check yet.') +
        (cat.auto_sync_error ? ' <span style="color:var(--warn)">Last check failed: ' + esc(cat.auto_sync_error) + '</span>' : '') + '</p>' +
        '<p class="hint tight">Sync fetches the <strong>full provider and model list</strong> from this URL, stores the snapshot in this deployment and uses it for the provider presets and the price/context reference. Saving routing only saves the URL and schedule; the fetch happens on <strong>Sync now</strong> or at the next scheduled check. A failed check keeps the current snapshot and tries again at the next one. Blank URL resets to the TierMux catalog.</p>' +
        '<p class="hint tight">New models and providers found upstream join the picker and the price/context reference automatically; new spellings of models you already serve join their failover chains. Nothing here adds a service or changes what your keys may call — that is still done under <strong>Services</strong>.</p></div></div>';

      h += '<div class="panel"><div class="panel-head"><h3>Services &amp; models</h3><span class="eyebrow">yours · stored here</span></div><div class="rows">' +
        kv('Services · models', d.config ? esc(d.config.provider_count) + ' · ' + fmt(d.config.model_count) : '—') +
        '</div><div class="panel-pad" style="border-top:1px solid var(--hairline)">' +
        '<div class="row-form"><a class="button secondary" href="/panel/api/export" download="tiermux-gateway-backup.json">Export everything</a></div>' +
        '<p class="hint tight">This gateway ships <strong>empty</strong>. Every service and model in it was added here, under <strong>Services</strong> and <strong>Models</strong>, and is stored in this deployment\'s database.</p></div></div>';

      h += '<div class="panel"><div class="panel-head"><h3>Routing</h3></div><div class="panel-pad" style="padding-top:0">' +
        '<div class="row-form">' +
        '<label class="field">Hedge after (ms)<input id="hedgeAfterMs" value="' + esc(d.settings.hedge_after_ms || '') + '" placeholder="auto" inputmode="numeric"></label>' +
        '<label class="field">Key rotation<select id="keyRotation">' +
        '<option value="round_robin"' + (d.settings.key_rotation !== 'least_used' && d.settings.key_rotation !== 'shuffle' ? ' selected' : '') + '>round robin</option>' +
        '<option value="least_used"' + (d.settings.key_rotation === 'least_used' ? ' selected' : '') + '>least used first</option>' +
        '<option value="shuffle"' + (d.settings.key_rotation === 'shuffle' ? ' selected' : '') + '>shuffle</option>' +
        '</select></label></div>' +
        '<label style="display:flex;align-items:center;gap:9px;font-size:13.5px;margin-top:14px">' +
        '<input type="checkbox" id="ownModelsOnly" style="width:auto"' + (d.settings.own_models_only ? ' checked' : '') + '> Own models only</label>' +
        '<label style="display:flex;align-items:center;gap:9px;font-size:13.5px;margin-top:8px">' +
        '<input type="checkbox" id="hideUpstream" style="width:auto"' + (d.settings.hide_upstream ? ' checked' : '') + '> Hide upstream names from customers</label>' +
        '<label style="display:flex;align-items:center;gap:9px;font-size:13.5px;margin-top:8px">' +
        '<input type="checkbox" id="prismOwnOnly" style="width:auto"' + (d.settings.prism_own_only ? ' checked' : '') + '> Prism serves My models only</label>' +
        '<div class="row-form" style="margin-top:14px"><button class="primary" id="btnSaveSettings">Save routing</button></div>' +
        '<p class="hint tight"><strong>Own models only</strong> makes <code class="inline">/v1/models</code> list just <code class="inline">auto</code> and your aliases — the names you chose — and hide the catalog rows beneath them. A client\'s picker then shows only your models. What a client may ask for is unchanged: a hidden catalog model still serves when named.</p>' +
        '<p class="hint tight"><strong>Prism serves My models only</strong> removes the catalog safety net from <code class="inline">prism</code>: every prism request resolves through the band tags under <strong>My models</strong>, and when no tagged model can answer right now the request fails with a 404 instead of being served by a catalog model you never mapped.</p>' +
        '<p class="hint tight"><strong>Hide upstream names from customers</strong> keeps the upstream to yourself: the answer, the headers, the model list and every streamed chunk carry the model name the caller asked for, and no provider, no real model id and no hop count. The request log, the Activity tab and the health table still record the pair that answered — for you.</p>' +
        '<p class="hint tight">When the first service has been silent this long, the next one is asked in parallel and whichever answers first is served; the other is cancelled. Empty adapts to each pair (3× its usual time to first byte, 1.5–8 s, 4 s when unknown); <code class="inline">0</code> switches hedging off.</p>' +
        '<p class="hint tight"><strong>Key rotation</strong> decides which of a service\'s keys takes the next request. Round robin walks the pool in order. <strong>Least used first</strong> hands each request to the key that has spent the smallest share of its day. <strong>Shuffle</strong> picks a random live key each time, so no caller is tied to one account.</p></div></div>';
    }

    if (st === 'access') {
      var a = d.access || {};
      var webhook = (d.site ? d.site.origin : location.origin) + '/billing/webhook';

      h += '<div class="panel"><div class="panel-head"><h3>The site</h3><span class="eyebrow">what a visitor sees</span></div><div class="panel-pad" style="padding-top:0">' +
        '<div class="row-form" style="flex-direction:column;align-items:stretch;gap:12px">' +
        '<label class="field" style="flex:0 0 auto;max-width:420px">Site name<input id="siteName" value="' + esc(a.site_name || '') + '" placeholder="TierMux Gateway"></label>' +
        '<label style="display:flex;align-items:center;gap:9px;font-size:13.5px;color:var(--text);flex:0 0 auto">' +
        '<input type="checkbox" id="publicSignup" style="width:auto;flex:0 0 auto"' + (a.public_signup === '1' ? ' checked' : '') + '> Public signups — anyone with the URL can create an account' +
        '</label>' +
        '<label style="display:flex;align-items:center;gap:9px;font-size:13.5px;color:var(--text);flex:0 0 auto">' +
        '<input type="checkbox" id="hostedMode" style="width:auto;flex:0 0 auto"' + (a.hosted_mode === '1' ? ' checked' : '') + '> Hosted service mode — customers see one model, <code class="inline">prism</code>' +
        '</label>' +
        '</div>' +
        '<p class="hint tight">Hosted mode is never turned on by an upgrade: an existing install keeps its setting until you tick it. A fresh hosted deployment usually wants it on together with public signups and hidden upstream names.</p></div></div>';

      h += '<div class="panel"><div class="panel-head"><h3>Free plan</h3><span class="eyebrow">rolling 24 hours</span></div><div class="panel-pad" style="padding-top:0">' +
        '<div class="row-form">' +
        numField('freeRequests', 'Requests per 24h', a.free_requests_per_day) +
        numField('freeTokens', 'Tokens per 24h', a.free_tokens_per_day) +
        numField('burstRpm', 'Burst per IP / min', a.burst_rpm) +
        '</div><div class="row-form">' +
        numField('maxInput', 'Max input tokens', a.max_input_tokens) +
        numField('maxOutput', 'Max output tokens', a.max_output_tokens) +
        numField('keysPerAccount', 'Keys per account', a.keys_per_account) +
        '</div>' +
        '<p class="hint tight">A rolling window, not a calendar day: capacity comes back an hour at a time. The token budget is prompt and completion together, summed across every key on the account. The output ceiling applies whether or not the caller sets <code class="inline">max_tokens</code>.</p></div></div>';

      // Account-level token caps: four windows, each with its own switch.
      // This is the panel surface for the one number an operator is most often
      // asked to change ("how much may one account spend"), and it is here --
      // not buried in a plan -- because a cap applies to every account, free or
      // Pro, and is lifted by unticking the window rather than setting it to 0.
      var caps = a.caps || [];
      h += '<div class="panel"><div class="panel-head"><h3>Token caps</h3><span class="eyebrow">per account · 5h / daily / weekly / monthly</span></div><div class="panel-pad" style="padding-top:0">';
      h += '<div class="capgrid">' + caps.map(function (c) {
        return '<div class="capcell' + (c.enabled ? '' : ' off') + '">' +
          '<label class="caprow">' +
          '<input type="checkbox" class="captoggle" id="capOn_' + esc(c.key) + '" data-cap="' + esc(c.key) + '" style="width:auto"' + (c.on ? ' checked' : '') + '>' +
          '<span class="capname">' + esc(c.label) + '</span>' +
          '</label>' +
          '<label class="field" style="margin:0">Tokens<input id="capTok_' + esc(c.key) + '" value="' + esc(c.limit || '') + '" inputmode="numeric" placeholder="0 = no cap">' +
          '<span class="capnow">' + (c.enabled ? 'on · ' + fmtTokens(c.limit) + ' per account' : 'lifted — not enforced') + '</span></label>' +
          '</div>';
      }).join('') + '</div>';
      h += '<p class="hint tight" style="margin-top:12px"><strong>These are account caps, not plan budgets.</strong> Every account is measured against them whatever its plan, summed over every key it holds, and the request is refused with a <code class="inline">429</code> naming the window that ran out. Untick a window and it is <strong>lifted</strong>: it stops being enforced, counted or shown on the account page — the number you typed is kept, so ticking it again restores it. A window switched on with <code class="inline">0</code> caps nothing. All four are rolling windows ending now, so capacity returns an hour at a time rather than at midnight.</p></div>';
      h += '</div>';

      h += '<div class="panel"><div class="panel-head"><h3>Pro plan</h3><span class="eyebrow">prepaid, no renewal</span></div><div class="panel-pad" style="padding-top:0">' +
        '<div class="row-form">' +
        numField('proPrice', 'Price (minor units)', a.pro_price_minor, '900 = $9.00') +
        '<label class="field">Currency<select id="proCurrency">' +
        ['USD', 'NGN', 'KES', 'GHS', 'ZAR', 'EUR', 'GBP'].map(function (c) {
          return '<option value="' + c + '"' + ((a.pro_currency || 'USD').toUpperCase() === c ? ' selected' : '') + '>' + c + '</option>';
        }).join('') + '</select></label>' +
        numField('proDays', 'Days per payment', a.pro_days) +
        numField('proTokens', 'Tokens per window', a.pro_tokens) +
        '</div>' +
        '<p class="hint tight">Price is in the smallest unit of the currency — 900 is $9.00, 500000 is ₦5,000. A further payment extends from whatever is left rather than restarting it. Pro has no daily request quota; the token figure is the fair-use ceiling over the whole window.</p></div></div>';

      h += '<div class="panel"><div class="panel-head"><h3>Payments</h3><span class="eyebrow">' +
        (a.paystack_configured ? 'configured' : 'not configured') + '</span></div><div class="panel-pad" style="padding-top:0">' +
        '<div class="row-form">' +
        '<label class="field" style="min-width:280px">Paystack secret key<input id="paystackSecret" type="password" autocomplete="off" placeholder="' +
        (a.paystack_configured ? 'configured — leave blank to keep it' : 'sk_live_… or sk_test_…') + '"></label>' +
        '</div>' +
        '<div class="row-form" style="margin-top:6px"><span class="eyebrow" style="align-self:center">Webhook URL</span>' +
        '<code class="inline" style="flex:1;min-width:260px;word-break:break-all">' + esc(webhook) + '</code>' +
        '<button class="secondary" type="button" data-copy="' + esc(webhook) + '">Copy</button></div>' +
        '<p class="hint tight">Add that URL in the Paystack dashboard under Settings → API Keys &amp; Webhooks, then paste the secret key here and save. A plan is only extended by a payment the provider confirms.</p>' +
        (a.paystack_configured ? '<div class="row-form" style="margin-top:6px"><button class="danger" type="button" data-clear-paystack="1">Remove payment configuration</button></div>' : '') +
        '</div></div>';

      h += '<div class="panel"><div class="panel-pad"><div class="row-form">' +
        '<button class="primary" id="btnSaveAccess">Save access settings</button></div>' +
        '<p class="hint tight">Changing a limit takes effect on the next request. Nothing here rewrites history: usage already recorded stays recorded.</p></div></div>';
    }

    if (st === 'behaviour') {
      h += '<div class="panel"><div class="panel-head"><h3>Behaviour</h3><span class="eyebrow">read-only</span></div><div class="rows">' +
        kv('Services tried per request', b.max_attempts + ' for a catalog model, ' + (b.max_attempts_auto || 8) + ' for <code class="inline">auto</code> and for your own mapped names — the list is spread across services rather than taking one service\'s best models in a row, so the budget cannot be spent on a single account') +
        kv('A service that refuses our credential (401/402) is', 'dropped for the rest of that request once its key pool is spent') +
        kv('New attempts stop being started after', (b.chain_deadline_seconds || 120) + 's on a streaming request, ' + Math.round((b.chain_deadline_non_stream_seconds || 600) / 60) + ' min otherwise') +
        kv('A silent service is hedged after', (b.hedge_after_ms === '0' ? 'never (switched off in Routing)' : b.hedge_after_ms ? b.hedge_after_ms + ' ms (pinned)' : (b.hedge_factor || 3) + '× its observed time to first byte, ' + ((b.hedge_min_ms || 1500) / 1000) + '–' + ((b.hedge_max_ms || 8000) / 1000) + ' s; ' + ((b.hedge_default_ms || 4000) / 1000) + ' s for a pair never seen') + ' — the next service runs in parallel and the loser is cancelled') +
        kv('Hedges are rationed to', 'at most ' + Math.round((b.hedge_budget_ratio || 0.1) * 100) + '% of a minute\'s requests (never fewer than ' + (b.hedge_budget_floor || 2) + '), and only onto a service with at least ' + Math.round((b.hedge_min_headroom || 0.25) * 100) + '% of its rpm/rpd budget unspent') +
        kv('Settings, key pools and API keys are cached in memory for', (b.hot_cache_seconds || 10) + 's per isolate, so a request costs no storage read; a change made here is immediate in this isolate') +
        kv('Consecutive failures before a circuit opens', b.fail_threshold) +
        kv('Circuit stays open for', b.circuit_open_seconds + 's, doubling on each re-open up to ' + Math.round((b.circuit_open_max_seconds || 1800) / 60) + ' min') +
        kv('Half-open probes', 'one at a time, ' + (b.probe_seconds || 30) + 's each') +
        kv('A model that 5xxes, times out or 404s on a healthy service is', 'paused ' + Math.round((b.model_open_seconds || 300) / 60) + ' min, doubling on each repeat pause up to ' + Math.round((b.model_open_max_seconds || 3600) / 60) + ' min') +
        kv('A model paused twice over is', 're-asked in the background (up to ' + (b.sidelined_rechecks_per_run || 5) + ' per probe) just before its pause expires') +
        kv('A model that fails a tool round-trip is demoted for', Math.round(((b.tool_demotion_seconds || 600) / 60)) + ' min — for that model only') +
        kv('A key that hits 429 is parked for', b.key_cooldown_seconds + 's, or as long as the service\'s Retry-After says; until midnight UTC on a daily-quota message') +
        kv('A key the service rejects (401/403) is', 'parked ' + Math.round((b.bad_key_park_seconds || 900) / 60) + ' min, and after ' + (b.bad_key_disable_after || 2) + ' rejections switched off — it is rechecked in the background on a backoff of ' + ((b.bad_key_recheck_hours || [1, 2, 4, 8, 16, 24]).join(', ')) + ' hours') +
        kv('Health state is saved every', (b.state_flush_seconds || 30) + 's, and restored on cold start') +
        kv('Identical requests de-duplicated within', b.dedup_ttl_seconds + 's') +
        kv('Services and models', 'stored in this deployment, added by you — never fetched') +
        '</div><div class="panel-pad" style="border-top:1px solid var(--hairline)"><p class="hint">Read from the running code, so this panel and the gateway cannot quietly disagree about what it does.</p></div></div>';
    }

    if (st === 'capacity') {
      var cap = d.capacity || { rows: [], free_pool: {}, paid: {}, alerts: [] };
      var fp = cap.free_pool || {};
      var pd = cap.paid || {};
      var alerts = cap.alerts || [];
      var label = {
        zero_free_band: 'No free capacity in a band',
        unpriced_paid: 'Paid models with no price (never charged)',
        parked_keys: 'Parked keys',
        paid_disabled: 'Paid reserve is off (cap 0)',
        paid_cap_reached: 'Paid cap reached today',
        free_reserve_exhausted: 'Free reserve exhausted',
        learned_mismatch: 'Learned limit differs from declared'
      };
      h += '<div class="panel"><div class="panel-head"><h3>Capacity</h3><span class="eyebrow">today, UTC</span></div><div class="rows">' +
        kv('Free pool', fmt(fp.used || 0) + ' used of ' + fmt(fp.capacity || 0) + ' (reserve ' + fmt(fp.reserve_pct || 0) + '% = ' + fmt(fp.withheld || 0) + ' withheld from Free)') +
        kv('Paid reserve', pd.cap && pd.cap !== '0'
          ? '$' + Number(pd.spent_usd || 0).toFixed(4) + ' spent + $' + Number(pd.reserved_usd || 0).toFixed(4) + ' held, cap $' + esc(pd.cap)
          : 'off — set a daily cap under Access') +
        kv('Alerts', alerts.length ? alerts.map(function (a) { return '<span class="chip off">' + esc(label[a.kind] || a.kind) + '</span>'; }).join(' ') : 'none') +
        '</div><div class="panel-pad" style="border-top:1px solid var(--hairline)"><p class="hint tight">Free/paid is per model, from its price and variant, not the service preset. Learned limits come from upstream rate-limit headers and reset times, persisted so a restart does not forget them. The Free reserve keeps part of the pool for Pro and you.</p></div></div>';

      h += '<div class="panel"><div class="panel-head"><h3>Per model</h3><span class="eyebrow">' + fmt((cap.rows || []).length) + ' pairs</span></div>';
      if (!(cap.rows || []).length) h += '<div class="panel-pad">' + empty('Nothing in the catalog yet', 'Add a service under Services.') + '</div>';
      else {
        h += '<div class="rows"><div class="row-head" style="grid-template-columns:1.6fr 90px 70px 70px 90px 90px 90px 80px">' +
          '<span class="eyebrow">Model</span><span class="eyebrow">Band</span><span class="eyebrow">Free</span>' +
          '<span class="eyebrow">Headroom</span><span class="eyebrow">Learned / declared</span><span class="eyebrow">Reset</span>' +
          '<span class="eyebrow">Served today</span><span class="eyebrow">Saved</span></div>';
        cap.rows.slice(0, 100).forEach(function (r) {
          h += '<div class="row" style="grid-template-columns:1.6fr 90px 70px 70px 90px 90px 90px 80px">' +
            '<span data-label="Model"><span class="mono">' + esc(r.provider_id) + '/' + esc(r.model_id) + '</span>' +
            (r.parked_keys ? ' <span class="chip off">' + fmt(r.parked_keys) + ' parked</span>' : '') + '</span>' +
            '<span data-label="Band">' + esc(r.band) + (r.band_source ? ' <span class="faint">(' + esc(r.band_source) + ')</span>' : '') + '</span>' +
            '<span data-label="Free"><span class="chip' + (r.free ? '' : ' off') + '">' + (r.free ? esc(r.free_source || 'free') : esc(r.free_source || 'paid')) + '</span></span>' +
            '<span class="mono" data-label="Headroom">' + Math.round((r.headroom || 0) * 100) + '%</span>' +
            '<span class="mono muted" data-label="Limits">' + (r.learned_limit_requests == null ? '—' : fmt(r.learned_limit_requests) + ' left ' + fmt(r.learned_remaining_requests)) + ' / ' + fmt((r.declared_rpd || 0) * (r.keys || 1)) + '</span>' +
            '<span class="mono muted" data-label="Reset">' + (r.reset_at ? esc(relTime(r.reset_at)) : '—') + '</span>' +
            '<span class="mono muted" data-label="Served">' + fmt(r.free_requests) + ' free · ' + fmt(r.paid_requests) + ' paid' +
            (r.rate_limited ? ' · ' + fmt(r.rate_limited) + '×429' : '') + '</span>' +
            '<span class="mono muted" data-label="Saved">$' + Number(r.savings_usd || 0).toFixed(4) + '</span></div>';
        });
        h += '</div>';
      }
      h += '</div>';
    }

    if (st === 'maintenance') {
      // The database this deployment is actually writing to. A code update
      // that pointed the Worker at a fresh, empty D1 looks identical from
      // every other page -- the panel works, the site renders, and an admin
      // row that is not there is the only symptom.
      h += '<div class="panel"><div class="panel-head"><h3>Database</h3><span class="eyebrow">what this deployment holds</span></div>' +
        '<div class="panel-pad" id="dbCard" style="padding-top:0"><p class="hint tight">Reading the tables…</p></div></div>';

      h += '<div class="panel"><div class="panel-head"><h3>Maintenance</h3></div><div class="panel-pad" style="padding-top:0">' +
        '<div class="row-form"><button class="secondary" id="btnResetHealth">Clear health state</button>' +
        '<button class="danger" id="btnRevokeAll">Revoke all API keys</button></div>' +
        '<p class="hint tight">Clearing health forgets every circuit-breaker and key cooldown verdict. Keys you (or the gateway) switched <strong>off</strong> stay off: put them back in Services. Revoking every API key stops every client using this gateway at once.</p></div></div>';

      h += '<div class="panel"><div class="panel-head"><h3>Change password</h3></div><div class="panel-pad" style="padding-top:0">' +
        '<div class="row-form"><label class="field">Current<input id="pwCurrent" type="password" autocomplete="current-password"></label>' +
        '<label class="field">New<input id="pwNew" type="password" autocomplete="new-password" placeholder="at least 10 characters"></label>' +
        '<button class="primary" id="btnChangePw">Change</button></div>' +
        '<p class="hint tight">Every other signed-in session ends; this browser stays signed in.</p></div></div>';

      h += '<div class="panel"><div class="panel-pad"><p class="hint">TierMux Gateway v' + esc(d.version) +
        '. Updates are always an explicit action of yours — this gateway holds your provider keys and proxies your traffic, so it will never fetch and run new code on its own.</p></div></div>';
    }

    h += '</div>';
    return h;
  }

  function kv(label, value) {
    return '<div class="row" style="grid-template-columns:340px 1fr">' +
      '<span class="muted" data-label="Setting" style="font-size:13px">' + esc(label) + '</span>' +
      '<span class="mono" data-label="Value">' + value + '</span></div>';
  }

  // Numeric settings are stored as strings and validated by the parser that
  // reads them, so a typo falls back to the default rather than reaching the
  // quota engine.
  function numField(id, label, value, hint) {
    return '<label class="field">' + esc(label) +
      '<input id="' + id + '" inputmode="numeric" value="' + esc(value == null ? '' : value) + '"' +
      (hint ? ' placeholder="' + esc(hint) + '"' : '') + '></label>';
  }

  // The Database card: what this deployment is actually writing to. A code
  // update that repointed the Worker at a fresh, empty database looks identical
  // from every other page -- the panel works, the site renders, and an admin
  // row that is not there is the only symptom. So the card leads with it.
  function dbRefresh() {
    var box = document.getElementById('dbCard');
    if (!box) return;
    box.innerHTML = '<p class="hint tight">Reading the tables…</p>';
    api('/panel/api/data').then(function (r) {
      var node = document.getElementById('dbCard');
      if (!node) return;
      if (!r || !r.ok) {
        node.innerHTML = '<p class="hint tight">Could not read the database' + (r && r.error ? ': ' + esc(r.error) : '.') + '</p>';
        return;
      }
      var c = r.counts || {};
      var live = ['config', 'provider_keys', 'api_keys', 'users', 'request_log'].filter(function (t) { return c[t]; });
      var rows = [
        ['Admin', r.admin ? r.admin.username : 'none'],
        ['Installed', r.installed ? 'yes' : 'no'],
        ['Config', r.config ? ('v' + (r.config.version || '?') + (r.config.generated_at ? ' · ' + String(r.config.generated_at).slice(0, 10) : '')) : 'not written'],
        ['Services', r.installed ? fmt(c.provider_keys) + ' provider keys' : '—'],
        ['API keys', r.installed ? fmt(c.api_keys) + ' issued' : '—'],
        ['Accounts', r.installed ? fmt(c.users) + ' users · ' + fmt(c.key_owners) + ' owners' : '—'],
        ['Requests', fmt(c.request_log) + ' logged'],
        ['Schema', c.schema_version == null ? 'unknown' : c.schema_version + ' migrations applied']
      ];
      node.innerHTML =
        (!live.length ? '<div class="notice">' + svg('warn', 16) +
          '<div><strong>This database is empty.</strong> Nothing has been written to it: a fresh D1 binding, or a data directory on a first run. Nothing is lost.</div></div>' : '') +
        '<div class="rows">' + rows.map(function (row) { return kv(row[0], esc(row[1])); }).join('') + '</div>';
    }).catch(function (e) {
      var node = document.getElementById('dbCard');
      if (node) node.innerHTML = '<p class="hint tight">Could not read the database: ' + esc(e.message) + '</p>';
    });
  }

  /* ================= render + wiring ================= */

  function render() {
    var d = state.data;
    if (!d) return;
    // "routes" opens the same page as the nav's "mapping" entry: the Models tab
    // links here ("in deepseek") and needs a name for it.
    var tab = state.tab === 'routes' ? 'mapping' : state.tab;
    var fn = { overview: viewOverview, services: viewServices, models: viewModels, mapping: viewMyModels, router: viewRouter, playground: viewPlay, connect: viewConnect, users: viewUsers, activity: viewActivity, reports: viewReports, settings: viewSettings }[tab] || viewOverview;
    // A re-render replaces every node, which quietly resets both scroll
    // positions to the top. On the Models page that meant every toggle
    // action (load() after it) threw the operator back to the header, and in
    // the Playground every background refresh yanked the thread to wherever
    // the fresh node started. Capture both, restore both: page scroll as it
    // was, thread scroll as it was — pinned to the bottom only when it
    // already was (see syncChatPill). setTab() is the one caller that wants
    // the top, and it scrolls there itself after render().
    var pageY = window.scrollY || 0;
    var scBefore = document.getElementById('chatScroll');
    var chatTop = scBefore ? scBefore.scrollTop : null;
    var chatStick = !scBefore || (scBefore.scrollHeight - scBefore.scrollTop - scBefore.clientHeight <= 80);
    document.getElementById('view').innerHTML = fn(d);
    document.getElementById('railName').textContent = (d.admin && d.admin.username) || 'admin';
    document.getElementById('railAvatar').textContent = initials((d.admin && d.admin.username) || 'A');
    var tally = { services: d.providers.length, models: d.config ? d.config.model_count : 0, users: d.users_total || 0 };
    Object.keys(tally).forEach(function (k) {
      var el = document.querySelector('.nav button[data-tab="' + k + '"] .tally');
      if (el) el.textContent = tally[k] ? fmt(tally[k]) : '';
    });
    wire();
    if (pageY) window.scrollTo(0, pageY);
    var scAfter = document.getElementById('chatScroll');
    if (scAfter && chatTop !== null) {
      scAfter.style.scrollBehavior = 'auto';
      scAfter.scrollTop = chatStick ? scAfter.scrollHeight : chatTop;
      scAfter.style.scrollBehavior = '';
    }
    syncChatPill();
  }

  // The tab lives in the URL as well as in memory, so a reload lands where the
  // operator was instead of on the Overview. replaceState, not a hash: no
  // history entry per click, no jump, and the server never sees it.
  var TABS = ['overview', 'services', 'models', 'mapping', 'router', 'playground', 'connect', 'users', 'activity', 'reports', 'settings'];
  function tabFromUrl() {
    var m = /[?&]tab=([a-z]+)/.exec(location.search || '');
    return m && TABS.indexOf(m[1]) !== -1 ? m[1] : '';
  }
  function rememberTab(tab) {
    try {
      var url = location.pathname + (tab === 'overview' ? '' : '?tab=' + tab);
      if (url !== location.pathname + location.search) history.replaceState(null, '', url);
    } catch (_) { /* a sandboxed frame may refuse; the tab still works */ }
  }

  function setTab(tab) {
    state.tab = tab;
    rememberTab(tab);
    Array.prototype.forEach.call(document.querySelectorAll('.nav button'), function (b) {
      b.classList.toggle('active', b.getAttribute('data-tab') === tab);
    });
    document.getElementById('rail').classList.remove('open');
    document.getElementById('backdrop').classList.remove('visible');
    if (tab === 'activity' && !state.logs.length) refreshLogs();
    if (tab === 'reports') refreshReports();
    if (tab === 'router') refreshRouterTraces();
    render();
    window.scrollTo(0, 0);
  }

  function refreshRouterTraces() {
    return api('/panel/api/router').then(function (r) {
      state.routerTraces = r.traces || [];
      state.routerDraft = null;
      render();
    }).catch(function () {});
  }

  function saveRouter() {
    var d = state.routerDraft;
    if (!d) return;
    api('/panel/api/router', { method: 'POST', body: d })
      .then(function () { state.routerDraft = null; toast('Router saved'); return load(); })
      .catch(function (e) { toast(e.message, true); });
  }

  function wire() {
    on('btnBackup', 'click', downloadBackup);
    on('btnRestore', 'click', function () { document.getElementById('backupFile').click(); });
    on('backupFile', 'change', restoreBackup);
    on('btnRefreshLogs', 'click', refreshLogs);
    on('btnRefreshReports', 'click', refreshReports);
    each('[data-report-section]', function (button) {
      button.addEventListener('click', function () {
        state.reportSection = button.getAttribute('data-report-section');
        render();
      });
    });
    each('[data-report-alias]', function (button) {
      button.addEventListener('click', function () {
        openReportAliasPop(button.getAttribute('data-report-alias'));
      });
    });
    on('reportSearch', 'input', function (ev) {
      state.reportQuery = ev.target.value;
      var pos = ev.target.selectionStart;
      render();
      var again = document.getElementById('reportSearch');
      if (again) { again.focus(); again.setSelectionRange(pos, pos); }
    });
    // The Playground. The textarea keeps its own value while typing (a render
    // replaces the node), and Ctrl/Cmd+Enter sends without reaching for the
    // mouse -- the habit every chat box has taught.
    on('btnPlaySend', 'click', playSend);
    on('btnPlayNew', 'click', function () { playNew(false); });
    on('btnPlayOpts', 'click', function () { state.play.showOpts = !state.play.showOpts; render(); });
    // Keep focus where the user left it: re-rendering the thread must not steal
    // the caret out of the composer mid-sentence.
    var playPrompt = document.getElementById('playPrompt');
    if (playPrompt) {
      var wasFocused = document.activeElement && document.activeElement.id === 'playPrompt';
      autoGrow(playPrompt);
      if (wasFocused) playPrompt.focus();
      playPrompt.addEventListener('input', function () { state.play.prompt = playPrompt.value; autoGrow(playPrompt); });
      playPrompt.addEventListener('keydown', function (e) {
        // Enter sends, Shift+Enter is a newline -- the chat habit. Cmd/Ctrl+Enter
        // still sends for anyone used to the old playground.
        if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); playSend(); }
      });
    }
    // The model picker: own names only, searched in place. Opening re-renders
    // with the menu in the markup; typing then filters the rows already in
    // the DOM — a render per keystroke would steal the caret from the search.
    on('playModelBtn', 'click', function (e) {
      e.stopPropagation();
      state.play.pickerOpen = !state.play.pickerOpen;
      state.play.pickerQuery = '';
      state.play.pickerFocus = state.play.pickerOpen;
      render();
    });
    var playSearch = document.getElementById('playSearch');
    if (playSearch) {
      if (state.play.pickerFocus) { state.play.pickerFocus = false; playSearch.focus(); playSearch.select(); }
      playSearch.addEventListener('input', function () {
        state.play.pickerQuery = playSearch.value;
        var q = playSearch.value.toLowerCase();
        var any = false;
        each('[data-playmodel]', function (b) {
          var show = !q || (b.getAttribute('data-search') || '').indexOf(q) !== -1;
          b.style.display = show ? '' : 'none';
          if (show) any = true;
        });
        var empty = document.querySelector('.chat-menu-empty.q');
        if (empty) empty.style.display = any ? 'none' : '';
      });
      playSearch.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') {
          state.play.pickerOpen = false;
          state.play.pickerQuery = '';
          render();
          var btn = document.getElementById('playModelBtn');
          if (btn) btn.focus();
        }
        if (e.key === 'Enter') {
          e.preventDefault();
          var first = document.querySelector('[data-playmodel]:not([style*="none"])');
          if (first) first.click();
        }
      });
    }
    each('[data-playmodel]', function (b) {
      b.addEventListener('click', function (e) {
        e.stopPropagation();
        state.play.model = b.getAttribute('data-playmodel') || 'prism';
        state.play.pickerOpen = false;
        state.play.pickerQuery = '';
        render();
      });
    });
    // Clicking away closes the menu. One listener for the page's lifetime:
    // render() replaces the picker node, the listener reads the fresh one.
    if (!document.documentElement.dataset.playAway) {
      document.documentElement.dataset.playAway = '1';
      document.addEventListener('click', function (e) {
        if (!state.play || !state.play.pickerOpen) return;
        var picker = document.getElementById('playPicker');
        if (picker && !picker.contains(e.target)) {
          state.play.pickerOpen = false;
          state.play.pickerQuery = '';
          render();
        }
      });
    }
    // "random": one of your own models, not prism — the point is to test a
    // name and see it answer, not to let the router hide which one ran.
    on('btnPlayRandom', 'click', function () {
      var list = (state.data.routes || []).map(function (r) { return r.alias; }).filter(function (v) { return v && v !== 'prism'; });
      if (!list.length) { toast('Add a model under My models first', true); return; }
      state.play.model = list[Math.floor(Math.random() * list.length)];
      state.play.pickerOpen = false;
      state.play.pickerQuery = '';
      render();
    });
    var playMax = document.getElementById('playMax');
    if (playMax) playMax.addEventListener('input', function () { state.play.maxTokens = playMax.value; });
    var playTemp = document.getElementById('playTemp');
    if (playTemp) playTemp.addEventListener('input', function () { state.play.temperature = playTemp.value; });
    var playReasoning = document.getElementById('playReasoning');
    if (playReasoning) playReasoning.addEventListener('change', function () { state.play.reasoningEffort = playReasoning.value; });
    var playSystem = document.getElementById('playSystem');
    if (playSystem) playSystem.addEventListener('input', function () { state.play.system = playSystem.value; });
    each('[data-suggest]', function (b) {
      b.addEventListener('click', function () {
        state.play.prompt = b.getAttribute('data-suggest');
        var box = document.getElementById('playPrompt');
        if (box) { box.value = state.play.prompt; box.focus(); autoGrow(box); }
      });
    });
    each('[data-copy-msg]', function (b) {
      b.addEventListener('click', function () {
        var m = state.play.messages[Number(b.getAttribute('data-copy-msg'))];
        if (m) copy(m.content, 'Copied');
      });
    });
    each('[data-del-msg]', function (b) {
      b.addEventListener('click', function () {
        state.play.messages.splice(Number(b.getAttribute('data-del-msg')), 1);
        render();
      });
    });
    if (!state._keyTestBound) {
      state._keyTestBound = true;
      function runKeyTest(providerId, idx, keyId) {
        if (!state.keyTests) state.keyTests = {};
        var tk = providerId + ':' + (keyId || idx);
        state.keyTests[tk] = { pending: true };
        render();
        return api('/panel/api/provider-keys/test', {
          method: 'POST',
          body: { provider_id: providerId, index: Number(idx), id: keyId || undefined }
        }).then(function (r) {
          state.keyTests[tk] = r;
          render();
          if (r.ok) toast(providerId + ' key OK (' + r.status + ' · ' + r.latency_ms + 'ms)');
          else if (r.rate_limited) toast(providerId + ' key valid (rate-limited 429)');
          else toast(providerId + ' key failed: ' + (r.error || 'HTTP ' + r.status), true);
        }).catch(function (e) {
          state.keyTests[tk] = { ok: false, status: 0, error: e.message || 'test failed' };
          render();
          toast(providerId + ' test error: ' + (e.message || 'failed'), true);
        });
      }
      document.addEventListener('click', function (ev) {
        var one = ev.target && ev.target.closest ? ev.target.closest('[data-test-key]') : null;
        if (one) {
          runKeyTest(one.getAttribute('data-test-key'), one.getAttribute('data-idx'), one.getAttribute('data-key-id'));
          return;
        }
        var allBtn = ev.target && ev.target.closest ? ev.target.closest('[data-test-all-keys]') : null;
        if (allBtn) {
          var pid = allBtn.getAttribute('data-test-all-keys');
          var prov = (state.data && state.data.providers || []).filter(function (x) { return x.provider_id === pid; })[0];
          if (!prov || !prov.keys || !prov.keys.length) return;
          if (state.openSvc) state.openSvc[pid] = true;
          prov.keys.forEach(function (k) { runKeyTest(pid, k.index, k.id || ''); });
        }
      });
    }
    if (!state._copyCodeBound) {
      state._copyCodeBound = true;
      document.addEventListener('click', function (ev) {
        var btn = ev.target && ev.target.closest ? ev.target.closest('[data-copy-code]') : null;
        if (!btn) return;
        var wrap = btn.closest('.md-code');
        var codeEl = wrap && wrap.querySelector('pre code');
        if (!codeEl) return;
        copy(codeEl.textContent || '', 'Code copied');
        btn.textContent = 'Copied!';
        setTimeout(function () { btn.textContent = 'Copy'; }, 1200);
      });
    }
    // The thread's own scroll memory. This replaces the old unconditional
    // scrollChat() at the end of wire(), which sent the reader to the bottom
    // on every background refresh — the visible 'ping' every 10 seconds.
    // render() now restores the offset; this only watches it, and the pill
    // is how a reader who scrolled up gets back down.
    var chatScroller = document.getElementById('chatScroll');
    if (chatScroller) chatScroller.addEventListener('scroll', syncChatPill, { passive: true });
    on('btnScrollBottom', 'click', function () { scrollChat(); });
    // "Test this service" from a Services row: open the Playground aimed at the
    // model that service leads with, so the first request is one click away.
    each('[data-play-model]', function (b) {
      b.addEventListener('click', function () {
        state.play.model = b.getAttribute('data-play-model');
        state.play.result = null;
        setTab('playground');
      });
    });
    on('btnCopyEndpoint', 'click', function () { copy(location.origin, 'Endpoint copied'); });
    on('btnCopyKey', 'click', function () { copy(state.freshKey, 'Key copied'); });
    each('[data-copy]', function (b) { b.addEventListener('click', function () { copy(b.getAttribute('data-copy'), 'Copied'); }); });
    // The Overview checklist links straight to the tab that finishes the step.
    each('[data-goto]', function (b) {
      b.addEventListener('click', function () { setTab(b.getAttribute('data-goto')); });
    });
    // Overview service-health segmented control: switch the row set in place,
    // keeping the page scroll position that render() restores.
    each('[data-ovhealth]', function (b) {
      b.addEventListener('click', function () {
        state.ovHealth = b.getAttribute('data-ovhealth');
        render();
      });
    });

    each('[data-svc]', function (b) {
      b.addEventListener('click', function () { toggleSvc(b.getAttribute('data-svc')); });
    });
    each('[data-svc-open]', function (b) {
      b.addEventListener('click', function () { openService(b.getAttribute('data-svc-open')); });
    });
    // Provider names on the Overview and Models tabs open the key pool.
    each('[data-open-svc]', function (b) {
      b.addEventListener('click', function () { openService(b.getAttribute('data-open-svc')); });
    });
    each('[data-toggle-svc]', function (sw) {
      sw.addEventListener('click', function () {
        var id = sw.getAttribute('data-toggle-svc');
        sw.disabled = true;
        api('/panel/api/providers/' + encodeURIComponent(id) + '/toggle', { method: 'POST' })
          .then(function (r) { toast(id + (r.enabled ? ' switched on' : ' switched off')); return load(); })
          .catch(function (e) { toast(e.message, true); sw.disabled = false; });
      });
    });
    each('[data-toggle-model]', function (sw) {
      sw.addEventListener('click', function () {
        var provider = sw.getAttribute('data-toggle-model');
        var model = sw.getAttribute('data-model');
        sw.disabled = true;
        api('/panel/api/models/toggle', { method: 'POST', body: { provider: provider, model: model } })
          .then(function (r) { toast(model + (r.enabled ? ' switched on' : ' switched off')); return load(); })
          .catch(function (e) { toast(e.message, true); sw.disabled = false; });
      });
    });

    // Router tab: policy order and on/off, saved as one document.
    function routerToggle(id, add) {
      var d = state.routerDraft;
      if (!d) return;
      var at = d.policies.indexOf(id);
      if (add && at === -1) d.policies.push(id);
      if (!add && at !== -1) d.policies.splice(at, 1);
      render();
    }
    each('[data-rup]', function (b) {
      b.addEventListener('click', function () {
        var d = state.routerDraft; if (!d) return;
        var id = b.getAttribute('data-rup'), i = d.policies.indexOf(id);
        if (i > 0) { d.policies.splice(i, 1); d.policies.splice(i - 1, 0, id); render(); }
      });
    });
    each('[data-rdown]', function (b) {
      b.addEventListener('click', function () {
        var d = state.routerDraft; if (!d) return;
        var id = b.getAttribute('data-rdown'), i = d.policies.indexOf(id);
        if (i > -1 && i < d.policies.length - 1) { d.policies.splice(i, 1); d.policies.splice(i + 1, 0, id); render(); }
      });
    });
    each('[data-rremove]', function (b) {
      b.addEventListener('click', function () { routerToggle(b.getAttribute('data-rremove'), false); });
    });
    each('[data-radd]', function (b) {
      b.addEventListener('click', function () { routerToggle(b.getAttribute('data-radd'), true); });
    });
    each('#routerSelector', function (el) {
      el.addEventListener('change', function () { if (state.routerDraft) state.routerDraft.selector = el.value; });
    });
    each('#routerFallback', function (el) {
      el.addEventListener('change', function () { if (state.routerDraft) state.routerDraft.fallback = el.value; });
    });
    each('#btnRouterSave', function (b) { b.addEventListener('click', saveRouter); });
    each('#btnRouterReset', function (b) {
      b.addEventListener('click', function () {
        api('/panel/api/router/reset', { method: 'POST', body: {} })
          .then(function () { state.routerDraft = null; toast('Router reset to the built-in default'); return load(); })
          .catch(function (e) { toast(e.message, true); });
      });
    });
    each('#btnRouterTraces', function (b) { b.addEventListener('click', refreshRouterTraces); });

    each('[data-models-bulk]', function (b) {
      b.addEventListener('click', function () {
        var pid = b.getAttribute('data-models-bulk');
        var on = b.getAttribute('data-on') === '1';
        var d = state.data || {};
        var p = (d.providers || []).filter(function (x) { return x.provider_id === pid; })[0];
        var pairs = ((p && p.models) || []).map(function (m) { return [pid, m.model_id]; });
        if (!pairs.length) { toast('This service carries no models', true); return; }
        b.disabled = true;
        api('/panel/api/models/toggle-batch', { method: 'POST', body: { pairs: pairs, on: on } })
          .then(function (r) { toast(pid + ': ' + r.changed + ' model' + (r.changed === 1 ? '' : 's') + (on ? ' switched on' : ' switched off')); return load(); })
          .catch(function (e) { toast(e.message, true); b.disabled = false; });
      });
    });

    each('[data-add-key]', function (b) {
      b.addEventListener('click', function () {
        var id = b.getAttribute('data-add-key');
        var input = document.querySelector('[data-newkey="' + id + '"]');
        var value = input.value.trim();
        if (!value) { toast('Paste a key first', true); return; }
        var nameEl = document.querySelector('[data-newkeylabel="' + id + '"]');
        var label = nameEl ? nameEl.value.trim().slice(0, 40) : '';
        run(b, saveKeys(id, currentKeys(id).concat([{ value: value, label: label }]))
          .then(function () { toast('Key added to ' + id); }));
      });
    });
    each('[data-drop-key]', function (b) {
      b.addEventListener('click', function () {
        var id = b.getAttribute('data-drop-key');
        var keys = currentKeys(id).slice();
        keys.splice(Number(b.getAttribute('data-idx')), 1);
        run(b, saveKeys(id, keys).then(function () { toast('Key removed'); }));
      });
    });
    each('[data-toggle-key]', function (b) {
      b.addEventListener('click', function () {
        var id = b.getAttribute('data-toggle-key');
        var idx = Number(b.getAttribute('data-idx'));
        // The button carries the state the click MOVES TO, and the switch-off
        // side is the one that needs a second thought: it takes the account out
        // of rotation until someone puts it back.
        var off = b.getAttribute('data-off') === '1';
        var apply = function () {
          var keys = currentKeys(id).map(function (k, i) {
            if (i !== idx) return k;
            return off ? { value: k.value, label: k.label, id: k.id, off: true } : { value: k.value, label: k.label, id: k.id, enable: true };
          });
          run(b, saveKeys(id, keys).then(function () { toast(off ? 'Key switched off' : 'Key switched on'); }));
        };
        if (!off) { apply(); return; }
        confirmThen('Switch this key off?',
          'The gateway will stop sending anything with this credential — every request that would have used it goes to another key instead. Switch it back on here when the account is sorted out.',
          apply);
      });
    });
    each('[data-keylabel]', function (el) {
      // change, not keyup: the name is saved when focus leaves the box, so
      // typing does not POST the whole pool on every character.
      el.addEventListener('change', function () {
        var id = el.getAttribute('data-keylabel');
        var idx = Number(el.getAttribute('data-idx'));
        var label = el.value.trim().slice(0, 40);
        el.value = label;
        var keys = currentKeys(id).map(function (k, i) {
          return i === idx ? { value: k.value, label: label, id: k.id } : k;
        });
        run(null, saveKeys(id, keys).then(function () { toast(label ? 'Named "' + label + '"' : 'Name cleared'); }));
      });
    });

    on('btnFillKey', 'click', function () {
      var v = (val('fillKey') || '').trim();
      if (!v) { toast('Paste a key first', true); return; }
      state.pastedKey = v;
      render();
      toast('Examples filled with your key');
    });
    on('btnClearFill', 'click', function () {
      state.pastedKey = '';
      render();
    });
    var fillKey = document.getElementById('fillKey');
    if (fillKey) {
      fillKey.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') { e.preventDefault(); document.getElementById('btnFillKey').click(); }
      });
    }

    each('[data-agent]', function (b) {
      b.addEventListener('click', function () {
        state.agent = b.getAttribute('data-agent');
        render();
      });
    });

    var logSearch = document.getElementById('logSearch');
    if (logSearch) {
      logSearch.addEventListener('input', function () {
        state.logQuery = logSearch.value;
        refreshLogsSoon();
      });
    }
    var logRequested = document.getElementById('logRequested');
    if (logRequested) {
      logRequested.addEventListener('change', function () {
        state.logRequested = logRequested.value;
        refreshLogs();
      });
    }
    each('[data-logfilter]', function (b) {
      b.addEventListener('click', function () {
        var k = b.getAttribute('data-logfilter');
        state.logStatus = state.logStatus === k ? '' : k;
        refreshLogs();
      });
    });
    each('[data-logformat]', function (b) {
      b.addEventListener('click', function () {
        var k = b.getAttribute('data-logformat');
        state.logFormat = state.logFormat === k ? '' : k;
        refreshLogs();
      });
    });
    each('[data-logstream]', function (b) {
      b.addEventListener('click', function () {
        state.logStream = !state.logStream;
        refreshLogs();
      });
    });
    // A row opens in place. Separate clicks must not fight over one open id:
    // two failures side by side are exactly what an operator compares, so the
    // map keeps every expanded row.
    each('[data-logrow]', function (row) {
      var id = row.getAttribute('data-logrow');
      var toggle = function () {
        state.logOpen = state.logOpen || {};
        if (state.logOpen[id]) delete state.logOpen[id];
        else state.logOpen[id] = true;
        render();
      };
      row.addEventListener('click', toggle);
      row.addEventListener('keydown', function (ev) {
        if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); toggle(); }
      });
      // Selecting an id out of the expanded record must not fold the row away.
      Array.prototype.forEach.call(row.querySelectorAll('.act-detail'), function (box) {
        box.addEventListener('click', function (ev) { ev.stopPropagation(); });
      });
    });
    on('logClear', 'click', function () {
      state.logQuery = '';
      state.logStatus = '';
      state.logFormat = '';
      state.logStream = false;
      state.logRequested = '';
      refreshLogs();
    });

    var svcSearch = document.getElementById('svcSearch');
    if (svcSearch) {
      svcSearch.addEventListener('input', function () {
        state.svcSearch = svcSearch.value;
        render();
        // Re-rendering replaces the node, so the caret has to be restored or a
        // second keystroke loses focus.
        var again = document.getElementById('svcSearch');
        if (again) { again.focus(); again.setSelectionRange(again.value.length, again.value.length); }
      });
    }
    each('[data-svcfilter]', function (b) {
      b.addEventListener('click', function () {
        var k = b.getAttribute('data-svcfilter');
        state.svcFilter = state.svcFilter === k ? '' : k;
        render();
      });
    });
    // Escape hatch for the empty state above.
    each('[data-svcclear]', function (b) {
      b.addEventListener('click', function () {
        state.svcSearch = '';
        state.svcFilter = '';
        render();
      });
    });

    var search = document.getElementById('modelSearch');
    if (search) {
      search.addEventListener('input', function () {
        state.modelSearch = search.value;
        render();
        // Re-rendering replaces the node, so the caret has to be restored or a
        // second keystroke loses focus.
        var again = document.getElementById('modelSearch');
        if (again) { again.focus(); again.setSelectionRange(again.value.length, again.value.length); }
      });
    }
    each('[data-mflag]', function (b) {
      b.addEventListener('click', function () {
        var k = b.getAttribute('data-mflag');
        state.modelFlags = state.modelFlags || {};
        state.modelFlags[k] = !state.modelFlags[k];
        render();
      });
    });
    ['modelCtx', 'modelCost', 'modelBand', 'modelSort', 'modelProvider'].forEach(function (id) {
      var sel = document.getElementById(id);
      if (sel) sel.addEventListener('change', function () { state[id] = sel.value; render(); });
    });
    on('modelClear', 'click', function () {
      state.modelFlags = {}; state.modelCtx = ''; state.modelCost = ''; state.modelBand = ''; state.modelSort = ''; state.modelProvider = '';
      render();
    });

    on('btnCreateKey', 'click', function () {
      var body = {
        name: val('newKeyName') || 'Unnamed key',
        rate_limit_rpm: Number(val('newKeyRpm')) || 0,
        rate_limit_rpd: Number(val('newKeyRpd')) || 0
      };
      run(document.getElementById('btnCreateKey'), api('/panel/api/keys', { method: 'POST', body: body })
        .then(function (r) { state.freshKey = r.key; return load(); }));
    });
    each('[data-revoke-key]', function (b) {
      b.addEventListener('click', function () {
        confirmThen('Revoke this key?', 'Any client still using it stops working immediately.', function () {
          run(b, api('/panel/api/keys/' + b.getAttribute('data-revoke-key') + '/revoke', { method: 'POST' })
            .then(function () { toast('Key revoked'); return load(); }));
        });
      });
    });

    on('btnAddCustom', 'click', function () { openCustomDialog(null); });
    on('btnAddModel', 'click', function () {
      var first = (state.data.providers || [])[0];
      openModelDialog({ provider_id: first ? first.provider_id : '' });
    });
    each('[data-add-model]', function (b) {
      b.addEventListener('click', function () {
        openModelDialog({ provider_id: b.getAttribute('data-add-model') });
      });
    });
    each('[data-edit-model]', function (b) {
      b.addEventListener('click', function () {
        var provider = b.getAttribute('data-edit-model');
        var model = b.getAttribute('data-model');
        var p = (state.data.providers || []).filter(function (x) { return x.provider_id === provider; })[0];
        var m = p ? (p.models || []).filter(function (x) { return x.model_id === model; })[0] : null;
        openModelDialog({
          editing: true,
          provider_id: provider,
          model_id: model,
          display_name: m ? m.display_name : '',
          tier: m ? m.tier : 'mid',
          context_window: m ? m.context_window : '',
          free: m ? m.free : true,
          input_price: m ? m.input_price : 0,
          output_price: m ? m.output_price : 0,
          tools: m ? m.tools : false,
          vision: m ? m.vision : false,
          reasoning: m ? m.reasoning : false
        });
      });
    });
    // "3 refs carry it" on a Models card: the picker in My models, with this
    // exact pair, so a row that exists because of a chain has its chain one
    // click away -- tick or untick it there.
    each('[data-model-refs]', function (b) {
      b.addEventListener('click', function () {
        modelPickerAt(b.getAttribute('data-model-refs'), b.getAttribute('data-model'));
      });
    });
    each('[data-refresh-custom]', function (b) {
      b.addEventListener('click', function () {
        var id = b.getAttribute('data-refresh-custom');
        run(b, api('/panel/api/custom-providers/' + encodeURIComponent(id) + '/refresh', { method: 'POST' })
          .then(function (r) {
            var n = (r.models || []).length;
            toast('Refreshed: ' + n + ' model' + (n === 1 ? '' : 's') + (r.added ? ', ' + r.added + ' new' : '') +
              (r.held ? ', ' + r.held + ' not added: the service is full' : ''));
            return load();
          }));
      });
    });
    each('[data-edit-custom]', function (b) {
      b.addEventListener('click', function () {
        var id = b.getAttribute('data-edit-custom');
        var row = (state.data.custom_providers || []).filter(function (p) { return p.provider_id === id; })[0];
        if (row) openCustomDialog(row);
      });
    });
    each('[data-del-custom]', function (b) {
      b.addEventListener('click', function () {
        var id = b.getAttribute('data-del-custom');
        confirmThen('Remove ' + id + '?', 'Its models leave routing and its keys are deleted with it.', function () {
          run(b, api('/panel/api/custom-providers/' + encodeURIComponent(id), { method: 'DELETE' })
            .then(function () { toast(id + ' removed'); return load(); }));
        });
      });
    });

    /* ---- my models ---- */

    each('[data-model-group-toggle]', function (b) {
      b.addEventListener('click', function () {
        var key = b.getAttribute('data-model-group-toggle');
        if (!state.map.groupOpen) state.map.groupOpen = Object.create(null);
        state.map.groupOpen[key] = b.getAttribute('aria-expanded') !== 'true';
        render();
      });
    });
    each('[data-chain-toggle]', function (b) {
      b.addEventListener('click', function () {
        var alias = b.getAttribute('data-chain-toggle');
        if (!state.aliasChainOpen) state.aliasChainOpen = {};
        state.aliasChainOpen[alias] = b.getAttribute('aria-expanded') !== 'true';
        render();
      });
    });
    var aliasChainSearch = document.getElementById('aliasChainSearch');
    if (aliasChainSearch) {
      aliasChainSearch.addEventListener('input', function () {
        state.aliasChainQuery = aliasChainSearch.value;
        render();
        var again = document.getElementById('aliasChainSearch');
        if (again) { again.focus(); again.setSelectionRange(again.value.length, again.value.length); }
      });
    }
    var aliasChainSort = document.getElementById('aliasChainSort');
    if (aliasChainSort) {
      aliasChainSort.addEventListener('change', function () {
        state.aliasChainSort = aliasChainSort.value;
        render();
      });
    }

    // Everything typed into the picker is re-rendered on every keystroke, so
    // each box takes its value back and its caret with it. The rest of the
    // picker is filters and selects, which render on change only.
    function mapInput(id, key) {
      var el = document.getElementById(id);
      if (!el) return;
      el.addEventListener('input', function () {
        state.map[key] = el.value;
        render();
        var again = document.getElementById(id);
        if (again) { again.focus(); again.setSelectionRange(again.value.length, again.value.length); }
      });
    }
    mapInput('mapName', 'name');
    mapInput('mapTitle', 'title');
    mapInput('mapCtx', 'ctx');
    mapInput('mapPriceIn', 'priceIn');
    mapInput('mapPriceOut', 'priceOut');
    mapInput('mapDesc', 'desc');
    mapInput('mapPickSearch', 'q');
    var mapPickProv = document.getElementById('mapPickProv');
    if (mapPickProv) {
      mapPickProv.addEventListener('change', function () {
        state.map.pair = mapPickProv.value;
        render();
      });
    }
    each('[data-mapcap]', function (b) {
      b.addEventListener('click', function () {
        var k = b.getAttribute('data-mapcap');
        if (!state.map.caps) state.map.caps = {};
        state.map.caps[k] = !state.map.caps[k];
        render();
      });
    });
    each('[data-map-filt]', function (sel) {
      sel.addEventListener('change', function () {
        state.map[sel.getAttribute('data-map-filt')] = sel.value;
        render();
      });
    });
    // "4 places carry it": the search box becomes the model, and every
    // service carrying it comes up -- which is the question behind the row.
    each('[data-map-same]', function (b) {
      b.addEventListener('click', function (ev) {
        ev.preventDefault();
        ev.stopPropagation();
        state.map.q = b.getAttribute('data-map-same');
        state.map.serve = 'any';
        state.map.cost = 'all';
        state.map.minCtx = '';
        state.map.caps = {};
        render();
      });
    });
    on('mapPickAny', 'click', function () { state.map.pair = ''; render(); });
    // Ticking a row from a service's own list is also how that model joins
    // this install's models: the chain needs the row to exist, and a service's
    // form does not have to be filled in again to route what it already
    // lists. Saved before the chain is, so a Save that follows never names a
    // pair the router cannot find.
    function pickRow(pair) {
      var cut = pair.indexOf('/');
      var provider = cut === -1 ? '' : pair.slice(0, cut);
      var model = cut === -1 ? pair : pair.slice(cut + 1);
      var p = (state.data.providers || []).filter(function (x) { return x.provider_id === provider; })[0];
      var m = p ? (p.models || []).filter(function (x) { return x.model_id === model; })[0] : null;
      if (!m || m.custom) return Promise.resolve();
      var said = {};
      said[model] = { display_name: m.display_name, free: m.free, tools: m.tools, vision: m.vision, reasoning: m.reasoning,
        context_window: m.context_window, input_price: m.input_price, output_price: m.output_price };
      return api('/panel/api/models/custom', { method: 'POST', body: { pick: true, provider_id: provider, model_ids: [model], models: said } })
        .then(function () { return null; })
        // Rethrow, do not swallow: a Save that chains this must fail loudly if
        // a pair could not be pinned, or it reports success for a model that
        // will still revert to a shared row on the next catalog sync.
        .catch(function (e) { toast('Could not add ' + model + ' to ' + provider + ': ' + e.message, true); throw e; });
    }
    each('[data-map-toggle]', function (el) {
      el.addEventListener('change', function () {
        var pair = el.getAttribute('data-map-toggle');
        var at = state.map.selected.indexOf(pair);
        if (at === -1) {
          if (state.map.selected.length >= 12) {
            toast('Twelve providers is already more than one request will ever try', true);
            el.checked = false;
            return;
          }
          // Added before it is drawn anywhere: a re-render in between would
          // show the pair as "gone from the catalog".
          state.data = state.data || {};
          var cut = pair.indexOf('/');
          var prov = (state.data.providers || []).filter(function (x) { return x.provider_id === pair.slice(0, cut); })[0];
          var hit = prov ? (prov.models || []).filter(function (x) { return x.model_id === pair.slice(cut + 1); })[0] : null;
          // A shared catalog row joins this install's models by being picked:
          // pinned into custom_models so it survives a catalog sync and reads as
          // yours. A row already custom (a service form or an earlier pick)
          // needs no post. The earlier guard tested for an unknown row, but a picker row
          // is drawn from the very list that guard checked, so it could never be
          // unknown -- the post never fired on tick, and Save re-posted every
          // shared pair on each save instead.
          if (hit && !hit.custom) {
            // pickRow already toasted the failure; swallow it here so the tick
            // stays responsive. Save re-attempts every selected pair, so a miss
            // now is not a permanent one.
            pickRow(pair).then(function () { return state.map.selected.indexOf(pair) === -1 ? null : load(); }).catch(function () {});
          }
          state.map.selected.push(pair);
          // Ticking it puts it back in the chain, so it is no longer off.
          state.map.off = state.map.off.filter(function (p) { return p !== pair; });
        } else {
          state.map.selected.splice(at, 1);
          state.map.off = state.map.off.filter(function (p) { return p !== pair; });
        }
        render();
      });
    });
    // The per-provider switch inside the chain: off keeps the pair (and its
    // place) but takes it out of the mapping, so no request is ever tried on it
    // and no attempt is spent discovering that.
    each('[data-map-power]', function (b) {
      b.addEventListener('click', function () {
        var pair = state.map.selected[Number(b.getAttribute('data-map-power'))];
        if (!pair) return;
        var at = state.map.off.indexOf(pair);
        if (at === -1) state.map.off.push(pair);
        else state.map.off.splice(at, 1);
        render();
      });
    });
    each('[data-map-remove]', function (b) {
      b.addEventListener('click', function () {
        var gone = state.map.selected.splice(Number(b.getAttribute('data-map-remove')), 1)[0];
        state.map.off = state.map.off.filter(function (p) { return p !== gone; });
        render();
      });
    });
    each('[data-map-up]', function (b) {
      b.addEventListener('click', function () {
        var i = Number(b.getAttribute('data-map-up'));
        var sel = state.map.selected;
        if (i <= 0 || i >= sel.length) return;
        var swap = sel[i - 1]; sel[i - 1] = sel[i]; sel[i] = swap;
        render();
      });
    });
    each('[data-map-down]', function (b) {
      b.addEventListener('click', function () {
        var i = Number(b.getAttribute('data-map-down'));
        var sel = state.map.selected;
        if (i < 0 || i >= sel.length - 1) return;
        var swap = sel[i + 1]; sel[i + 1] = sel[i]; sel[i] = swap;
        render();
      });
    });
    on('btnMapAddAll', 'click', function () {
      var q = String(state.map.q || '').trim().toLowerCase();
      var added = 0;
      (state.data.providers || []).forEach(function (p) {
        (p.models || []).forEach(function (m) {
          var pair = p.provider_id + '/' + m.model_id;
          var hit = !q || pair.toLowerCase().indexOf(q) !== -1 ||
            m.model_id.toLowerCase().indexOf(q) !== -1 ||
            (p.display_name || '').toLowerCase().indexOf(q) !== -1;
          if (!hit || state.map.selected.indexOf(pair) !== -1) return;
          if (state.map.selected.length >= 12) return;
          state.map.selected.push(pair);
          added++;
        });
      });
      toast(added ? added + ' provider' + (added === 1 ? '' : 's') + ' added to the chain' : 'Nothing new to add');
      render();
    });
    // The weight box changes on blur, not on every keystroke: a re-render per
    // character would steal focus from the input being typed into.
    each('[data-map-weight]', function (b) {
      b.addEventListener('change', function () {
        var pair = state.map.selected[Number(b.getAttribute('data-map-weight'))];
        if (!pair) return;
        var raw = String(b.value || '').trim();
        if (!raw) { delete state.map.weights[pair]; return; }
        var n = Math.round(Number(raw));
        if (!Number.isFinite(n)) { delete state.map.weights[pair]; b.value = ''; return; }
        state.map.weights[pair] = Math.max(1, Math.min(20, n));
        b.value = String(state.map.weights[pair]);
      });
    });
    on('btnMapNew', 'click', function () {
      state.map = { name: '', strategy: 'ordered', selected: [], off: [], ids: true, editing: '', open: true,
        title: '', desc: '', ctx: '', priceIn: '', priceOut: '', tools: false, vision: false, reasoning: false, capsTouched: false, weights: {},
        caps: {}, serve: 'any', cost: 'all', minCtx: '', sort: '', q: '' };
      render();
      var el = document.getElementById('mapName');
      if (el) { el.focus(); el.scrollIntoView({ block: 'center' }); }
    });
    each('[data-map-cancel]', function (b) {
      b.addEventListener('click', function () {
        state.map = { name: '', strategy: 'ordered', selected: [], off: [], ids: true, editing: '', open: false,
          title: '', desc: '', ctx: '', priceIn: '', priceOut: '', tools: false, vision: false, reasoning: false, capsTouched: false, weights: {},
          caps: {}, serve: 'any', cost: 'all', minCtx: '', sort: '', q: '' };
        render();
      });
    });
    on('btnMapClear', 'click', function () {
      state.map = { name: '', strategy: 'ordered', selected: [], off: [], ids: true, editing: '', open: true, title: '', desc: '', ctx: '', priceIn: '', priceOut: '', tools: false, vision: false, reasoning: false, capsTouched: false, weights: {}, caps: {}, serve: 'any', cost: 'all', minCtx: '', sort: '', q: '' };
      render();
    });
    on('mapTools', 'change', function (ev) { state.map.tools = !!(ev.target || {}).checked; state.map.capsTouched = true; });
    on('mapVision', 'change', function (ev) { state.map.vision = !!(ev.target || {}).checked; state.map.capsTouched = true; });
    on('mapReasoning', 'change', function (ev) { state.map.reasoning = !!(ev.target || {}).checked; state.map.capsTouched = true; });
    on('btnMapSave', 'click', function () {
      var name = val('mapName');
      var selected = state.map.selected.slice();
      var editing = state.map.editing;
      // Switched-off pairs are saved beside the chain, not inside it: the
      // gateway resolves the alias from its match list alone, so an off pair is one the
      // router cannot reach at all -- not a pair it tries and then abandons.
      var off = selected.filter(function (p) { return state.map.off.indexOf(p) !== -1; });
      var on = selected.filter(function (p) { return state.map.off.indexOf(p) === -1; });
      if (!name) { toast('Give your model a name first', true); return; }
      if (!on.length) { toast(off.length ? 'Switch at least one provider back on' : 'Tick at least one provider model', true); return; }
      state.map.title = val('mapTitle');
      state.map.desc = val('mapDesc');
      state.map.ctx = val('mapCtx');
      state.map.priceIn = val('mapPriceIn');
      state.map.priceOut = val('mapPriceOut');
      // Only the pairs still in the chain: a weight on a pair that was removed
      // would come back with it the next time it is ticked, which is a stale
      // number nobody intended.
      var weights = {};
      on.forEach(function (p) {
        var w = state.map.weights[p];
        if (w != null && w !== 1) weights[p] = w;
      });
      var save = api('/panel/api/routes', {
        method: 'POST',
        body: {
          alias: name, match: on.join(', '), strategy: val('mapStrategy'), off: off,
          weights: weights,
          // Answering to the real ids is what makes the mapping usable by a
          // client that never learns the operator's name.
          ids: (document.getElementById('mapIds') || {}).checked === false ? '0' : '1',
          title: state.map.title, desc: state.map.desc,
          context: state.map.ctx, price_in: state.map.priceIn, price_out: state.map.priceOut,
          tools: !!(document.getElementById('mapTools') || {}).checked,
          vision: !!(document.getElementById('mapVision') || {}).checked,
          reasoning: !!(document.getElementById('mapReasoning') || {}).checked,
          bands: ['strong', 'mid', 'small'].filter(function (b) { return !!(document.getElementById('mapBand-' + b) || {}).checked; })
        }
      });
      // A rename is a save plus a delete: the old name must not keep serving.
      if (editing && editing !== name) {
        save = save.then(function () {
          return api('/panel/api/routes/' + encodeURIComponent(editing), { method: 'DELETE' }).catch(function () {});
        });
      }
      // Pin every pair BEFORE the success message. pickRow rethrows on a failed
      // POST, so Promise.all rejects and the save is reported as failed rather
      // than claiming a chain that a catalog sync will quietly unpick.
      run(document.getElementById('btnMapSave'), save.then(function () {
        return Promise.all(on.map(pickRow));
      }).then(function () {
        toast('"' + name + '" serves from ' + on.length + ' provider' + (on.length === 1 ? '' : 's') +
          (off.length ? ', ' + off.length + ' switched off' : ''));
        state.map = { name: '', strategy: 'ordered', selected: [], off: [], ids: true, editing: '', title: '', desc: '', ctx: '', priceIn: '', priceOut: '', tools: false, vision: false, reasoning: false, capsTouched: false, weights: {}, caps: {}, serve: 'any', cost: 'all', minCtx: '', sort: '', q: '' };
        return load();
      }));
    });
    each('[data-map-edit]', function (b) {
      b.addEventListener('click', function () {
        var alias = b.getAttribute('data-map-edit');
        var r = (state.data.routes || []).filter(function (x) { return x.alias === alias; })[0];
        if (!r) return;
        var on = String(r.match || '').split(',').map(function (s) { return s.trim(); }).filter(Boolean);
        var off = ((state.data.mapping_off || {})[alias] || []).filter(function (p) { return on.indexOf(p) === -1; });
        // Supports the chain models carry, for a route that never declared
        // its own: every switched-on pair must carry the capability.
        var provs = state.data.providers || [];
        var dc = { tools: true, vision: true, reasoning: true };
        var anyHit = false;
        on.forEach(function (pair) {
          var hit = null;
          provs.forEach(function (p) {
            if (hit || pair.indexOf(p.provider_id + '/') !== 0) return;
            var mid = pair.slice(p.provider_id.length + 1);
            (p.models || []).forEach(function (m) { if (m.model_id === mid) hit = m; });
          });
          if (hit) { anyHit = true; dc.tools = dc.tools && !!hit.tools; dc.vision = dc.vision && !!hit.vision; dc.reasoning = dc.reasoning && !!hit.reasoning; }
        });
        var declared = (r.tools != null || r.vision != null || r.reasoning != null);
        state.map = {
          name: r.alias,
          strategy: r.strategy === 'first' ? 'ordered' : r.strategy,
          // The chain is shown whole: the pairs this name serves, then the ones
          // switched off, so the switch that put them there is one click back.
          selected: on.concat(off),
          off: off.slice(),
          ids: r.ids !== false,
          editing: r.alias,
          open: true,
          // The picker opens on this name's own model, every service that
          // carries it: "who else has it?" is the question an edit asks.
          q: idsOf(r.match)[0] || '',
          pair: '', caps: {}, serve: 'any', cost: 'all', minCtx: '', sort: '',
          title: r.title || '',
          desc: r.desc || '',
          ctx: r.ctx ? String(r.ctx) : '',
          priceIn: r.price_in ? String(r.price_in) : '',
          priceOut: r.price_out ? String(r.price_out) : '',
          tools: r.tools != null ? r.tools : (anyHit ? dc.tools : false),
          vision: r.vision != null ? r.vision : (anyHit ? dc.vision : false),
          reasoning: r.reasoning != null ? r.reasoning : (anyHit ? dc.reasoning : false),
          capsTouched: declared,
          bands: (r.bands || []).slice(),
          weights: Object.assign({}, r.weights || {})
        };
        render();
        var el = document.getElementById('mapName');
        if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); }
      });
    });
    each('[data-band-toggle]', function (b) {
      b.addEventListener('click', function () {
        var parts = String(b.getAttribute('data-band-toggle') || '').split('|');
        var alias = parts[0];
        var band = parts[1];
        var r = (state.data.routes || []).filter(function (x) { return x.alias === alias; })[0];
        if (!r || !band) return;
        var bands = (r.bands || []).slice();
        var at = bands.indexOf(band);
        if (at === -1) bands.push(band); else bands.splice(at, 1);
        bands = ['strong', 'mid', 'small'].filter(function (x) { return bands.indexOf(x) !== -1; });
        // The whole mapping rides along — saving bands must not quietly
        // switch back on pairs the operator switched off, or drop weights
        // and the operator's own description of the model.
        run(b, api('/panel/api/routes', {
          method: 'POST',
          body: {
            alias: r.alias, match: r.match, strategy: r.strategy,
            ids: r.ids === false ? '0' : '1',
            off: ((state.data.mapping_off || {})[alias] || []).slice(),
            weights: r.weights || {},
            bands: bands,
            title: r.title || '', desc: r.desc || '', context: r.ctx || 0,
            price_in: r.price_in || 0, price_out: r.price_out || 0,
            tools: r.tools, vision: r.vision, reasoning: r.reasoning
          }
        }).then(function () {
          toast('"' + alias + '" ' + (at === -1 ? 'attached to' : 'detached from') + ' the ' + band + ' band');
          return load();
        }));
      });
    });
    each('[data-map-del]', function (b) {
      b.addEventListener('click', function () {
        var alias = b.getAttribute('data-map-del');
        confirmThen('Delete "' + alias + '"?',
          'A client asking for that name stops resolving to these providers and falls through to the catalog or the fallback.',
          function () {
            run(b, api('/panel/api/routes/' + encodeURIComponent(alias), { method: 'DELETE' })
              .then(function () {
                // A deleted mapping must not linger as a draft that a stray
                // Save would recreate.
                if (state.map.editing === alias) {
                  state.map = { name: '', strategy: 'ordered', selected: [], off: [], ids: true, editing: '', title: '', desc: '', ctx: '', priceIn: '', priceOut: '', tools: false, vision: false, reasoning: false, capsTouched: false, weights: {}, caps: {}, serve: 'any', cost: 'all', minCtx: '', sort: '', q: '' };
                }
                toast(alias + ' deleted');
                return load();
              }));
          });
      });
    });

    each('[data-fetch-model]', function (b) {
      b.addEventListener('click', function () {
        var alias = b.getAttribute('data-fetch-model');
        if (state.fetchFor === alias) { state.fetchFor = ''; state.fetchMatches = null; render(); return; }
        run(b, api('/panel/api/routes/' + encodeURIComponent(alias) + '/fetch-model', { method: 'POST', body: {} })
          .then(function (res) {
            state.fetchFor = alias;
            state.fetchMatches = res.matches || [];
            render();
          }));
      });
    });
    each('[data-info-toggle]', function (b) {
      b.addEventListener('click', function (ev) {
        ev.preventDefault();
        ev.stopPropagation();
        var pop = b.nextElementSibling;
        if (pop && pop.classList.contains('info-pop')) pop.hidden = !pop.hidden;
      });
    });
    each('[data-col-toggle]', function (b) {
      b.addEventListener('click', function () {
        var alias = b.getAttribute('data-col-toggle');
        state.col[alias] = !(state.col[alias] === true);
        if (!state.col[alias] && state.fetchFor === alias) { state.fetchFor = ''; state.fetchMatches = null; }
        render();
      });
    });
    each('[data-chip]', function (b) {
      b.addEventListener('click', function (ev) {
        // The chip also carries its own controls (weight, on/off, arrows) in
        // the editor; only a click on the chip itself opens the details.
        if (ev.target.closest && ev.target.closest('button, input, select, textarea')) return;
        openChipPop(b.getAttribute('data-chip'));
      });
    });
    on('btnFetchClose', 'click', function () { state.fetchFor = ''; state.fetchMatches = null; render(); });
    on('btnFetchApply', 'click', function () {
      var alias = state.fetchFor;
      var r = (state.data.routes || []).filter(function (x) { return x.alias === alias; })[0];
      if (!r) return;
      var checked = [], untouched = [];
      each('.fetch-pair', function (b) { (b.checked ? checked : untouched).push(b.getAttribute('data-pair')); });
      // The pairs already in the chain keep their order; newly ticked ones
      // append after them, exactly as a fresh save in the editor would.
      var current = String(r.match || '').split(',').map(function (s) { return s.trim(); }).filter(Boolean);
      var matchList = current.filter(function (p) { return checked.indexOf(p) !== -1; })
        .concat(checked.filter(function (p) { return current.indexOf(p) === -1; }));
      if (!matchList.length) { toast('Tick at least one pair', true); return; }
      run(document.getElementById('btnFetchApply'),
        api('/panel/api/routes', { method: 'POST', body: {
          alias: alias, match: matchList.join(', '), strategy: r.strategy,
          ids: r.ids === false ? '0' : '1', off: untouched,
          title: r.title, desc: r.desc, context: r.ctx,
          price_in: r.price_in, price_out: r.price_out,
          tools: r.tools, vision: r.vision, reasoning: r.reasoning,
          weights: r.weights || {}
        } }).then(function () {
          state.fetchFor = ''; state.fetchMatches = null;
          toast('"' + alias + '" now serves from ' + matchList.length + ' provider' + (matchList.length === 1 ? '' : 's'));
          return load();
        }));
    });

    /* ---- accounts ---- */

    each('[data-user-plan]', function (b) {
      b.addEventListener('click', function () {
        var days = Number(b.getAttribute('data-days')) || 30;
        run(b, api('/panel/api/users/' + encodeURIComponent(b.getAttribute('data-user-plan')) + '/plan', {
          method: 'POST', body: { plan: 'pro', days: days }
        }).then(function (r) { toast('Pro until ' + new Date(r.expires_at).toLocaleDateString()); return load(); }));
      });
    });
    each('[data-user-free]', function (b) {
      b.addEventListener('click', function () {
        run(b, api('/panel/api/users/' + encodeURIComponent(b.getAttribute('data-user-free')) + '/plan', {
          method: 'POST', body: { plan: 'free' }
        }).then(function () { toast('Moved to the free plan'); return load(); }));
      });
    });
    each('[data-user-status]', function (b) {
      b.addEventListener('click', function () {
        var status = b.getAttribute('data-user-status');
        run(b, api('/panel/api/users/' + encodeURIComponent(b.getAttribute('data-user')) + '/status', {
          method: 'POST', body: { status: status }
        }).then(function () { toast(status === 'blocked' ? 'Account blocked' : 'Account unblocked'); return load(); }));
      });
    });
    each('[data-user-credits]', function (b) {
      b.addEventListener('click', function () {
        var id = b.getAttribute('data-user-credits');
        var raw = window.prompt('How many credits to grant? (whole number, positive)');
        if (raw === null) return;
        var amount = Math.round(Number(raw));
        if (!Number.isFinite(amount) || amount <= 0) { toast('Enter a positive whole number'); return; }
        var note = window.prompt('Note for the ledger (optional)') || '';
        run(b, api('/panel/api/users/' + encodeURIComponent(id) + '/credits', {
          method: 'POST',
          // A key per click: a retried request cannot grant twice.
          body: { amount: amount, note: note, idempotency_key: 'ui:' + id + ':' + amount + ':' + Date.now() }
        }).then(function (r) { toast(r.granted + ' credits granted'); return load(); }));
      });
    });
    each('[data-user-keys]', function (b) {
      b.addEventListener('click', function () {
        run(b, api('/panel/api/users/' + encodeURIComponent(b.getAttribute('data-user-keys')) + '/keys', {
          method: 'POST', body: {}
        }).then(function (r) { showKeyDialog(r.key); return load(); }));
      });
    });
    each('[data-user-revoke]', function (b) {
      b.addEventListener('click', function () {
        confirmThen('Revoke every key on this account?',
          'Every client that account is running stops working immediately. The account itself stays, and you can issue a fresh key here or they can from their account page.',
          function () {
            run(b, api('/panel/api/users/' + encodeURIComponent(b.getAttribute('data-user-revoke')) + '/revoke-keys', { method: 'POST' })
              .then(function (r) { toast(r.revoked + ' key(s) revoked'); return load(); }));
          });
      });
    });

    /* ---- settings ---- */

    each('[data-settingstab]', function (b) {
      b.addEventListener('click', function () { state.settingsTab = b.getAttribute('data-settingstab'); render(); });
    });
    on('btnSaveSettings', 'click', function () {
      var own = document.getElementById('ownModelsOnly');
      var hide = document.getElementById('hideUpstream');
      var ownPrism = document.getElementById('prismOwnOnly');
      run(document.getElementById('btnSaveSettings'),
        api('/panel/api/settings', { method: 'POST', body: { hedge_after_ms: val('hedgeAfterMs'), key_rotation: val('keyRotation'), own_models_only: own && own.checked ? '1' : '0', prism_own_only: ownPrism && ownPrism.checked ? '1' : '0', hide_upstream: hide && hide.checked ? '1' : '0', catalog_url: val('catalogUrl'), catalog_auto_sync_hours: val('catalogAutoSync') } })
          .then(function () { toast('Saved'); return load(); }));
    });
    on('btnSyncCatalog', 'click', function () {
      run(document.getElementById('btnSyncCatalog'),
        api('/panel/api/catalog/sync', { method: 'POST', body: { url: val('catalogUrl') } })
          .then(function (r) {
            var msg = 'Catalog synced: ' + r.providers + ' providers · ' + r.models + ' models';
            (r.joined || []).forEach(function (j) {
              msg += '. Auto-joined ' + j.added.length + ' new pair' + (j.added.length === 1 ? '' : 's') + ' to "' + j.alias + '"';
            });
            toast(msg);
            return load();
          }));
    });
    // Ticking or unticking a cap window redraws its cell at once: the operator
    // is deciding whether a ceiling applies at all, and should see "lifted"
    // appear under the number rather than only after a save.
    function paintCap(cell) {
      var box = cell.querySelector('.captoggle');
      var field = cell.querySelector('.field input');
      var now = cell.querySelector('.capnow');
      var on = !!(box && box.checked);
      var n = Number((field && field.value || '').replace(/[^0-9]/g, '')) || 0;
      cell.classList.toggle('off', !on);
      if (!now) return;
      now.textContent = !on ? 'lifted — not enforced'
        : n ? 'on · ' + fmtTokens(n) + ' per account'
        : 'on · no ceiling typed, so nothing is capped';
    }
    ['change', 'input'].forEach(function (kind) {
      document.addEventListener(kind, function (e) {
        var cell = e.target.closest && e.target.closest('.capcell');
        if (cell) paintCap(cell);
      });
    });
    on('btnSaveAccess', 'click', function () {
      var pub = document.getElementById('publicSignup');
      var hosted = document.getElementById('hostedMode');
      function capOn(key) {
        var el = document.getElementById('capOn_' + key);
        return el && el.checked ? '1' : '0';
      }
      run(document.getElementById('btnSaveAccess'),
        api('/panel/api/settings', { method: 'POST', body: {
          site_name: val('siteName'),
          public_signup: pub && pub.checked ? '1' : '0',
          hosted_mode: hosted && hosted.checked ? '1' : '0',
          free_requests_per_day: val('freeRequests'),
          free_tokens_per_day: val('freeTokens'),
          burst_rpm: val('burstRpm'),
          max_input_tokens: val('maxInput'),
          max_output_tokens: val('maxOutput'),
          keys_per_account: val('keysPerAccount'),
          pro_price_minor: val('proPrice'),
          pro_currency: val('proCurrency'),
          pro_days: val('proDays'),
          pro_tokens: val('proTokens'),
          // Each cap window sends its own ceiling and its own switch: unticking
          // the switch is what lifts a window, and the number is kept so
          // ticking it again restores the old ceiling.
          cap_h5_on: capOn('h5'), cap_h5_tokens: val('capTok_h5'),
          cap_daily_on: capOn('daily'), cap_daily_tokens: val('capTok_daily'),
          cap_weekly_on: capOn('weekly'), cap_weekly_tokens: val('capTok_weekly'),
          cap_monthly_on: capOn('monthly'), cap_monthly_tokens: val('capTok_monthly'),
          paystack_secret: val('paystackSecret')
        } }).then(function () { toast('Access settings saved'); return load(); }));
    });
    each('[data-clear-paystack]', function (b) {
      b.addEventListener('click', function () {
        confirmThen('Remove the payment configuration?',
          'Buying Pro stops working at once. Plans can still be granted by hand on the Users tab.',
          function () {
            run(b, api('/panel/api/settings', { method: 'POST', body: { clear_paystack: true } })
              .then(function () { toast('Payments switched off'); return load(); }));
          });
      });
    });
    on('btnResetHealth', 'click', function () {
      run(document.getElementById('btnResetHealth'), api('/panel/api/reset-health', { method: 'POST' })
        .then(function () { toast('Health state cleared'); return load(); }));
    });
    on('btnRevokeAll', 'click', function () {
      confirmThen('Revoke every API key?', 'Every client using this gateway stops working immediately.', function () {
        run(document.getElementById('btnRevokeAll'), api('/panel/api/keys/revoke-all', { method: 'POST' })
          .then(function (r) { toast(r.revoked + ' key(s) revoked'); return load(); }));
      });
    });
    on('btnChangePw', 'click', function () {
      run(document.getElementById('btnChangePw'), api('/panel/api/password', {
        method: 'POST', body: { current_password: val('pwCurrent'), new_password: val('pwNew') }
      }).then(function () { toast('Password changed'); return load(); }));
    });
    if (document.getElementById('dbCard')) dbRefresh();
  }

  function toggleSvc(id) {
    state.openSvc[id] = !state.openSvc[id];
    render();
  }

  // Provider names are clickable on every tab, not just Services: the overview
  // health table and the Models rows read as clickable, and the thing a name
  // click is actually for is the key pool. Expands that one service and drops
  // focus straight into its key input, so "click the name, paste the key" is
  // the whole flow. The Services search and filter are state that survives tab
  // switches, so a stale "Needs key" tick or an old query can hide the very
  // service being opened — both are cleared here, because landing on a filtered
  // list that does not contain the clicked provider looks exactly like the
  // click having done nothing.
  function openService(id) {
    state.svcSearch = '';
    state.svcFilter = '';
    state.openSvc[id] = true;
    setTab('services');
    var input = document.querySelector('[data-newkey="' + id + '"]');
    if (input) input.focus();
  }

  // The panel only ever holds MASKED keys; the server resolves each mask back
  // to the stored value it stands for. Sending the list as-is is therefore safe
  // and is what lets a key be renamed without retyping it. Note what is NOT
  // sent: the off switch travels only with the click that moves it, so a panel
  // left open on a stale pool cannot switch a key back on by renaming a
  // neighbour.
  function currentKeys(id) {
    var p = (state.data.providers || []).filter(function (x) { return x.provider_id === id; })[0];
    // The stable key id rides along so the server resolves each entry to the
    // exact credential it came from -- two keys sharing a last-four mask are
    // no longer ambiguous on save.
    return p ? p.keys.map(function (k) { return { value: k.masked, label: k.label || '', id: k.id || null }; }) : [];
  }
  function saveKeys(id, keys) {
    return api('/panel/api/provider-keys', { method: 'POST', body: { provider_id: id, keys: keys } })
      .then(function () { return load(); });
  }

  function copy(text, msg) {
    if (!text) return;
    navigator.clipboard.writeText(text).then(
      function () { toast(msg || 'Copied'); },
      function () { toast('Could not copy — select the text instead', true); });
  }

  function confirmThen(title, body, fn) {
    // <dialog> so focus trapping, Esc and the backdrop come from the platform.
    var dlg = document.createElement('dialog');
    dlg.className = 'auth-card';
    dlg.style.maxWidth = '380px';
    dlg.innerHTML = '<h1>' + esc(title) + '</h1><p class="sub">' + esc(body) + '</p>' +
      '<div style="display:flex;gap:8px;justify-content:flex-end">' +
      '<button class="secondary" data-r="no">Cancel</button><button class="danger" data-r="yes">Confirm</button></div>';
    document.body.appendChild(dlg);
    var done = function (ok) {
      if (dlg.open) dlg.close();
      if (dlg.parentNode) dlg.parentNode.removeChild(dlg);
      if (ok) fn();
    };
    dlg.querySelector('[data-r="no"]').addEventListener('click', function () { done(false); });
    dlg.querySelector('[data-r="yes"]').addEventListener('click', function () { done(true); });
    dlg.addEventListener('cancel', function (e) { e.preventDefault(); done(false); });
    if (dlg.showModal) dlg.showModal();
  }

  // A key issued for somebody else exists in readable form exactly once. This
  // is that moment; after it, only the hash is left.
  function showKeyDialog(key) {
    var dlg = document.createElement('dialog');
    dlg.className = 'auth-card';
    dlg.style.maxWidth = '460px';
    dlg.innerHTML = '<h1>New key</h1><p class="sub">Copy it now. Only a hash is stored, so this is the last time it can be shown.</p>' +
      '<pre class="code" style="word-break:break-all;white-space:pre-wrap">' + esc(key) + '</pre>' +
      '<div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px">' +
      '<button class="secondary" data-copy="' + esc(key) + '">Copy</button>' +
      '<button class="primary" data-r="ok">Done</button></div>';
    document.body.appendChild(dlg);
    var close = function () {
      if (dlg.open) dlg.close();
      if (dlg.parentNode) dlg.parentNode.removeChild(dlg);
    };
    dlg.querySelector('[data-copy]').addEventListener('click', function () { copy(key, 'Key copied'); });
    dlg.querySelector('[data-r="ok"]').addEventListener('click', close);
    dlg.addEventListener('cancel', function (e) { e.preventDefault(); close(); });
    if (dlg.showModal) dlg.showModal();
  }

  // Disables the control for the duration, so a double-click cannot issue two
  // keys or save two copies of the same credential.
  function run(btn, promise) {
    if (btn) btn.disabled = true;
    return promise.catch(function (e) { toast(e.message, true); })
      .then(function () { if (btn) btn.disabled = false; });
  }

  function on(id, ev, fn) { var el = document.getElementById(id); if (el) el.addEventListener(ev, fn); }
  function each(sel, fn) { Array.prototype.forEach.call(document.querySelectorAll(sel), fn); }
  function val(id) { var el = document.getElementById(id); return el ? el.value.trim() : ''; }

  /* ================= live updates ================= */

  // SSE is the primary channel; polling is the fallback, not an optimisation.
  // A Worker isolate can be recycled under an open stream, and a proxy in front
  // of the gateway may buffer SSE into uselessness — the panel has to keep
  // working in both cases without anyone noticing.
  var reloadTimer = null;
  function scheduleReload() {
    if (reloadTimer) return;
    reloadTimer = setTimeout(function () { reloadTimer = null; refresh(); }, 250);
  }
  // A background refresh must never clobber the admin mid-edit. render()
  // replaces every node in the view, so a refresh landing while a key is being
  // pasted throws away the text AND the caret — with the 10s poll and live
  // events both re-rendering, that made the key fields feel uneditable. When a
  // field has focus the payload is still taken into state, but the DOM is left
  // alone until the field is left; the deferred render then shows the fresh
  // state. Focus and everything typed survive.
  var heldRender = null;
  function deferRenderWhileEditing(field) {
    if (heldRender === field) return;
    heldRender = field;
    field.addEventListener('blur', function () {
      if (heldRender !== field) return;
      heldRender = null;
      render();
    }, { once: true });
  }
  function editingInView() {
    var active = document.activeElement;
    var view = document.getElementById('view');
    return !!active && !!view && active !== document.body && view.contains(active) &&
      (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA' || active.tagName === 'SELECT');
  }
  function refresh() {
    return api('/panel/api/state').then(function (d) {
      // Nothing changed, nothing to repaint. SSE fires 'changed' for every
      // logged request, so without this the panel rebuilt itself mid-chat.
      var raw = null;
      try { raw = JSON.stringify(d); } catch (_) { /* fall through and render */ }
      if (raw && raw === lastRaw) return;
      lastRaw = raw;
      state.data = d;
      if (editingInView()) {
        deferRenderWhileEditing(document.activeElement);
        if (state.tab === 'activity') refreshLogs();
        return;
      }
      render();
      if (state.tab === 'activity') refreshLogs();
    }).catch(function () { /* a background refresh must fail silently */ });
  }
  function setConn(mode) {
    if (state.conn === mode) return;
    state.conn = mode;
    var el = document.getElementById('connDot');
    if (!el) return;
    el.className = 'conn ' + mode;
    el.title = mode === 'live' ? 'Live updates connected' : 'Live updates unavailable — polling every 10s';
    el.querySelector('span:last-child').textContent = mode === 'live' ? 'LIVE' : 'POLLING';
  }
  function openEvents() {
    if (typeof EventSource === 'undefined') return;
    var es;
    try { es = new EventSource('/panel/events'); } catch (_) { return; }
    es.addEventListener('hello', function () { setConn('live'); });
    es.addEventListener('changed', function () { scheduleReload(); });
    es.onerror = function () { setConn('poll'); };
  }

  /* ================= boot ================= */

  each('.nav button', function (b) {
    b.addEventListener('click', function () { setTab(b.getAttribute('data-tab')); });
  });
  on('btnLogout', 'click', function () {
    var f = document.createElement('form');
    f.method = 'POST'; f.action = '/panel/logout';
    document.body.appendChild(f); f.submit();
  });
  on('btnMenu', 'click', function () {
    document.getElementById('rail').classList.toggle('open');
    document.getElementById('backdrop').classList.toggle('visible');
  });
  on('backdrop', 'click', function () {
    document.getElementById('rail').classList.remove('open');
    document.getElementById('backdrop').classList.remove('visible');
  });

  setInterval(function () { if (!document.hidden) refresh(); }, 10000);
  openEvents();
  // A reload keeps the tab it was on: the URL says which, and the nav button
  // is marked before the first paint so the rail does not flash the Overview.
  var bootTab = tabFromUrl();
  if (bootTab) {
    state.tab = bootTab;
    each('.nav button', function (b) { b.classList.toggle('active', b.getAttribute('data-tab') === bootTab); });
  }
  load();
})();
`;
