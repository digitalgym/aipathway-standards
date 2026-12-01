/**
 * Win-Back List: the list itself. Who has gone quiet, ranked by what they
 * used to spend, one short drafted email each, and the release a named person
 * gives before anything is sent.
 *
 * build.mjs publishes the Monday report to AIP-BS-RECURRING-REPORT. That
 * standard's world has no port for a customer row, a draft or a send, so this
 * file holds those steps and winback.test.mjs proves them against a recorded
 * fake store. Everything still goes through the ports it is handed.
 *
 * The rules this file keeps:
 *
 *   - Gone quiet is worked out from the customer's own order history: their
 *     usual gap is the median gap between their real order dates, and they
 *     have gone quiet when the time since their last order is more than
 *     `quietFactor` times that gap. Nothing is guessed. A customer with fewer
 *     than `minOrders` counted orders did not buy regularly and is not listed.
 *   - Ranked by past spend from real orders: order totals less refunds,
 *     cancelled orders left out.
 *   - Only customers with email marketing consent (Shopify
 *     `email_marketing_consent.state` "subscribed", or the store's
 *     equivalent). Left out, each with its reason: no consent, unsubscribed,
 *     a refund or complaint still open, already emailed in this quiet spell,
 *     an open exception, and (at release) anyone who ordered since the list
 *     was built.
 *   - Every draft names the store as the sender and carries the store's
 *     working unsubscribe link (Spam Act 2003). No draft offers a discount, a
 *     code or free shipping: an offer is a person's call.
 *   - One email per customer per quiet spell. A spell is keyed on the
 *     customer's id and their last order id, so a new order starts a new one.
 *   - Nothing is sent that a named person did not release. The people who may
 *     release a batch, and the person who owns exceptions, come from the
 *     settings list the store owns. That can be someone at the store or
 *     someone at the agency acting for it. Each release records the person's
 *     name and organisation.
 *   - A send counts only when its message_id reads back from the mail system.
 *     No id back raises an exception to the named owner.
 */

const DAY = 86_400_000;

export const DEFAULTS = { quietFactor: 2, minOrders: 3 };

/** Words a draft must never carry. An offer stays with a person. */
export const OFFER_RE = /\b(discounts?|coupons?|promo|codes?|vouchers?|sale|deals?|free (shipping|delivery|postage))\b|\d+\s?%|\bper ?cent off\b|\$\s?\d+ off\b/i;

const time = (d) => new Date(d).getTime();
const round2 = (n) => Math.round(n * 100) / 100;

/** The orders that count: not cancelled, not fully refunded, with a real date. */
export function countedOrders(orders) {
  return (orders ?? [])
    .filter((o) => !o.cancelled && o.placedAt && Number.isFinite(time(o.placedAt)))
    .filter((o) => (o.total ?? 0) - (o.refunded ?? 0) > 0)
    .sort((a, b) => time(a.placedAt) - time(b.placedAt));
}

/** The median gap in days between consecutive orders. Null with fewer than two orders. */
export function usualGapDays(orders) {
  const o = countedOrders(orders);
  if (o.length < 2) return null;
  const gaps = [];
  for (let i = 1; i < o.length; i++) gaps.push((time(o[i].placedAt) - time(o[i - 1].placedAt)) / DAY);
  gaps.sort((a, b) => a - b);
  const mid = Math.floor(gaps.length / 2);
  return gaps.length % 2 ? gaps[mid] : (gaps[mid - 1] + gaps[mid]) / 2;
}

/** Where one customer stands, from their orders alone. */
export function assess(orders, now, settings = {}) {
  const { quietFactor, minOrders } = { ...DEFAULTS, ...settings };
  const o = countedOrders(orders);
  const pastSpend = round2(o.reduce((s, x) => s + (x.total ?? 0) - (x.refunded ?? 0), 0));
  if (o.length < minOrders) return { regular: false, quiet: false, orders: o.length, pastSpend };
  const usualGap = usualGapDays(o);
  const last = o[o.length - 1];
  const daysQuiet = Math.floor((time(now) - time(last.placedAt)) / DAY);
  return {
    regular: true,
    quiet: usualGap > 0 && daysQuiet > quietFactor * usualGap,
    orders: o.length,
    usualGapDays: Math.round(usualGap),
    daysQuiet,
    pastSpend,
    lastOrderId: last.id,
    lastOrderAt: last.placedAt,
  };
}

