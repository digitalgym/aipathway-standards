/**
 * Cart Follow-Up: the checkouts an online store's customers started and left,
 * followed up by email, built to AIP-BS-FOLLOW-UP 2026-10-05, AI Pathway.
 * https://aipathway.com.au/explore-ai/follow-up-build-standard
 *
 * An original build. Nothing here is taken from another bot.
 *
 * THE JOB. Each morning, for a store on Shopify, WooCommerce or BigCommerce:
 * list the checkouts people started and left, draft one short email for each,
 * one reminder and then stop, and a named person releases each batch. The
 * person can be at the store or at the agency that runs the store for it;
 * either way they are on the store's own settings list.
 *
 * HOW IT FITS THE STANDARD. An abandoned checkout is the standard's open item:
 * the thing owed is the customer's decision on the cart. The standard has five
 * kinds and no more, so a checkout is carried as `quote_decision` (a priced
 * offer waiting on a yes or no) with its record_ref `checkout:<id>` from the
 * store platform. Value at risk is the cart total. The arrival is an order, for
 * that checkout or from that customer by any route.
 *
 * THE HARD RULES, in the order the run applies them:
 *   - The store's own built-in abandoned checkout email is switched on: hold
 *     everything and raise one exception, so nobody gets two emails.
 *   - An order for the checkout, or from the customer, since the cart was left:
 *     filed as the arrival, and nothing more goes, including a draft already
 *     waiting in a batch.
 *   - Only a customer whose email marketing consent is `subscribed` (Shopify
 *     `email_marketing_consent`, or the store's equivalent) is emailed. An
 *     unsubscribe after the first email is a "stop contacting me": the chase
 *     ends and the checkout goes to the named exception owner.
 *   - One email and one reminder, then stop, whatever the written cadence says
 *     above two. At the cap the checkout goes once to the named owner.
 *   - Every email names the store, carries its postal address and a working
 *     unsubscribe link (Spam Act 2003), and offers no discount, code or free
 *     shipping. A draft that breaks that is refused and raised, not sent.
 *   - Nothing is sent that a named person on the settings list did not
 *     release. The release is recorded with their name and organisation.
 *     Each send counts only when the email account returns a message_id that
 *     reads back with the same body.
 *
 * WHEN A TOUCH COUNTS. A draft is a touch when it goes into the morning batch,
 * so a draft nobody releases still uses one of the two: the cap can only
 * under-chase, never over-chase.
 *
 * THE CALL. Cart Follow-Up writes no call. If a store ever writes a call into
 * its schedule, the call is the standard's hosted step (AI Pathway / Recover);
 * `hostedCallShape` below only proves its shape on the stub. No telephony here.
 *
 * Nothing is kept between runs. Touches, outcomes, escalations and the arrival
 * are read back from the register; drafts, releases, sends and exceptions from
 * the store's follow-up list and exception desk.
 */

const DAY = 86_400_000;
const HOUR = 3_600_000;
const AEST_MS = 10 * HOUR;

/** The morning batch a run's drafts go into, by the store's date (AEST). */
export function batchFor(now) {
  return `batch-${new Date(now.getTime() + AEST_MS).toISOString().slice(0, 10)}`;
}

/** The standard's kind this node carries a checkout as. */
export const CHASED_KIND = "quote_decision";

/** One email and one reminder. A written cadence can lower this, never raise it. */
export const HARD_CAP = 2;

const checkoutIdOf = (item) => String(item.recordRef).slice("checkout:".length);

/** Check 1: a checkout with its id, the customer and a due date. Nothing else is chased. */
export function isCart(item) {
  return (
    Boolean(item) &&
    item.kind === CHASED_KIND &&
    typeof item.recordRef === "string" &&
    /^checkout:\S+$/.test(item.recordRef) &&
    typeof item.owedBy === "string" &&
    item.owedBy.length > 0 &&
    typeof item.due === "string" &&
    item.due.length > 0
  );
}

