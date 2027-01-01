// Panel HTML. Three pages: install (first run only), login, and the dashboard.
import { STYLES } from './styles.js';
import { CLIENT } from './client.js';

// Applied before first paint so a dark-theme user never sees a white flash.
const THEME_BOOT = `
try {
  var t = localStorage.getItem('tmxg-theme');
  if (t === 'light' || t === 'dark') document.documentElement.setAttribute('data-theme', t);
} catch (e) {}
`;

const THEME_TOGGLE = `
(function () {
  var btn = document.getElementById('btnTheme');
  if (!btn) return;
  function current() {
    // Dark-first: with no explicit choice the page is dark unless the OS asks
    // for light. Asking about prefers-color-scheme: dark here would report
    // 'light' on a no-preference machine while the page renders dark, and the
    // toggle's first click would then appear to do nothing.
    return document.documentElement.getAttribute('data-theme') ||
      (window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark');
  }
  function paint() { btn.textContent = current() === 'dark' ? '\\u2600' : '\\u263D'; }
  btn.onclick = function () {
    var next = current() === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    try { localStorage.setItem('tmxg-theme', next); } catch (e) {}
    paint();
  };
  paint();
})();
`;

function shell(title, body, scripts) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<script>${THEME_BOOT}</script>
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark">
<meta name="robots" content="noindex, nofollow">
<title>${title}</title>
<style>${STYLES}</style>
</head>
<body>
${body}
<script>${scripts || ''}</script>
</body>
</html>`;
}

export function installPage() {
  return shell('Install · TierMux Gateway', `
<div class="auth-wrap">
  <form class="auth-card" method="POST" action="/panel/install">
    <div class="auth-brand"><div class="brand-eyebrow">TIERMUX</div><div class="brand-name">Gateway</div></div>
    <h1>Install this gateway</h1>
    <p class="sub">One admin account per install. This page stops working the moment the account exists, so nobody can claim it after you.</p>
    <p class="sub">Nothing to point it at: every service starts empty and you fill it under Services with the endpoints you subscribe to. The catalog reference refreshes on its own schedule when you want new models discovered automatically.</p>
    <label class="field">Admin username<input name="username" required minlength="3" autocomplete="username" autofocus></label>
    <label class="field">Password<input name="password" type="password" required minlength="10" autocomplete="new-password" placeholder="at least 10 characters"></label>
    <button class="primary" type="submit">Create admin and sign in</button>
    <div class="auth-note">
      Your provider keys, API keys, prompts and responses stay on this deployment. The only request the
      gateway makes on its own is the optional catalog reference refresh (every 6 hours by default);
      inference only talks to the services you add under Services.
    </div>
  </form>
</div>`, THEME_TOGGLE);
}

export function loginPage(error, next) {
  return shell('Sign in · TierMux Gateway', `
<div class="auth-wrap">
  <form class="auth-card" method="POST" action="/panel/login">
    <div class="auth-brand"><div class="brand-eyebrow">TIERMUX</div><div class="brand-name">Gateway</div></div>
    <h1>Sign in</h1>
    <p class="sub">Sign in to manage provider keys, API keys and routing.</p>
    ${error ? '<div class="auth-error" role="alert">Invalid username or password.</div>' : ''}
    ${next ? `<input type="hidden" name="next" value="${String(next).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')}">` : ''}
    <label class="field">Username<input name="username" required autocomplete="username" autofocus></label>
    <label class="field">Password<input name="password" type="password" required autocomplete="current-password"></label>
    <button class="primary" type="submit">Sign in</button>
  </form>