/** The consent states that allow a marketing email. Shopify's word is "subscribed". */
const CONSENTED = new Set(["subscribed", "opted_in", "confirmed_opt_in"]);
const UNSUBSCRIBED = new Set(["unsubscribed", "opted_out"]);

/** Why a quiet customer is left out, or null when they may be drafted. */
export function leftOutReason(customer, spellSent) {
  const consent = String(customer.emailMarketingConsent ?? "not_subscribed");
  if (UNSUBSCRIBED.has(consent)) return "unsubscribed";
  if (!CONSENTED.has(consent)) return "no_consent";
  if (customer.openRefund || customer.openComplaint) return "refund_or_complaint";
  if (spellSent) return "emailed_this_spell";
  if (!customer.email) return "no_email_address";
  return null;
}

export const spellKey = (customerId, lastOrderId) => `${customerId}:${lastOrderId}`;

/** Throw if a draft offers anything. Used on every draft, at drafting and again at sending. */
export function assertNoOffer(text) {
  const m = OFFER_RE.exec(text);
  if (m) throw new Error(`a draft may not offer anything ("${m[0]}"); an offer is a person's call`);
}

/** One short email, from the store, with its unsubscribe link. */
export function draftEmail(customer, settings) {
  const name = String(customer.firstName ?? "").trim() || "there";
  const store = settings.storeName;
  const subject = `We haven't seen you in a while, ${name}`;
  const body = [
    `Hi ${name},`,
    "",
    `It's been a while since your last order with ${store}, and we wanted to say hello. If there's anything we can help with, just reply to this email and one of us will get back to you.`,
    "",
    store,
    settings.senderEmail ?? "",
    "",
    `You're getting this because you signed up for emails from ${store}. Unsubscribe: ${settings.unsubscribeUrl}`,
  ].join("\n");
  assertNoOffer(`${subject}\n${body}`);
  return { subject, body };
}

/** The person on the store's settings list who owns exceptions. */
const exceptionOwnerOf = (settings) => (settings.people ?? []).find((p) => p.ownsExceptions);
const who = (p) => (p ? `${p.name} (${p.organisation})` : null);

/**
 * Monday: build the batch and write it for release. Sends nothing.
 * @returns {Promise<{ batchId: string | null, rows: object[], leftOut: object[], exceptions: string[] }>}
 */
export async function buildBatch(ports, { week } = {}) {
  const now = await ports.now();
  const settings = { ...DEFAULTS, ...(await ports.readSettings()) };
  const owner = exceptionOwnerOf(settings);
  const out = { batchId: null, rows: [], leftOut: [], exceptions: [] };
  if (!owner) throw new Error("the store's settings list names nobody who owns exceptions; the run stops before it starts");

  if (!settings.storeName || !settings.unsubscribeUrl) {
    const ex = await ports.raiseException({ reason: "winback.sender_or_unsubscribe_missing", owner: who(owner), detail: "the store name and a working unsubscribe link are needed on every email" });
    out.exceptions.push(ex?.exception_id ?? null);
    return out;
  }

  for (const id of await ports.listCustomers()) {
    const c = await ports.readCustomer(id);
    if (!c) continue;
    if (c.openException) {
      out.leftOut.push({ customerId: id, reason: `open_exception owned by ${c.openException.owner}` });
      continue;
    }
    const a = assess(await ports.readOrders(id), now, settings);
    if (!a.quiet) continue;
    const key = spellKey(id, a.lastOrderId);
    const sends = await ports.readSends(id);
    const reason = leftOutReason(c, sends.some((s) => s.spellKey === key));
    if (reason) {
      out.leftOut.push({ customerId: id, reason });
      continue;
    }
    out.rows.push({
      customerId: id,
      platform: c.platform,
      usualGapDays: a.usualGapDays,
      daysQuiet: a.daysQuiet,
      pastSpend: a.pastSpend,
      lastOrderId: a.lastOrderId,
      spellKey: key,
      draft: draftEmail(c, settings),
    });
  }

  out.rows.sort((x, y) => y.pastSpend - x.pastSpend || String(x.customerId).localeCompare(String(y.customerId)));
  out.rows.forEach((r, i) => (r.rank = i + 1));

  const batch = { week: week ?? null, builtAt: new Date(now).toISOString(), status: "awaiting_release", exceptionOwner: who(owner), rows: out.rows, leftOut: out.leftOut };
  const written = await ports.writeBatch(batch);
  const back = written?.batch_id ? await ports.readBatch(written.batch_id) : null;
  const same = back && back.rows?.length === out.rows.length && back.rows.every((r, i) => r.customerId === out.rows[i].customerId);
  if (!same) {
    const ex = await ports.raiseException({ reason: "winback.batch_not_written", owner: who(owner), detail: `week ${week ?? "?"}: no batch_id read back` });
    out.exceptions.push(ex?.exception_id ?? null);
    return out;
  }
  out.batchId = written.batch_id;
  return out;
}

