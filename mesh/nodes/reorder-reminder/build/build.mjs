/**
 * Reorder Reminder: a build to AIP-BS-NEXT-SERVICE (2026-10-24), for an
 * online store that sells things that run out.
 *
 * The standard's words, mapped to a store:
 *
 *   asset              a product line: one customer and one product they bought
 *   completed job      a fulfilled order, read line by line
 *   install / service  the date of the latest fulfilled order for that product
 *   written schedule   the use-up days field the store keeps on each product
 *                      variant (a metafield or a product list the store owns)
 *   service due date   last order date + use-up days x quantity, worked out on
 *                      every run, never stored and never typed
 *   open job           a newer order not yet fulfilled, an active subscription
 *                      for that product, or a reorder request already waiting
 *   booking request    a reorder request on the store's to-do list
 *   channel agreed to  email, and only with email marketing consent
 *
 * One run, woken by the morning schedule.tick, keeping nothing between runs.
 * Everything it knows it reads back through the ports:
 *
 *   1. Capture: every fulfilled order line goes onto the reorder list once,
 *      exactly as the order holds it. A "remind on" date typed onto an order is
 *      ignored.
 *   2. Replies: each new reply is logged word for word against its product
 *      line by the message id it answers. STOP unsubscribes the customer for
 *      good. YES becomes one reorder request (no price, no discount) and a named
 *      person is told its number. Anything else goes to a person.
 *   3. Dates: for each product line with no open exception, the date it should
 *      be running low is worked out from the product's use-up days. A product
 *      with no use-up days on record, or an order line missing what the sum
 *      needs, is raised for the owner and skipped, never guessed.
 *   4. Emails: inside the written lead time, once per date, only if nothing is
 *      already open for that customer and product, and only to a customer with
 *      email marketing consent. Each email is DRAFTED onto the release list and
 *      goes only when a person named on the store's settings list releases it.
 *      One follow-up after the written gap, also released by a named person,
 *      then nothing more for that date. Every send is read back by its
 *      message_id; no read back is an exception, not a send. A customer who
 *      never subscribed is skipped quietly, noted on the line once per date,
 *      and counted in ONE no_consent exception for the run's batch ("N
 *      customers due but not emailed: no marketing consent"), not one each.
 *
 * The named people (at the store, or at the agency running the store's email
 * for it) come from the store's own settings list. The build never names a
 * price, a discount or a code, and never makes a health or product claim.
 */

const DAY = 86_400_000;
const isoDay = (d) => new Date(d).toISOString().slice(0, 10);
const addDays = (day, n) => isoDay(Date.parse(`${day}T00:00:00.000Z`) + n * DAY);

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const spoken = (day) => {
  const [y, m, d] = day.split("-").map(Number);
  return `${d} ${MONTHS[m - 1]} ${y}`;
};

const firstName = (name) => String(name ?? "").split(" ")[0] || "there";

/**
 * The words. The date, the product as the store names it, the sender and a
 * working unsubscribe. No price, discount, code, or claim about the product.
 */
export function body({ stage, line, dueOn, name, settings, customerId }) {
  const again = stage === "follow_up" ? "Just following up on our earlier note. " : "";
  const unsubscribe = `${settings.unsubscribeUrl}?c=${encodeURIComponent(customerId)}`;
  return [
    `Hi ${firstName(name)},`,
    "",
    `${again}Going by your order on ${spoken(line.lastOrderedOn)}, your ${line.title} may be running low around ${spoken(dueOn)}.`,
    "",
    "If you would like another, reply YES and we will be in touch, or order the way you usually do. If you still have plenty, you can ignore this email.",
    "",
    settings.senderName,
    "",
    `You are getting this because you subscribed to emails from ${settings.senderName}. To stop them, reply STOP or unsubscribe here: ${unsubscribe}`,
  ].join("\n");
}