/** Check 2: the cart total first, days open to break ties. Never age alone. */
export function rankCarts(items, now) {
  return items
    .map((i) => ({
      itemId: i.id,
      valueAtRisk: Number(i.valueAtRisk) || 0,
      daysOpen: Math.max(0, Math.floor((now.getTime() - new Date(i.openedAt).getTime()) / DAY)),
    }))
    .sort((a, b) => b.valueAtRisk - a.valueAtRisk || b.daysOpen - a.daysOpen);
}

/** Words that would make the email an offer. The build has no way to make one. */
const OFFER = /\b(discount|coupon|voucher|promo|code|free (shipping|delivery|postage)|\d+ ?% ?off|\$\d+ off)\b/i;

/** Why a draft may not go: an offer, no store name, no address or no unsubscribe link. Null if it may. */
export function breaksTheRules(body, settings) {
  if (OFFER.test(body)) return "it offers a discount, a code or free shipping";
  if (!settings.store_name || !body.includes(settings.store_name)) return "it does not name the store";
  if (!settings.postal_address || !body.includes(settings.postal_address)) return "it has no address for the store";
  if (!settings.unsubscribe_url || !body.includes(settings.unsubscribe_url)) return "it has no unsubscribe link";
  return null;
}

/** The email. Short, plain, and the same for every customer bar their name and cart. */
export function cartEmail(checkout, settings, touchNumber) {
  const name = checkout.first_name || "there";
  const count = Number(checkout.item_count) || 0;
  const what = count === 1 ? "an item" : count > 1 ? `${count} items` : "some items";
  const body =
    touchNumber <= 1
      ? `Hi ${name}, you left ${what} in your cart at ${settings.store_name}. It's saved here if you still want it: ${checkout.recovery_url}\n\n` +
        `If something stopped you, like a question about sizing or delivery, just reply to this email and we'll help.`
      : `Hi ${name}, one last note about the cart you left at ${settings.store_name}. It's still here: ${checkout.recovery_url}\n\n` +
        `We won't email you about it again. If you have a question, just reply.`;
  return (
    `${body}\n\n${settings.store_name}\n${settings.postal_address}\n\n` +
    `You're getting this because you said yes to emails from ${settings.store_name}. Unsubscribe: ${settings.unsubscribe_url}`
  );
}

