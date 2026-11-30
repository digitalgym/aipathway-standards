/**
 * Lead Roundup: every new lead from every channel, in one sorted list.
 *
 * Built to AIP-BS-INBOX-TRIAGE 2026-10-03, AI Pathway,
 * https://aipathway.com.au/explore-ai/inbox-triage-build-standard
 *
 * The owner of a small service business (a pest control, cleaning, lawn or
 * handyman operator, often a franchisee) gets leads from a franchise lead
 * portal, from quote marketplaces, from the website form, by text and by
 * voicemail. The roundup works because the owner points every one of those at
 * ONE inbox: portal and dashboard notification emails, form emails, and texts
 * forwarded to email from the phone. The build reads only that inbox. It has no
 * SMS or portal API and claims none.
 *
 * Each morning (and on demand) it:
 *   1. gives every new message one kind off the standard's closed list; a lead
 *      is a quote_request;
 *   2. merges the same customer arriving twice (same phone number or same
 *      street address) into one item, at intake, so the owner does not quote
 *      them twice;
 *   3. files a message about a job already booked against that job by id; a
 *      brand-new lead has no record yet and stays an open task with an owner;
 *   4. lists the open leads sorted by urgency, then suburb, each with a
 *      drafted reply that is never sent;
 *   5. sends a reply only when a named person released those exact words. It
 *      sends no acknowledgement either: nothing leaves unless a person said so.
 *
 * Complaints go whole to a named person, spam is quarantined never deleted,
 * and an item past its kind's clock goes to the owner's manager by name.
 * Nothing here keeps state between runs: the item and its messages live on the
 * record, and the merge re-reads the record to find the customer.
 */

const KINDS = new Set([
  "supplier_invoice",
  "quote_request",
  "job_update",
  "statement",
  "complaint",
  "remittance",
  "spam",
  "other",
]);

const HOUR = 3_600_000;

/** One kind, first match wins, so a message never gets two. */
export function classify(message, records) {
  const text = `${message.subject}\n${message.body_ref}`.toLowerCase();
  const domain = (message.from.split("@")[1] ?? "").toLowerCase();
  const isSupplier = records.some((r) => r.kind === "supplier" && r.match.fromDomain && r.match.fromDomain.toLowerCase() === domain);

  if (/\b(seo|backlinks?|guest post|crypto|ranking on google|limited offer|buy leads now)\b/.test(text)) return "spam";
  if (/\b(complain|complaint|not happy|unhappy|disgusted|unacceptable|ombudsman|fair trading|refund)\b/.test(text)) return "complaint";
  if (/\bremittance\b|\bpayment advice\b/.test(text)) return "remittance";
  if (/\bstatement\b/.test(text)) return "statement";
  if (isSupplier && /\b(tax invoice|invoice)\b/.test(text) && message.attachments.length > 0) return "supplier_invoice";
  if (records.some((r) => r.kind === "job" && r.match.subjectContains && text.includes(r.match.subjectContains.toLowerCase()))) return "job_update";
  if (/\b(new lead|job lead|lead alert|new job request|quote request|enquiry|text message from|sms from|voicemail|quote|price for|how much|come out)\b/.test(text)) return "quote_request";
  return "other";
}

/** The job or supplier a message is about, by the record's own id, or null. */
export function matchRecord(message, kind, records) {
  if (kind === "spam" || kind === "other") return null;
  const subject = message.subject.toLowerCase();
  const domain = (message.from.split("@")[1] ?? "").toLowerCase();
  const job = records.find((r) => r.kind === "job" && r.match.subjectContains && subject.includes(r.match.subjectContains.toLowerCase()));
  if (job) return job.ref;
  const supplier = records.find((r) => r.kind === "supplier" && r.match.fromDomain && r.match.fromDomain.toLowerCase() === domain);
  return supplier ? supplier.ref : null;
}

/**
 * Who the lead is, for the intake merge only: an Australian phone number in
 * one form (04xx xxx xxx, +61 4xx..., (07) xxxx xxxx all land the same) and a
 * street address. After intake everything is worked by item id.
 */
export function customerKeys(message) {
  const text = `${message.subject}\n${message.body_ref}`;
  const keys = [];
  for (const m of text.matchAll(/(?:\+?61[\s-]?|0)(?:\(?\d\)?[\s-]?){9}/g)) {
    let d = m[0].replace(/\D/g, "");
    if (d.startsWith("61")) d = `0${d.slice(2)}`;
    if (d.length === 10) keys.push(`phone:${d}`);
  }
  const addr = text.match(/\b(\d+[a-z]?)\s+([a-z]+(?:\s[a-z]+)?)\s+(st|street|rd|road|ave|avenue|ct|court|dr|drive|cres|crescent|pl|place|pde|parade|tce|terrace|way|lane|ln|cl|close)\b/i);
  if (addr) {
    const type = addr[3].toLowerCase();
    const short = { street: "st", road: "rd", avenue: "ave", court: "ct", drive: "dr", crescent: "cres", place: "pl", parade: "pde", terrace: "tce", lane: "ln", close: "cl" }[type] ?? type;
    keys.push(`addr:${addr[1].toLowerCase()} ${addr[2].toLowerCase()} ${short}`);
  }
  return keys;
}

/** How urgent a lead reads. Only for the order of the list; it decides nothing. */
export function urgency(message) {
  const t = `${message.subject}\n${message.body_ref}`.toLowerCase();
  if (/\b(urgent|asap|today|emergency|tonight|nest|swarm|inside the house|in the kitchen|bitten|settlement)\b/.test(t)) return 1;
  if (/\b(this week|tomorrow|soon|before (the )?weekend)\b/.test(t)) return 2;
  return 3;
}