/**
 * A named person releases a batch. Each customer is read again by id first,
 * so anyone who ordered, unsubscribed or opened a refund or complaint since
 * Monday is held, and each send counts only when its message_id reads back.
 */
export async function releaseBatch(ports, batchId, personId) {
  const settings = { ...DEFAULTS, ...(await ports.readSettings()) };
  const owner = exceptionOwnerOf(settings);
  const person = (settings.people ?? []).find((p) => p.id === personId && p.canRelease);
  const out = { released: false, releasedBy: null, sent: [], held: [], exceptions: [] };
  if (!person) {
    out.why = `${personId} is not on the store's settings list as someone who can release a batch`;
    return out;
  }
  const batch = await ports.readBatch(batchId);
  if (!batch || batch.status !== "awaiting_release") {
    out.why = batch ? `batch is ${batch.status}, not awaiting release` : "no such batch";
    return out;
  }

  const releasedAt = (await ports.now()).toISOString();
  await ports.markReleased(batchId, { name: person.name, organisation: person.organisation, at: releasedAt });
  out.released = true;
  out.releasedBy = { name: person.name, organisation: person.organisation, at: releasedAt };

  for (const row of batch.rows) {
    const c = await ports.readCustomer(row.customerId);
    if (!c) {
      out.held.push({ customerId: row.customerId, reason: "customer no longer reads back" });
      continue;
    }
    if (c.openException) {
      out.held.push({ customerId: row.customerId, reason: `open_exception owned by ${c.openException.owner}` });
      continue;
    }
    const orders = countedOrders(await ports.readOrders(row.customerId));
    if (orders.some((o) => time(o.placedAt) > time(batch.builtAt))) {
      out.held.push({ customerId: row.customerId, reason: "ordered_since_list_built" });
      continue;
    }
    const sends = await ports.readSends(row.customerId);
    const reason = leftOutReason(c, sends.some((s) => s.spellKey === row.spellKey));
    if (reason) {
      out.held.push({ customerId: row.customerId, reason });
      continue;
    }
    assertNoOffer(`${row.draft.subject}\n${row.draft.body}`);
    const sent = await ports.sendEmail({ customerId: row.customerId, to: c.email, subject: row.draft.subject, body: row.draft.body, batchId, spellKey: row.spellKey });
    const back = sent?.message_id ? await ports.readMessage(sent.message_id) : null;
    if (!back || back.customerId !== row.customerId) {
      const ex = await ports.raiseException({ reason: "winback.send_not_confirmed", customerId: row.customerId, owner: who(owner), detail: `batch ${batchId}: no message_id read back` });
      out.exceptions.push(ex?.exception_id ?? null);
      out.held.push({ customerId: row.customerId, reason: "send_not_confirmed" });
      continue;
    }
    await ports.recordSend(row.customerId, { spellKey: row.spellKey, message_id: sent.message_id, batchId, releasedBy: person.name, releasedByOrg: person.organisation, at: (await ports.now()).toISOString() });
    out.sent.push({ customerId: row.customerId, message_id: sent.message_id });
  }
  return out;
}