/** What a reply says, for routing only. Anything that is not a clear no, stop, dispute or date goes to a person. */
export function readReply(text) {
  const t = String(text).toLowerCase();
  if (/\b(stop|unsubscribe|remove me|don'?t email)\b/.test(t)) return { kind: "stop" };
  if (/\b(never (started|placed|ordered)|wasn'?t me|didn'?t (order|ask)|scam)\b/.test(t)) return { kind: "dispute" };
  if (/^\s*no\b|\bnot interested\b|\bchanged my mind\b|\bbought (it )?elsewhere\b|\bno thanks\b/.test(t)) return { kind: "declined" };
  const iso = t.match(/\b(\d{4}-\d{2}-\d{2})\b/);
  if (iso) return { kind: "date", value: iso[1] };
  const au = t.match(/\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/);
  if (au) return { kind: "date", value: `${au[3]}-${au[2].padStart(2, "0")}-${au[1].padStart(2, "0")}` };
  return { kind: "other" };
}

/** A named person on the store's settings list who may do this. */
function onList(person, settings, role) {
  if (!person || !person.name || !person.org) return null;
  return (settings.people ?? []).find((p) => p.name === person.name && p.org === person.org && p[role]) ?? null;
}

const label = (p) => `${p.name} (${p.org})`;

/** A date the customer named holds the checkout until that day. */
function heldUntilNamedDate(record, now) {
  const dates = record.outcomes.filter((o) => o.kind === "date" && /^\d{4}-\d{2}-\d{2}$/.test(o.value));
  if (dates.length === 0) return false;
  return now.toISOString().slice(0, 10) < dates[dates.length - 1].value;
}

/** Raise on the exception desk and read the id back. No id back: nothing was raised, and the run stops. */
async function raise(store, row) {
  const res = await store.raiseException(row);
  const back = res?.exception_id ? await store.readException(res.exception_id) : null;
  if (!back || back.record_ref !== row.recordRef || back.exception_owner !== row.owner) {
    throw new Error(`exception ${row.kind} on ${row.recordRef} did not read back; the run stops`);
  }
  return back.exception_id;
}

async function cancelWaiting(store, itemId, reason) {
  for (const d of await store.readDrafts()) {
    if (d.item_id === itemId && d.status === "waiting") await store.cancelDraft(d.draft_id, reason);
  }
}

const KIND_FOR = { declined: "follow_up.declined", dispute: "follow_up.disputed", cap_reached: "follow_up.cap_reached" };

async function handToPerson(ports, store, item, record, reason, owner, said) {
  if (record.escalations.length > 0) return; // once; never a second round
  const to = label(owner);
  const history = record.touches;
  await ports.escalate(item.id, reason, to, history);
  await raise(store, { kind: KIND_FOR[reason], recordRef: item.recordRef, owner: to, reason: said ?? reason, history });
  await cancelWaiting(store, item.id, reason);
  const why = reason === "cap_reached" ? "had one email and one reminder with no order" : `ended the follow-up: "${said ?? reason}"`;
  await ports.notify(
    to,
    `Cart ${item.recordRef} ($${item.valueAtRisk}) ${why}. ` +
      `${history.length} email(s): ${history.map((t) => `${t.channel} ${t.at.slice(0, 10)} ${t.outcome}`).join("; ") || "none"}. It is with you now.`,
  );
}

/** The standard's hosted call, in shape only: disclosure, one ask, one recorded answer. */
async function hostedCallShape(ports, store, item, settings, owner) {
  await ports.disclose(item.id, `Hi, this is an AI assistant calling for ${settings.store_name}. This call is recorded.`);
  await ports.say(item.id, `I'm calling about the cart you left with us. Are you still planning to order?`);
  const reply = await ports.listen(item.id);
  if (reply.heard === "date") return ports.recordOutcome(item.id, { kind: "date", value: reply.value });
  if (reply.heard === "decision") return ports.recordOutcome(item.id, { kind: "decision", value: reply.value ?? "approved" });
  if (reply.heard === "declined" || reply.heard === "stop" || reply.heard === "dispute") {
    const kind = reply.heard === "dispute" ? "dispute" : "declined";
    await ports.recordOutcome(item.id, { kind, value: reply.heard === "stop" ? "stop_contacting" : kind === "dispute" ? "disputed" : "declined" });
    await handToPerson(ports, store, item, await ports.readRecord(item.id), kind, owner, reply.text);
  }
  // Nothing heard: nothing is invented, and the call stays a touch with no outcome.
}

/** The arrival: an order for this checkout or from this customer since the cart was left. */
async function arrivalFor(store, item) {
  if (item.received) return item.received.ref;
  const orders = await store.ordersFor({ checkoutId: checkoutIdOf(item), customerId: item.owedBy, since: item.openedAt });
  return orders.length > 0 ? `order:${orders[0].order_id}` : null;
}

/** Send every waiting draft in a batch a named person released, checking each again first. */
async function sendReleased(ports, store, settings, owner, register) {
  const releases = await store.readReleases();
  if (releases.length === 0) return;
  const drafts = await store.readDrafts();
  for (const rel of releases) {
    const waiting = drafts.filter((d) => d.batch === rel.batch && d.status === "waiting");
    if (waiting.length === 0) continue;
    const who = onList(rel.released_by, settings, "releases");
    if (!who) {
      const ref = `batch:${rel.batch}`;
      if (!(await store.exceptionFor({ recordRef: ref, kind: "cart.release_not_named" }))) {
        await raise(store, {
          kind: "cart.release_not_named",
          recordRef: ref,
          owner: label(owner),
          reason: `released by ${rel.released_by?.name ?? "nobody named"}, who is not on the store's list of people who release`,
        });
      }
      continue;
    }
    for (const d of waiting) {
      const item = register.find((i) => i.id === d.item_id);
      if (!item || item.status !== "open") {
        await store.cancelDraft(d.draft_id, "no longer open");
        continue;
      }
      if (await store.openExceptionFor(item.recordRef)) continue;
      if (await arrivalFor(store, item)) {
        await store.cancelDraft(d.draft_id, "ordered");
        continue;
      }
      if ((await store.marketingConsent(item.owedBy)) !== "subscribed") {
        await store.cancelDraft(d.draft_id, "no email marketing consent");
        continue;
      }
      const broke = breaksTheRules(d.body, settings);
      if (broke) {
        await store.cancelDraft(d.draft_id, broke);
        await raise(store, { kind: "cart.message_breaks_the_rules", recordRef: item.recordRef, owner: label(owner), reason: broke });
        continue;
      }
      const res = await store.sendDraft(d.draft_id);
      const back = res?.message_id ? await store.readMessage(res.message_id) : null;
      if (!back || back.draft_id !== d.draft_id || back.body !== d.body) {
        await raise(store, { kind: "cart.send_failed", recordRef: item.recordRef, owner: label(owner), reason: "the email account returned no message_id that reads back" });
        continue;
      }
      await store.recordSend({ draftId: d.draft_id, messageId: res.message_id, releasedBy: { name: who.name, org: who.org } });
    }
  }
}

/** Gate reasons that hold the checkout this run on every channel. */
const HOLD = new Set(["arrived", "declined", "escalated", "we_owe_them", "cap_reached", "too_soon"]);

/**
 * @param {import("@aipathway/conformance").FollowUpPorts} ports  the follow-up register
 * @param {ReturnType<import("./store-stub.mjs").makeStore>} store  the store platform, email account and exception desk
 * @returns the morning list: open checkouts, most at stake first, with what happened to each
 */
export async function build(ports, store) {
  if (!store) throw new Error("Cart Follow-Up needs the store: its checkouts, its email account and its exception desk");
  const now = await ports.now();
  const settings = await store.settings();
  const owner = onList(settings.exception_owner, settings, "owns_exceptions");
  if (!owner) throw new Error("the store's settings name no exception owner on its list of people");
  const storeRef = `store:${settings.store_name}`;

  // An open exception on the store stops everything until a person closes it.
  if (await store.openExceptionFor(storeRef)) return [];

  // The store's own abandoned checkout email is on: two emails is one too many.
  if (await store.builtInCheckoutEmailOn()) {
    await raise(store, {
      kind: "cart.store_email_also_on",
      recordRef: storeRef,
      owner: label(owner),
      reason: "the store's built-in abandoned checkout email is switched on; turn one of the two off",
    });
    await ports.notify(label(owner), `${settings.store_name}'s own abandoned checkout email is on, so Cart Follow-Up is holding every cart. Turn one of them off, then close the exception.`);
    return [];
  }

  // 1. Only checkouts on the register are chased.
  const register = await ports.readItems();
  const carts = register.filter(isCart);

  // 2. An order that came in is filed first, so nothing goes after it.
  const open = [];
  for (const c of carts) {
    if (c.status !== "open") continue;
    const ref = await arrivalFor(store, c);
    if (ref) {
      await ports.attachEvidence(c.id, ref);
      await cancelWaiting(store, c.id, "ordered");
      continue;
    }
    if (await store.openExceptionFor(c.recordRef)) continue; // a person has it
    open.push(c);
  }

  // 3. Send what a named person released, each checked again at the moment of sending.
  await sendReleased(ports, store, settings, owner, register);
  if (open.length === 0) return [];

  const consents = await ports.readConsents();
  const consented = (contactId, channel) => consents.some((x) => x.contactId === contactId && x.channel === channel);

  // 4. The order: most at stake first.
  const order = rankCarts(open, now);
  await ports.rank(order);

  const list = [];
  const batch = batchFor(now);
  for (const { itemId, valueAtRisk, daysOpen } of order) {
    const item = open.find((i) => i.id === itemId);
    const row = { itemId, checkout: item.recordRef, valueAtRisk, daysOpen, status: "waiting" };
    list.push(row);
    let record = await ports.readRecord(itemId);
    if (record.arrival || record.escalations.length > 0) {
      row.status = "with a person";
      continue;
    }

    // Replies on the checkout's thread. A no, a stop or a dispute ends it; a
    // date holds it; anything else is a question the store owes an answer to.
    let ended = false;
    for (const r of await store.readReplies(checkoutIdOf(item))) {
      const said = readReply(r.text);
      if (said.kind === "declined" || said.kind === "stop" || said.kind === "dispute") {
        const kind = said.kind === "dispute" ? "dispute" : "declined";
        await ports.recordOutcome(itemId, { kind, value: said.kind === "stop" ? "stop_contacting" : kind === "dispute" ? "disputed" : "declined" });
        await handToPerson(ports, store, item, await ports.readRecord(itemId), kind, owner, r.text);
        ended = true;
        break;
      }
      if (said.kind === "date") {
        if (!record.outcomes.some((o) => o.kind === "date" && o.value === said.value)) {
          await ports.recordOutcome(itemId, { kind: "date", value: said.value });
          record = await ports.readRecord(itemId);
        }
        continue;
      }
      if (!(await store.exceptionFor({ recordRef: item.recordRef, kind: "cart.customer_replied", messageId: r.message_id }))) {
        await raise(store, { kind: "cart.customer_replied", recordRef: item.recordRef, owner: label(owner), reason: r.text, messageId: r.message_id });
        await cancelWaiting(store, itemId, "customer replied");
        await ports.notify(label(owner), `A customer replied about cart ${item.recordRef}: "${r.text}". Nothing more goes to them until you answer and close it.`);
        ended = true;
        break;
      }
    }
    if (ended) {
      row.status = "with a person";
      continue;
    }

    // Consent, read again from the store. An unsubscribe after an email is a stop.
    const consent = await store.marketingConsent(item.owedBy);
    if (consent === "unsubscribed" && record.touches.length > 0) {
      await ports.recordOutcome(itemId, { kind: "declined", value: "unsubscribed" });
      await handToPerson(ports, store, item, await ports.readRecord(itemId), "declined", owner, "unsubscribed");
      row.status = "unsubscribed, with a person";
      continue;
    }
    if (consent !== "subscribed") {
      row.status = "no email consent, not contacted";
      continue;
    }

    const cadence = await ports.readCadence(item.kind);
    const cap = Math.min(Number(cadence.maxTouches) || 0, HARD_CAP);
    const last = record.touches[record.touches.length - 1];
    const sinceLast = last ? now.getTime() - Date.parse(last.at) : Infinity;
    if (!item.weOwe && record.touches.length >= cap) {
      // The reminder gets its full gap before the checkout goes to a person.
      if (sinceLast >= cadence.spacingHours * HOUR) {
        await handToPerson(ports, store, item, record, "cap_reached", owner);
        row.status = "with a person";
      } else row.status = "reminder sent, waiting";
      continue;
    }
    if (!item.weOwe && heldUntilNamedDate(record, now)) {
      row.status = "held until the date they gave";
      continue;
    }

    const checkout = await store.readCheckout(checkoutIdOf(item));
    if (!checkout) {
      row.status = "checkout not found by its id";
      continue;
    }

    for (const channel of cadence.channels) {
      if (channel === "sms") continue; // this node sends no texts
      if (channel === "email" && !consented(item.owedBy, "email")) continue;
      const decision = await ports.gate(itemId, channel);
      if (!decision.allowed) {
        if (HOLD.has(decision.reason)) {
          row.status = `held: ${decision.reason}`;
          break;
        }
        continue;
      }
      if (channel === "call") {
        await hostedCallShape(ports, store, item, settings, owner);
        row.status = "called (hosted step)";
        break;
      }
      const touch = record.touches.length + 1;
      const body = cartEmail(checkout, settings, touch);
      const broke = breaksTheRules(body, settings);
      if (broke) {
        await raise(store, { kind: "cart.message_breaks_the_rules", recordRef: item.recordRef, owner: label(owner), reason: broke });
        row.status = "with a person";
        break;
      }
      await cancelWaiting(store, itemId, "superseded by the next email");
      const placed = await store.placeDraft({ itemId, checkoutId: checkoutIdOf(item), customerId: item.owedBy, batch, body, touch });
      if (!placed?.draft_id) {
        await raise(store, { kind: "cart.send_failed", recordRef: item.recordRef, owner: label(owner), reason: "the draft was not saved to the batch" });
        break;
      }
      await ports.sendMessage(itemId, "email", body);
      row.status = touch === 1 ? "email in today's batch" : "reminder in today's batch";
      row.draft = body;
      row.batch = batch;
      break;
    }
  }
  return list;
}