</div>`, THEME_TOGGLE);
}

const NAV_GROUPS = [
  {
    label: '',
    items: [
      ['overview', 'Dashboard', '<rect x="2" y="2" width="6" height="6" rx="1.2"/><rect x="10" y="2" width="6" height="6" rx="1.2"/><rect x="2" y="10" width="6" height="6" rx="1.2"/><rect x="10" y="10" width="6" height="6" rx="1.2"/>']
    ]
  },
  {
    label: 'Prism Router',
    items: [
      ['services', 'Providers', '<rect x="2" y="2.5" width="14" height="5.5" rx="1.4"/><rect x="2" y="10" width="14" height="5.5" rx="1.4"/><circle cx="5" cy="5.25" r=".9" fill="currentColor" stroke="none"/><circle cx="5" cy="12.75" r=".9" fill="currentColor" stroke="none"/>'],
      ['models', 'Models', '<path d="M9 2 2 5.5v7L9 16l7-3.5v-7L9 2Z"/><path d="M2 5.5 9 9l7-3.5"/><path d="M9 9v7"/>'],
      ['router', 'Routing', '<circle cx="9" cy="9" r="2.4"/><circle cx="3" cy="4" r="1.5"/><circle cx="15" cy="4" r="1.5"/><circle cx="3" cy="14" r="1.5"/><circle cx="15" cy="14" r="1.5"/><path d="M4.2 5.1 7.2 7.5M13.8 5.1 10.8 7.5M4.2 12.9 7.2 10.5M13.8 12.9 10.8 10.5"/>']
    ]
  },
  {
    label: 'Access',
    items: [
      ['connect', 'API Keys', '<circle cx="6.2" cy="11.8" r="3.4"/><path d="M8.7 9.3 15.5 2.5"/><path d="M12.5 5.5 14.8 7.8"/>'],
      ['users', 'Users', '<circle cx="6.8" cy="6" r="2.5"/><path d="M2.2 15.2c.5-2.6 2.3-4 4.6-4s4.1 1.4 4.6 4"/><circle cx="13.4" cy="6.6" r="2"/><path d="M13.6 11.2c1.9.2 3.2 1.5 3.6 3.7"/>'],
      ['playground', 'Playground', '<path d="M7 2.5 3.5 10h3.6L6 15.5 12.5 7.5H9L10.2 2.5Z"/>']
    ]
  },
  {
    label: 'System',
    items: [
      ['activity', 'Logs', '<path d="M2 10h3l2.2-5.5L10.8 13 13 10h3"/>'],
      ['reports', 'Reports', '<path d="M3 3v14h14"/><path d="m6 12 3-3 3 2 4-6"/>'],
      ['settings', 'Settings', '<line x1="2" y1="5" x2="16" y2="5"/><circle cx="6" cy="5" r="1.6" fill="currentColor" stroke="none"/><line x1="2" y1="9" x2="16" y2="9"/><circle cx="12" cy="9" r="1.6" fill="currentColor" stroke="none"/><line x1="2" y1="13" x2="16" y2="13"/><circle cx="8" cy="13" r="1.6" fill="currentColor" stroke="none"/>']
    ]
  }
];

function navButtons() {
  let first = true;
  return NAV_GROUPS.map(({ label, items }) => {
    const head = label ? `<div class="nav-group">${label}</div>` : '';
    const btns = items.map(([tab, name, path]) => {
      const cls = first ? ' class="active"' : '';
      first = false;
      return `<button data-tab="${tab}"${cls}>` +
        `<svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${path}</svg>` +
        `<span>${name}</span><span class="tally"></span></button>`;
    }).join('');
    return `<div class="nav-section">${head}${btns}</div>`;
  }).join('');
}

export function dashboardPage() {
  return shell('TierMux Gateway', `
<div class="shell">
  <div class="backdrop" id="backdrop"></div>
  <aside class="rail" id="rail">
    <div class="brand">
      <div class="brand-mark" aria-hidden="true">P</div>
      <div class="brand-copy">
        <div class="brand-eyebrow">PRISM ROUTER</div>
        <div class="brand-name">TierMux</div>
      </div>
    </div>
    <nav class="nav">${navButtons()}</nav>
    <div class="rail-foot">
      <div class="rail-user">
        <span class="rail-avatar" id="railAvatar">A</span>
        <span class="rail-name" id="railName">admin</span>
      </div>
      <span class="conn poll" id="connDot" title="Live updates unavailable — polling every 10s"><span class="dot"></span><span>POLLING</span></span>
      <div class="rail-actions">
        <button class="ghost icon-btn" id="btnTheme" type="button" aria-label="Toggle colour theme" title="Toggle colour theme">&#9789;</button>
        <button class="ghost" id="btnLogout" type="button">Sign out</button>
      </div>
    </div>
  </aside>
  <div class="content">
    <div class="topbar">
      <button class="ghost icon-btn" id="btnMenu" type="button" aria-label="Toggle menu">&#9776;</button>
      <span class="topbar-title">TierMux</span>
    </div>
    <div id="view"></div>
  </div>
</div>
<div id="toasts"></div>`, THEME_TOGGLE + CLIENT);
}