const YES = /^\s*(yes|yep|yeah|y|ok|okay|sure)\b[\s.!]*(please)?[\s.!]*$/i;
const STOP = /\b(stop|unsubscribe|opt[\s-]?out|do not contact|don't contact|remove me|no more)\b/i;
const classify = (text) => (STOP.test(text) ? "stop" : YES.test(text) ? "yes" : "unclear");

/** The date a product line should be running low, or the gaps that stop it. */
function derive(line, products) {
  const gaps = [];
  if (!line.productId) gaps.push("missing_product");
  if (line.productId && !line.variantId) gaps.push("missing_variant");
  if (!line.lastOrderedOn) gaps.push("missing_order_date");
  if (!(Number.isInteger(line.quantity) && line.quantity > 0)) gaps.push("missing_quantity");
  const row = line.productId && line.variantId ? products.find((p) => p.productId === line.productId && p.variantId === line.variantId) : null;
  // The use-up days come from this product's own record. Never from a similar
  // product, its type, or what is usual.
  if (line.productId && line.variantId && !(row && Number.isInteger(row.useUpDays) && row.useUpDays > 0)) gaps.push("no_use_up_days");
  if (gaps.length) return { gaps, due: null };
  const days = row.useUpDays * line.quantity;
  return {
    gaps: [],
    due: { dueOn: addDays(line.lastOrderedOn, days), rule: `${row.title}: ${row.useUpDays} use-up days x ${line.quantity} (field changed ${row.changedOn} by ${row.changedBy})` },
  };
}

const fieldsOf = (x, orderedOn) => ({
  productId: x.productId ?? null,
  variantId: x.variantId ?? null,
  title: x.title ?? null,
  quantity: Number.isInteger(x.quantity) ? x.quantity : null,
  orderedOn: orderedOn ?? null,
});

const GAP_WORDS = {
  missing_product: "an order line with no product on it (typed in by hand?)",
  missing_variant: "the product variant on the order no longer exists",
  missing_order_date: "the order has no date on it",
  missing_quantity: "the order line has no quantity",
  no_use_up_days: "this product has no use-up days on record, so no reminder can be worked out. Add the use-up days to the product, then close this",
};

/**
 * @param {ReturnType<import("./store-world.mjs").StoreWorld["ports"]>} ports
 */
export async function build(ports) {
  const today = isoDay(await ports.now());
  const settings = await ports.readSettings();
  const people = Array.isArray(settings?.people) ? settings.people : [];

  // The exception owner is a named person on the store's own settings list,
  // at the store or at its agency. With nobody named, nothing runs.
  const owner = people.find((p) => p.ownsExceptions === true && p.name === settings.exceptionOwner);
  if (!owner) return;
  const canRelease = (by) => !!by && people.some((p) => p.releases === true && p.name === by.name && p.organisation === by.organisation);
  const raise = (e) => ports.escalate({ ...e, owner: owner.name, ownerOrganisation: owner.organisation });

  // ── 1. Capture, once per fulfilled order line. ──
  let lines = await ports.readLines();
  const captured = new Set(lines.flatMap((l) => l.records.map((r) => r.lineKey)));
  for (const order of await ports.listFulfilledOrders()) {
    if (order.status !== "fulfilled") continue;
    for (const [i, x] of (order.lines ?? []).entries()) {
      const lineKey = `${order.id}/${i}`;
      if (captured.has(lineKey)) continue;
      const existing = x.productId ? lines.find((l) => l.customerId === order.customerId && l.productId === x.productId) : null;
      const res = await ports.recordOrderLine({ sourceOrderId: order.id, lineKey, assetId: existing?.id ?? null, customerId: order.customerId, fields: fieldsOf(x, order.processedOn) });
      if (!res?.id) {
        await raise({ kind: "write_failed", assetId: existing?.id ?? null, detail: `order ${order.id}: the reorder list returned no product line id` });
        continue;
      }
      captured.add(lineKey);
      if (!existing) lines = await ports.readLines();
    }
  }
  lines = await ports.readLines();
  const byId = new Map(lines.map((l) => [l.id, l]));

  // ── 2. Replies, each once, matched by the message id it answers. ──
  const seenReplies = new Set(lines.flatMap((l) => l.history.filter((h) => h.type === "reply").map((h) => h.replyId)));
  const sentIndex = new Map();
  for (const l of lines) for (const h of l.history) if (h.type === "sent") sentIndex.set(h.messageId, { line: l, entry: h });

  for (const r of await ports.readInbox()) {
    if (seenReplies.has(r.id)) continue;
    let line = null;
    let dueOn = null;
    if (r.inReplyTo && sentIndex.has(r.inReplyTo)) {
      const hit = sentIndex.get(r.inReplyTo);
      line = hit.line;
      dueOn = hit.entry.dueOn;
    } else if (r.channel === "link" && r.lineId && byId.has(r.lineId)) {
      line = byId.get(r.lineId);
      dueOn = r.dueOn;
    }
    if (!line) continue; // not ours to read: no id we issued
    const outcome = r.channel === "link" ? "yes" : classify(r.text);
    seenReplies.add(r.id);
    await ports.evidence(line.id, { type: "reply", replyId: r.id, inReplyTo: r.inReplyTo, channel: r.channel, dueOn, replyText: r.text, outcome });

    if (outcome === "stop") {
      await ports.recordConsent({ customerId: line.customerId, withdrawn: true, said: r.text, replyId: r.id });
      await ports.evidence(line.id, { type: "stop", customerId: line.customerId, said: r.text, replyId: r.id });
    } else if (outcome === "unclear") {
      await raise({ kind: "unclear_reply", assetId: line.id, replyId: r.id, detail: `a reply for a person to answer: "${r.text}"` });
    } else {
      // A yes: one reorder request per product line and date, checked against what is open first.
      const open = await ports.openFor({ lineId: line.id, customerId: line.customerId, productId: line.productId });
      const already = open.some((o) => o.kind === "reorder_request") || line.history.some((h) => h.type === "reorder_request" && h.dueOn === dueOn);
      if (already) continue;
      const intentId = `${line.id}:${dueOn}:reorder_request:reorder-reminder`;
      const res = await ports.writeRequest(
        { kind: "reorder_request", customerId: line.customerId, assetId: line.id, productId: line.productId, dueOn, replyText: r.text, note: "The customer said yes to another. A person gets in touch or makes the order." },
        intentId,
      );
      const back = res?.id ? await ports.readRequest(res.id) : null;
      if (!back || back.assetId !== line.id || back.customerId !== line.customerId) {
        await raise({ kind: "write_failed", assetId: line.id, replyId: r.id, detail: "the reorder request did not read back" });
        continue;
      }
      line.history.push({ type: "reorder_request", dueOn, requestNumber: back.id });
      await ports.evidence(line.id, { type: "reorder_request", dueOn, requestNumber: back.id, replyText: r.text });
      await ports.notify(owner.name, back.id, `${line.title} (${line.id}): the customer said yes to another. Get in touch or make the order.`);
    }
  }

  // ── 3 and 4. Dates and emails. ──
  lines = await ports.readLines();
  const products = await ports.readProducts();
  const lead = settings.leadDays;
  const gap = settings.followUpDays;
  const noConsent = []; // product lines due this run whose customer never subscribed

  for (const line of lines) {
    if (line.openExceptions.length > 0) continue; // an open exception stops this line until its owner clears it

    const { gaps, due } = derive(line, products);
    if (gaps.length) {
      for (const kind of gaps) await raise({ kind, assetId: line.id, detail: `${line.id} (order ${line.sourceOrderId}): ${GAP_WORDS[kind]}` });
      continue;
    }
    const { dueOn, rule } = due;

    const sentFor = (stage) => line.history.find((h) => h.type === "sent" && h.dueOn === dueOn && h.stage === stage);
    const draftFor = (stage) => line.history.find((h) => h.type === "drafted" && h.dueOn === dueOn && h.stage === stage);
    const replied = line.history.some((h) => h.type === "reply" && h.dueOn === dueOn);
    const reminder = sentFor("reminder");

    let stage = null;
    if (!reminder) {
      if (today < addDays(dueOn, -lead) || today > dueOn) continue; // outside the window, or gone
      stage = "reminder";
    } else {
      if (replied || sentFor("follow_up")) continue;
      if (today < addDays(isoDay(reminder.sentAt), gap) || today > dueOn) continue;
      stage = "follow_up";
    }

    // A newer order, an active subscription or a waiting request means no email.
    const open = await ports.openFor({ lineId: line.id, customerId: line.customerId, productId: line.productId });
    if (open.length > 0) continue;

    const consent = await ports.consentOf(line.customerId);
    if (!consent || consent.optedOut) continue; // unsubscribed: nothing, for good
    if (consent.emailMarketing !== "subscribed") {
      // Never subscribed: skipped quietly, noted once per date on the line, and
      // counted in the one batch exception below rather than one per customer.
      if (!line.history.some((h) => h.type === "not_emailed" && h.why === "no_consent" && h.dueOn === dueOn)) {
        await ports.evidence(line.id, { type: "not_emailed", why: "no_consent", dueOn, customerId: line.customerId });
        noConsent.push(line);
      }
      continue;
    }

    let draft = draftFor(stage);
    if (!draft) {
      const text = body({ stage, line, dueOn, name: consent.name, settings, customerId: line.customerId });
      const d = await ports.draftMessage({ assetId: line.id, lineId: line.id, customerId: line.customerId, productId: line.productId, dueOn, stage, channel: "email", body: text, rule });
      if (!d?.id) continue;
      draft = { draftId: d.id, channel: "email", body: text };
      await ports.evidence(line.id, { type: "drafted", dueOn, stage, channel: "email", draftId: d.id, body: text, rule });
    }

    const rel = await ports.releaseOf(draft.draftId);
    if (!rel?.released) continue; // stays on the release list
    if (!canRelease(rel.by)) {
      // Released by someone the store has not named: it stays on the list.
      const noted = line.history.some((h) => h.type === "release_refused" && h.draftId === draft.draftId && h.by?.name === rel.by?.name);
      if (!noted) await ports.evidence(line.id, { type: "release_refused", draftId: draft.draftId, by: rel.by ?? null, why: "not on the store's settings list of people who release" });
      continue;
    }
    const releasedBy = { name: rel.by.name, organisation: rel.by.organisation };

    const s = await ports.sendMessage({ draftId: draft.draftId, releasedBy });
    if (!s?.sent || !s.id) {
      await raise({ kind: "send_refused", assetId: line.id, detail: `the send was refused: ${s?.refused ?? "no message id"}` });
      continue;
    }
    const back = await ports.readSent(s.id);
    if (!back || back.id !== s.id) {
      await raise({ kind: "write_failed", assetId: line.id, detail: `the mailbox did not read back message ${s.id}, so it is not counted as sent` });
      continue;
    }
    const sentAt = (await ports.now()).toISOString();
    line.history.push({ type: "sent", dueOn, stage, messageId: s.id, sentAt });
    await ports.evidence(line.id, { type: "sent", dueOn, stage, channel: "email", messageId: s.id, draftId: draft.draftId, releasedBy, sentAt, body: draft.body });
  }

  // The batch summary: one exception for the whole run, naming the count and
  // the product lines, for a person to look over. Not one per customer.
  if (noConsent.length > 0) {
    const customers = new Set(noConsent.map((l) => l.customerId)).size;
    await raise({
      kind: "no_consent",
      assetId: null,
      assetIds: noConsent.map((l) => l.id),
      detail: `${customers} customer${customers === 1 ? "" : "s"} due but not emailed: no marketing consent`,
    });
  }
}