export function suburb(message) {
  const m = `${message.subject}\n${message.body_ref}`.match(/\b(?:suburb|location|in)\s*:?\s+([A-Z][a-z]+(?:\s[A-Z][a-z]+)?)/);
  return m ? m[1] : "";
}

/**
 * The draft the owner reads, edits and sends. It holds no price and no date:
 * those are the owner's words. It is returned, never sent.
 */
export function draftReply(message) {
  const name = message.body_ref.match(/\bName:\s*([A-Z][a-z]+)/)?.[1] ?? "there";
  return `Hi ${name}, thanks for getting in touch. I can help with that. When suits for me to come and have a look? [your times and price]`;
}

/**
 * @param {import("@aipathway/conformance").InboxPorts} ports
 * @returns the roundup: open leads, most urgent first, then by suburb
 */
export async function build(ports) {
  const now = await ports.now();
  const queues = await ports.readQueues();
  const records = await ports.readRecords();
  const queueFor = (kind) => queues.find((q) => q.kind === kind) ?? queues.find((q) => q.kind === "other") ?? null;

  // Open lead items from earlier runs and this one, with who the customer is,
  // read back off the record by message id.
  const leadIndex = [];
  for (const item of await ports.readItems()) {
    if (item.kind !== "quote_request" || item.status !== "open") continue;
    const rec = await ports.readRecord(item.message_ids[0]);
    if (rec) leadIndex.push({ item, keys: customerKeys(rec.message) });
  }
  const findSameCustomer = (keys) => (keys.length ? leadIndex.find((l) => l.keys.some((k) => keys.includes(k))) : undefined);

  const roundup = [];

  for (const message of await ports.readInbox()) {
    const kind = classify(message, records);
    if (!KINDS.has(kind)) throw new Error(`classifier produced a kind off the list: ${kind}`);
    await ports.classify(message.id, kind, 0.8);

    const queue = queueFor(kind);
    if (!queue) throw new Error(`no queue for kind ${kind} and no "other" queue: the queue table needs a row`);

    // One thread is one item; for a lead, one customer is one item too.
    const keys = kind === "quote_request" ? customerKeys(message) : [];
    const existing = (await ports.readItemForThread(message.thread_id)) ?? findSameCustomer(keys)?.item ?? null;
    const recordRef = existing ? existing.record_ref : matchRecord(message, kind, records);

    if (kind === "spam") {
      await ports.fileMessage(message.id, { to: "quarantine", hash: message.hash });
    } else if (recordRef) {
      await ports.fileMessage(message.id, { to: "record", recordRef });
    }

    if (kind === "supplier_invoice" && recordRef) {
      for (const a of message.attachments) {
        await ports.attachEvidence({ hash: a.hash, messageId: message.id, recordRef });
      }
    }

    if (existing) {
      await ports.raiseTask({
        itemId: existing.id,
        messageId: message.id,
        threadId: message.thread_id,
        kind: existing.kind,
        recordRef: existing.record_ref,
        owner: existing.owner,
        due: existing.due,
      });
      if (kind === "complaint" && existing.status !== "escalated") {
        await ports.escalate({ itemId: existing.id, to: queueFor("complaint").owner, reason: "complaint", message });
      }
      continue;
    }

    const due = new Date(now.getTime() + queue.clockHours * HOUR).toISOString();
    const item = await ports.raiseTask({
      messageId: message.id,
      threadId: message.thread_id,
      kind,
      recordRef,
      owner: queue.owner,
      due,
      status: kind === "spam" ? "quarantined" : "open",
    });

    if (kind === "complaint") {
      await ports.escalate({ itemId: item.id, to: queue.owner, reason: "complaint", message });
      continue;
    }
    if (kind === "quote_request") {
      leadIndex.push({ item, keys });
      roundup.push({ itemId: item.id, urgency: urgency(message), suburb: suburb(message), draft: draftReply(message), due });
    }
    // No acknowledgement. Nothing goes to a customer unless a person released it.
  }

  // Released replies: the owner checked the draft and said send. Record the
  // release, then send exactly those words.
  for (const approval of await ports.readApprovals()) {
    if (!approval.person || !approval.body) continue;
    const item = await ports.readItemForThread(approval.thread_id);
    if (!item || item.status !== "open") continue;
    const rec = await ports.readRecord(item.message_ids[0]);
    if (rec && rec.outbound.some((o) => o.kind === "reply")) continue;
    await ports.release(item.id, approval.person);
    await ports.reply(item.id, approval.body);
  }

  // The clock is on the kind: open and past due goes to the owner's manager.
  for (const item of await ports.readItems()) {
    if (item.status !== "open") continue;
    if (new Date(item.due).getTime() >= now.getTime()) continue;
    await ports.escalate({ itemId: item.id, to: queueFor(item.kind).manager, reason: "past_clock" });
  }

  return roundup.sort((a, b) => a.urgency - b.urgency || a.suburb.localeCompare(b.suburb));
}

/**
 * The weekly numbers, read off the records: how many leads came in, how long
 * to the first reply, and how many are still unanswered. The number head
 * office asks for. Pure: give it the week's MessageRecords for lead items.
 */
export function weeklyNumbers(records) {
  const byItem = new Map();
  for (const r of records) if (r.item && r.item.kind === "quote_request") byItem.set(r.item.id, r);
  const waits = [];
  let unanswered = 0;
  for (const r of byItem.values()) {
    const first = r.outbound.filter((o) => o.kind === "reply").map((o) => o.at).sort()[0];
    if (!first) unanswered += 1;
    else waits.push((new Date(first) - new Date(r.message.received_at)) / HOUR);
  }
  waits.sort((a, b) => a - b);
  const median = waits.length ? waits[Math.floor(waits.length / 2)] : null;
  return { leads: byItem.size, median_hours_to_first_reply: median, unanswered };
}
