// What a plan allows, in one place.
//
// Every number here is overridable from the admin panel (Settings → Access) and
// the prices and limits a visitor sees on the pricing page are rendered from the
// same object that enforces them, so the page cannot drift out of date with the
// code -- or, worse, advertise something the gateway does not do.

// The defaults are deliberately conservative, because they ration a shared free
// tier rather than a paid allowance: one caller spending the budget everyone
// else is using is the failure mode being prevented.
import { clockNow } from "./lib/clock.js";
export const ACCESS_DEFAULTS = {
  // The name the public site carries. Set it to the brand this gateway is sold
  // under; the panel keeps calling itself TierMux Gateway.
  site_name: 'TierMux Gateway',
  // PRIVATE BY DEFAULT. A gateway is a router first: unless the operator
  // opens signups (Settings → Access), the storefront -- pricing, signup, the
  // sell-side nav -- does not exist, and keys are issued by the operator.
  // Flipping this to '1' turns the public site into a storefront.
  public_signup: '0',
  free_requests_per_day: 5000,
  // The number a visitor is told, and the number the plan enforces. It matches
  // the account's daily token cap below on a fresh install, so the two figures
  // a customer can read never disagree.
  free_tokens_per_day: 1000000,
  // Per IP address, across every account that address uses. Stops one machine
  // from crowding the endpoint without punishing shared offices.
  burst_rpm: 100,
  // Per-request ceilings for every plan (the operator can change both in
  // Settings -> Access; 0 lifts the check). 128k input covers a full repo or a
  // long agent transcript, 32k output leaves room for a long answer instead of
  // clamping at 8k. Still a cap, not the model's window: a single request must
  // not be able to drain a provider's whole daily quota.
  max_input_tokens: 128000,
  max_output_tokens: 32000,
  // ONE key per account. A key is the account's credential, not an allowance:
  // a second one changes nothing a quota can see (usage is summed per account),
  // and the CRUD a customer actually needs -- rotate, rename, revoke -- works on
  // the single key in place. An operator who wants more raises this.
  keys_per_account: 1,
  // Minor units, the way the payment provider counts money: 900 = $9.00,
  // 500000 = ₦5,000.
  pro_price_minor: 900,
  pro_currency: 'USD',
  pro_days: 30,
  pro_tokens: 30000000,
  signups_per_hour: 12,
  // Hosted service switches. Both default to the self-hosted behaviour, so an
  // existing install is never silently turned into a hosted one.
  hosted_mode: '0',
  public_model_aliases: '0',
  // Band access per plan. Free is clamped to the cheaper bands by default;
  // no setting can hand Free a band its default did not include except
  // frontier, which is never accepted for Free.
  free_bands: 'small,mid',
  pro_bands: 'small,mid,strong',
  // Free-first scheduling: effective-free upstreams are tried before paid
  // ones whenever the pool has them.
  free_first: '1',
  // Share of the global free pool withheld from Free-plan traffic so Pro and
  // the operator still have capacity when many free accounts are busy.
  free_pool_reserve_pct: 25,
  // USD per UTC day across customer paid-reserve traffic. '0' (or anything
  // invalid) disables the paid reserve entirely -- it never fails open.
  paid_daily_usd_cap: '0',
  // May a slow free attempt be raced with a paid one? Off by default: a slow
  // free answer must never quietly become a paid one.
  hedge_to_paid: '0',
  // Ordered band rules and the normalized-key quality map, stored as JSON
  // text exactly as the panel saves them.
  band_rules: '[]',
  quality_map: '{}',
  // ---- account-wide token caps -------------------------------------------
  // Four rolling windows, each with its own ceiling and its own switch. The cap
  // is the account's, not the plan's: it is what the operator hands out when the
  // answer to "how much may one person spend" is a number rather than a plan.
  // A switch set to '0' lifts that window entirely ("egula uthay fela jabe") --
  // it is not a zero ceiling, it is no ceiling, and the window stops being
  // enforced, counted or shown.
  //
  // Daily is the one that is on out of the box, at the 1M the storefront
  // advertises; the shorter and longer ones are opt-in.
  cap_h5_on: '0',
  cap_h5_tokens: 0,
  cap_daily_on: '1',
  cap_daily_tokens: 1000000,
  cap_weekly_on: '0',
  cap_weekly_tokens: 0,
  cap_monthly_on: '0',
  cap_monthly_tokens: 0,
  // Credits, in whole credits. Exact rates are a business decision; the shape
  // is { input_per_1k: { band: n }, output_per_1k: { band: n } }.
  credit_rates: '{}',
  pro_included_credits: 0,
  free_trial_credits: 0
};

