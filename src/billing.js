// Paying for Pro.
//
// Paystack is the provider because it takes card and M-Pesa on one account,
// which is what this gateway's audience actually pays with. Nothing here is
// Paystack-specific beyond the three endpoints and the signature header, so a
// different provider is a second module rather than a rewrite.
//
// The rule this module exists to enforce: a plan is extended by a payment that
// the PROVIDER confirms, never by the browser coming back to a success URL. The
// callback and the webhook both verify on the server, and both are idempotent
// because either can arrive first, twice, or not at all.
import { clockNow } from "./lib/clock.js";
import { randomHex, timingSafeEqual } from './lib/crypto.js';
import { HttpError } from './auth.js';
import * as repo from './store/repo.js';
import { priceLabel } from './plans.js';

const API = 'https://api.paystack.co';

export function paystackConfigured(access) {
  return !!(access && access.paystack_secret);
}

/* ---------------- checkout ---------------- */

// The order row is written BEFORE the provider is called: an abandoned
// checkout should be visible in the panel rather than invisible, and the
// reference it carries is how a later webhook finds the account.
export async function startCheckout(store, access, user, origin) {
  if (!paystackConfigured(access)) {
    throw new HttpError(503, 'payments are not set up on this gateway yet — ask the operator for access', 'billing_unconfigured');
  }
  const days = access.pro_days | 0;
  const amount = access.pro_price_minor | 0;
  const currency = String(access.pro_currency || 'USD').toUpperCase();
  const id = 'ord_' + randomHex(8);
  const reference = 'tmx_' + randomHex(8);

  await repo.insertOrder(store, {
    id, user_id: user.id, plan: 'pro', days, amount_minor: amount, currency,
    provider: 'paystack', reference, status: 'pending'
  });

  // Self-hosted behind a proxy, `origin` can be wrong; the callback is also
  // checked against the stored order, so a bad callback URL costs a redirect,
  // not a payment.
  const callbackUrl = origin + '/billing/callback';
  let json;
  try {
    const res = await fetch(API + '/transaction/initialize', {
      method: 'POST',
      headers: { authorization: 'Bearer ' + access.paystack_secret, 'content-type': 'application/json' },
      body: JSON.stringify({
        email: user.email,
        amount,
        currency,
        reference,
        callback_url: callbackUrl,
        metadata: { user_id: user.id, order_id: id, plan: 'pro', days }
      })
    });
    json = await res.json().catch(() => ({}));
    if (!res.ok || !json || json.status !== true || !json.data || !json.data.authorization_url) {
      throw new Error((json && json.message) || ('HTTP ' + res.status));
    }
  } catch (err) {
    throw new HttpError(502, 'the payment provider could not start the checkout: ' + err.message, 'billing_error');
  }

  return { url: json.data.authorization_url, reference, orderId: id, amount, currency, days };
}

/* ---------------- confirmation ---------------- */

async function verifyReference(access, reference) {
  const res = await fetch(API + '/transaction/verify/' + encodeURIComponent(reference), {
    headers: { authorization: 'Bearer ' + access.paystack_secret }
  }).catch((err) => { throw new HttpError(502, 'could not reach the payment provider: ' + err.message, 'billing_error'); });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || !json || json.status !== true || !json.data) {
    throw new HttpError(502, 'the payment provider did not recognise that reference', 'billing_error');
  }
  return json.data;
}

// Extends from whichever is later: now, or what is left of the current plan.
// Buying twice in a row must stack, not restart.
export async function extendPlan(store, userId, days) {
  const user = await repo.getUserById(store, userId);
  if (!user) throw new HttpError(404, 'no such account');
  const current = Date.parse(user.plan_expires_at || '');
  const base = Math.max(clockNow(), Number.isFinite(current) ? current : 0);
  const expires = new Date(base + Math.max(1, days | 0) * 86400000).toISOString();
  await repo.updateUserPlan(store, userId, 'pro', expires);
  return expires;
}

// Activates what the provider says was actually paid for. The amount is checked
// against the order, so a ten-cent test charge cannot buy a year of Pro.
export async function confirmPayment(store, access, reference) {
  if (!paystackConfigured(access)) throw new HttpError(503, 'payments are not configured', 'billing_unconfigured');
  const data = await verifyReference(access, reference);
  if (String(data.status) !== 'success') {
    throw new HttpError(402, 'that payment was not completed (' + (data.status || 'unknown') + ')', 'billing_unpaid');
  }
  const order = await repo.getOrderByReference(store, reference);
  if (!order) throw new HttpError(404, 'that payment does not belong to an order here', 'billing_unknown_order');
  if (order.status === 'paid') {
    const user = await repo.getUserById(store, order.user_id);
    return { order, expires_at: user ? user.plan_expires_at : null, already: true };
  }
  const paid = Number(data.amount) || 0;
  if (paid < (order.amount_minor | 0)) {
    throw new HttpError(402, 'the amount paid (' + paid + ') is less than the order (' + order.amount_minor + ')', 'billing_underpaid');
  }
  await repo.markOrderPaid(store, order.id, reference);
  const expires = await extendPlan(store, order.user_id, order.days);
  return { order, expires_at: expires, already: false };
}

/* ---------------- webhook ---------------- */

// HMAC-SHA512 over the exact bytes received, hex, in `x-paystack-signature`.
// The raw body matters: re-serialising the JSON would change the bytes and the
// signature would never match.
async function hmacSha512Hex(secret, message) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-512' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(message));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function handleWebhook(store, access, rawBody, signature) {
  if (!paystackConfigured(access)) throw new HttpError(503, 'payments are not configured', 'billing_unconfigured');
  const expected = await hmacSha512Hex(access.paystack_secret, rawBody);
  if (!timingSafeEqual(String(signature || '').toLowerCase(), expected)) {
    throw new HttpError(401, 'bad webhook signature', 'billing_bad_signature');
  }
  let event;
  try { event = JSON.parse(rawBody); } catch (_) { throw new HttpError(400, 'webhook body is not JSON'); }
  if (!event || event.event !== 'charge.success' || !event.data) return { ignored: true };

  const reference = String(event.data.reference || '');
  const order = reference ? await repo.getOrderByReference(store, reference) : null;
  // An order this gateway never wrote is ignored rather than activated: the
  // webhook is signed, but it is not an instruction to trust arbitrary content.
  if (!order) return { ignored: true };
  if (order.status === 'paid') return { already: true };

  const paid = Number(event.data.amount) || 0;
  if (paid < (order.amount_minor | 0)) return { ignored: true };
  await repo.markOrderPaid(store, order.id, reference);
  await extendPlan(store, order.user_id, order.days);
  return { activated: true, user_id: order.user_id, days: order.days };
}

// What the pricing page and the account page say the plan costs.
export function proPriceLabel(access) {
  return priceLabel(access.pro_price_minor, access.pro_currency);
}