const NUMBERS = {
  free_requests_per_day: [0, 10000000],
  free_tokens_per_day: [0, 1000000000],
  burst_rpm: [0, 100000],
  max_input_tokens: [0, 20000000],
  max_output_tokens: [0, 1000000],
  keys_per_account: [1, 100],
  pro_price_minor: [0, 100000000],
  pro_days: [1, 3650],
  pro_tokens: [0, 100000000000],
  signups_per_hour: [0, 10000],
  cap_h5_tokens: [0, 1000000000000],
  cap_daily_tokens: [0, 1000000000000],
  cap_weekly_tokens: [0, 1000000000000],
  cap_monthly_tokens: [0, 1000000000000],
  free_pool_reserve_pct: [0, 90],
  pro_included_credits: [0, 100000000],
  free_trial_credits: [0, 100000000]
};

// Window each plan's budget is measured over. A rolling window rather than a
// calendar day: capacity returns through the day instead of all at once at
// midnight, and a caller who spends their budget at 23:50 is not handed a fresh
// one ten minutes later.
export const FREE_WINDOW_HOURS = 24;
export const PRO_WINDOW_HOURS = 24 * 30;

function num(raw, fallback, min, max) {
  const n = Number(raw);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
}

// The account token-cap windows, shortest first.
//
// `hours` is what the accounting asks for: usage lives in hourly buckets, so
// every window is a range of whole hours and one query answers all four. The
// label is what a customer reads next to the meter, the key is what the setting
// row is called (cap_<key>_tokens / cap_<key>_on).
//
// Monthly is 30 days rather than a calendar month: a rolling window has no
// month boundary to argue about, and the bucket prune keeps 32 days, which is
// what makes it answerable at all.
export const CAP_WINDOWS = [
  { key: 'h5', hours: 5, label: '5 hours', short: '5h' },
  { key: 'daily', hours: 24, label: '24 hours', short: '24h' },
  { key: 'weekly', hours: 24 * 7, label: '7 days', short: '7d' },
  { key: 'monthly', hours: 24 * 30, label: '30 days', short: '30d' }
];

// The quality bands, strongest first. Public model names are never these --
// they are internal routing tiers -- but plans are expressed in them.
export const BANDS = ['frontier', 'strong', 'mid', 'small'];

// A comma-separated band list from settings. Anything malformed -- garbage,
// an unknown band, an empty list, or a band this caller may not grant --
// falls back to the default WHOLE list rather than to a widened one.
export function parseBands(raw, fallback, { allowFrontier = true } = {}) {
  const list = String(raw == null ? '' : raw).split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
  const def = BANDS.filter((b) => String(fallback == null ? '' : fallback).toLowerCase().split(',').map((s) => s.trim()).indexOf(b) !== -1);
  if (!list.length) return def;
  if (list.some((b) => BANDS.indexOf(b) === -1)) return def;
  if (!allowFrontier && list.indexOf('frontier') !== -1) return def;
  return BANDS.filter((b) => list.indexOf(b) !== -1);
}

// The highest allowed band at or below what the request asked for: a Free
// caller asking for frontier work is served mid, never strong.
export function clampBand(requested, allowed) {
  // Canonical order (strongest first) whatever order the caller listed them in:
  // the fallback below must be the WEAKEST allowed band, not whichever happened
  // to be last in an array.
  const list = BANDS.filter((b) => (Array.isArray(allowed) && allowed.length ? allowed : BANDS).indexOf(b) !== -1);
  const at = BANDS.indexOf(String(requested || ''));
  if (at === -1) return list.indexOf('mid') !== -1 ? 'mid' : list[0];
  for (let i = at; i < BANDS.length; i++) if (list.indexOf(BANDS[i]) !== -1) return BANDS[i];
  // Asked for something below every allowed band: the weakest allowed one.
  return list[list.length - 1];
}

export function allowedBandsFor(plan, access) {
  if (!access) return BANDS;
  return plan === 'pro' ? access.proBandList : access.freeBandList;
}

function boolStr(raw, fallback) {
  if (raw === undefined || raw === null) return fallback;
  const s = String(raw).trim().toLowerCase();
  if (s === '1' || s === 'true' || s === 'on' || s === 'yes') return '1';
  if (s === '0' || s === 'false' || s === 'off' || s === 'no' || s === '') return '0';
  return fallback;
}

// A non-negative decimal string, or '0' -- which disables the thing it caps.
// Never rounds a typo up into a budget.
export function usdCap(raw) {
  const s = String(raw == null ? '' : raw).trim();
  if (!/^\d+(\.\d+)?$/.test(s)) return '0';
  return Number(s) > 0 ? s : '0';
}

// Settings arrive as strings from a flat key/value table; this is the single
// place they become the numbers the quota engine uses.
export function accessSettings(settings = {}) {
  const out = {};
  for (const [key, [min, max]] of Object.entries(NUMBERS)) {
    out[key] = num(settings[key], ACCESS_DEFAULTS[key], min, max);
  }
  out.public_signup = settings.public_signup === undefined ? ACCESS_DEFAULTS.public_signup : String(settings.public_signup);
  out.site_name = String(settings.site_name || ACCESS_DEFAULTS.site_name).slice(0, 48);
  // Write-only: it is never sent back to the panel, only read here.
  out.paystack_secret = String(settings.paystack_secret || '');
  out.hosted_mode = boolStr(settings.hosted_mode, ACCESS_DEFAULTS.hosted_mode);
  out.public_model_aliases = boolStr(settings.public_model_aliases, ACCESS_DEFAULTS.public_model_aliases);
  out.free_first = boolStr(settings.free_first, ACCESS_DEFAULTS.free_first);
  // Whether the operator ever saved it: an untouched install keeps the old
  // routing order, a hosted one gets free-first by default.
  out.free_first_set = settings.free_first !== undefined;
  out.hedge_to_paid = boolStr(settings.hedge_to_paid, ACCESS_DEFAULTS.hedge_to_paid);
  // Each cap window: on/off is what the operator ticked, the ceiling is a
  // number they typed. A window switched off keeps its number (so flipping it
  // back on does not lose it) but gates nothing.
  for (const w of CAP_WINDOWS) {
    out['cap_' + w.key + '_on'] = boolStr(settings['cap_' + w.key + '_on'], ACCESS_DEFAULTS['cap_' + w.key + '_on']);
  }
  out.freeBandList = parseBands(settings.free_bands, ACCESS_DEFAULTS.free_bands, { allowFrontier: false });
  out.proBandList = parseBands(settings.pro_bands, ACCESS_DEFAULTS.pro_bands);
  out.free_bands = out.freeBandList.join(',');
  out.pro_bands = out.proBandList.join(',');
  out.paid_daily_usd_cap = usdCap(settings.paid_daily_usd_cap);
  out.band_rules = String(settings.band_rules == null ? ACCESS_DEFAULTS.band_rules : settings.band_rules);
  out.quality_map = String(settings.quality_map == null ? ACCESS_DEFAULTS.quality_map : settings.quality_map);
  out.credit_rates = String(settings.credit_rates == null ? ACCESS_DEFAULTS.credit_rates : settings.credit_rates);
  return out;
}

// The cap windows as they stand, one row per window, enabled or not.
//
// `enabled` is the only thing enforcement reads: on but set to 0 means the
// operator ticked a switch without typing a ceiling, which caps nothing -- the
// same as leaving it off, and said that way so a meter is never drawn against
// a limit of zero.
export function tokenCaps(access) {
  const a = access || accessSettings({});
  return CAP_WINDOWS.map((w) => {
    const on = String(a['cap_' + w.key + '_on'] || '0') === '1';
    const limit = Number(a['cap_' + w.key + '_tokens']) || 0;
    return {
      key: w.key,
      hours: w.hours,
      label: w.label,
      short: w.short,
      on,
      limit,
      enabled: on && limit > 0
    };
  });
}

// Only what is actually enforced: the windows a caller can be stopped by.
export function activeCaps(access) {
  return tokenCaps(access).filter((w) => w.enabled);
}

// The plan actually in effect. A lapsed Pro is Free, and says so everywhere --
// no job demotes it, so nothing can forget to.
export function planOf(user, nowMs = clockNow()) {
  if (!user) return 'free';
  if (String(user.plan || 'free') !== 'pro') return 'free';
  const expires = Date.parse(user.plan_expires_at || '');
  return Number.isFinite(expires) && expires > nowMs ? 'pro' : 'free';
}

export function limitsFor(plan, access) {
  if (plan === 'pro') {
    return {
      window_hours: PRO_WINDOW_HOURS,
      // 0 means unlimited: Pro has no daily request quota, only the fair-use
      // token ceiling over its 30-day window.
      requests_per_window: 0,
      tokens_per_window: access.pro_tokens,
      max_input_tokens: access.max_input_tokens,
      max_output_tokens: access.max_output_tokens
    };
  }
  return {
    window_hours: FREE_WINDOW_HOURS,
    requests_per_window: access.free_requests_per_day,
    tokens_per_window: access.free_tokens_per_day,
    max_input_tokens: access.max_input_tokens,
    max_output_tokens: access.max_output_tokens
  };
}

// Money as a human reads it, from minor units.
export function priceLabel(minor, currency) {
  const n = (Number(minor) || 0) / 100;
  const c = String(currency || 'USD').toUpperCase();
  const sym = { USD: '$', EUR: '€', GBP: '£', NGN: '₦', KES: 'KSh ', GHS: 'GH₵ ', ZAR: 'R ' }[c];
  if (sym) return sym + (c === 'KES' || c === 'GHS' ? n.toLocaleString(undefined, { maximumFractionDigits: 0 }) : n.toFixed(n % 1 ? 2 : 0));
  return n.toFixed(n % 1 ? 2 : 0) + ' ' + c;
}

export function compact(n) {
  const v = Number(n) || 0;
  if (v >= 1e9) return (Math.round(v / 1e7) / 100) + 'B';
  if (v >= 1e6) return (Math.round(v / 1e5) / 10) + 'M';
  if (v >= 1e4) return Math.round(v / 1e3) + 'k';
  if (v >= 1e3) return (Math.round(v / 100) / 10) + 'k';
  return String(v);
}
