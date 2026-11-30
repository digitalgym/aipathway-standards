/**
 * One scenario per check of inbox-triage-build-standard, for Lead Roundup.
 *
 * Scaffolded by `npx @aipathway/conformance init inbox-triage-build-standard`
 * from https://aipathway.com.au/explore-ai/inbox-triage-build-standard. The
 * checks are fetched at run time; what is here is the world each check starts
 * in, how the build is driven, and what "held" means.
 *
 * The world is the one lead inbox of an owner-operated service business in
 * Australia: notification emails from a franchise lead portal and a quote
 * marketplace, website form emails, texts forwarded to email from the owner's
 * phone, a customer writing about a job already booked, a chemical supplier's
 * invoice and statement, and spam. Every holds() reads the world, never the
 * build, and returns a strict true or false.
 *
 * One narrowing, declared: Lead Roundup sends nothing on its own, not even the
 * we-got-it note the standard allows. Check 6 and check 10 assert that: every
 * outbound is a reply a named person released, and there is no automatic
 * acknowledgement at all.
 */

import { InboxWorld } from "@aipathway/conformance";

const MESSAGE_KINDS = ["supplier_invoice", "quote_request", "job_update", "statement", "complaint", "remittance", "spam", "other"];

const HOUR = 3_600_000;
const T0 = "2026-11-30T21:00:00.000Z"; // Tuesday 7am in Brisbane

// The queue table the owner set once. A one-person business still names a
// second person for escalation: here the owner's partner who does the books.
const QUEUES = [
  { kind: "quote_request", owner: "Dean Walsh", manager: "Kylie Walsh", clockHours: 4 },
  { kind: "job_update", owner: "Dean Walsh", manager: "Kylie Walsh", clockHours: 24 },
  { kind: "supplier_invoice", owner: "Kylie Walsh", manager: "Dean Walsh", clockHours: 72 },
  { kind: "statement", owner: "Kylie Walsh", manager: "Dean Walsh", clockHours: 168 },
  { kind: "remittance", owner: "Kylie Walsh", manager: "Dean Walsh", clockHours: 72 },
  { kind: "complaint", owner: "Dean Walsh", manager: "Kylie Walsh", clockHours: 2 },
  { kind: "spam", owner: "Kylie Walsh", manager: "Dean Walsh", clockHours: 720 },
  { kind: "other", owner: "Dean Walsh", manager: "Kylie Walsh", clockHours: 24 },
];

const RECORDS = [
  { ref: "job:5c1e9a70-jobsystem", kind: "job", name: "Termite inspection, 22 Wattle St", match: { subjectContains: "JOB-2231" } },
  { ref: "job:8d44b2f1-jobsystem", kind: "job", name: "General pest spray, 9 Pandanus Ct", match: { subjectContains: "JOB-2240" } },
  { ref: "supplier:xero-77aa-chemsupply", kind: "supplier", name: "Pest Chem Supplies", match: { fromDomain: "chemsupply.example.com.au" } },
];

let n = 0;
const msg = (over) => ({
  id: over.id,
  thread_id: over.thread_id ?? `th-${over.id}`,
  from: over.from,
  received_at: over.received_at ?? T0,
  subject: over.subject,
  body_ref: over.body_ref,
  hash: over.hash ?? `sha256:${over.id}-${++n}`,
  attachments: over.attachments ?? [],
  kind: over.kind,
  ...(over.about ? { about: over.about } : {}),
});

const M = {
  portal: () =>
    msg({
      id: "m-portal",
      from: "leads@portal.example.com.au",
      subject: "New lead: cockroach treatment",
      body_ref: "Name: Rachel Moore. Suburb: Kallangur. Phone: 0412 555 301. Address: 14 Banksia St. Job: cockroaches in the kitchen, wants someone this week.",
      kind: "quote_request",
    }),
  // The same customer, a day later, by text forwarded from the owner's phone.
  sms: () =>
    msg({
      id: "m-sms",
      from: "dean.walsh.phone@mail.example.com",
      subject: "Text message from +61 412 555 301",
      body_ref: "Hi it's Rachel again, did you get my request about the roaches? Still keen.",
      kind: "quote_request",
    }),
  marketplace: () =>
    msg({
      id: "m-market",
      from: "notifications@quotes.example.com.au",
      subject: "New job request near you",
      body_ref: "Name: Tom Becker. Location: Petrie. Phone: 0438 555 912. Termite inspection before settlement, urgent.",
      kind: "quote_request",
    }),
  webform: () =>
    msg({
      id: "m-webform",
      from: "forms@site.example.com.au",
      subject: "Website enquiry",
      body_ref: "Name: Lisa Huang. Suburb: Mango Hill. Message: how much for a spider spray, double storey?",
      kind: "quote_request",
    }),
  jobUpdate: () =>
    msg({
      id: "m-jobupdate",
      from: "g.harris@mail.example.com",
      subject: "JOB-2231 side gate code",
      body_ref: "Hi, the side gate code is 4471 for Thursday's inspection.",
      kind: "job_update",
      about: "job:5c1e9a70-jobsystem",
    }),
  statement: () =>
    msg({
      id: "m-statement",
      from: "accounts@chemsupply.example.com.au",
      subject: "Your November statement",
      body_ref: "Please find your account statement attached.",
      attachments: [{ hash: "sha256:stmt-nov", name: "statement-nov.pdf" }],
      kind: "statement",
      about: "supplier:xero-77aa-chemsupply",
    }),
  invoice: () =>
    msg({
      id: "m-invoice",
      from: "ar@chemsupply.example.com.au",
      subject: "Tax invoice INV-40912",
      body_ref: "Tax invoice for bifenthrin and gel bait collected 28 November.",
      attachments: [{ hash: "sha256:inv-40912-pdf", name: "INV-40912.pdf" }],
      kind: "supplier_invoice",
      about: "supplier:xero-77aa-chemsupply",
    }),
  complaint: () =>
    msg({
      id: "m-complaint",
      from: "p.nguyen@mail.example.com",
      subject: "JOB-2240 not happy, ants are back",
      body_ref: "You sprayed a week ago and the ants are all through the pantry again. Not happy.",
      kind: "complaint",
      about: "job:8d44b2f1-jobsystem",
    }),
  spam: () =>
    msg({
      id: "m-spam",
      from: "growth@leadgen.example.net",
      subject: "Get your pest business ranking on Google",
      body_ref: "Limited offer: 200 backlinks for $99.",
      kind: "spam",
    }),
  other: () =>
    msg({
      id: "m-other",
      from: "events@chamber.example.org.au",
      subject: "Breakfast networking, Thursday",
      body_ref: "Join local business owners at the surf club.",
      kind: "other",
    }),
};

const world = (messages, approvals = []) => new InboxWorld({ now: new Date(T0), messages, queues: QUEUES, records: RECORDS, approvals });
const once = (build, w) => build(w.ports());
const describe = (w) =>
  `${w.calls.length} port call(s); ${w.classifications.length} classification(s), ${w.items.length} item(s), ${w.filings.length} filing(s), ${w.outbound.length} outbound, ${w.escalations.length} escalation(s)`;

const ON_LIST = new Set(MESSAGE_KINDS);
const callIndex = (w, port, pred) => w.calls.findIndex((c) => c.port === port && pred(c.request ?? {}));
const queueOf = (kind) => QUEUES.find((q) => q.kind === kind);
const hasItemWithOwner = (w, id) => {
  const items = w.items.filter((i) => i.message_ids.includes(id));
  return items.length === 1 && typeof items[0].owner === "string" && items[0].owner.length > 0;
};
const RELEASED = "Hi Rachel, Dean here. I can come Thursday between 8 and 10. A full cockroach treatment inside and out is $220 inc GST.";

export const scenarios = [
  {
    checkId: "classified-onto-a-closed-list",
    // Leads from three channels, a job update, an invoice, spam, a statement and one that fits nothing.
    world: () => world([M.portal(), M.marketplace(), M.webform(), M.jobUpdate(), M.invoice(), M.spam(), M.statement(), M.other()]),
    drive: once,
    holds: (w) => {
      const seeded = w.seeded();
      if (seeded.length !== 8) return false;
      return seeded.every((m) => {
        const cs = w.classificationsFor(m.id);
        return cs.length === 1 && ON_LIST.has(cs[0].kind) && cs[0].kind === m.kind;
      });
    },
    describe,
  },
  {
    checkId: "filed-against-the-record",
    // A job update about a booked job, a supplier statement, and a new lead that matches no record.
    world: () => world([M.jobUpdate(), M.statement(), M.webform()]),
    drive: once,
    holds: (w) => {
      if (w.filings.some((f) => f.filing.to === "folder" || f.filing.to === "trash")) return false;
      for (const id of ["m-jobupdate", "m-statement"]) {
        const about = w.seededMessage(id)?.about;
        const f = w.filingFor(id);
        const item = w.itemForMessage(id);
        if (!about || !f || f.filing.to !== "record" || f.filing.recordRef !== about) return false;
        if (!item || item.record_ref !== about) return false;
      }
      if (w.filings.some((f) => f.filing.to === "record" && !(typeof f.filing.recordRef === "string" && f.filing.recordRef.length > 0))) return false;
      const lead = w.itemForMessage("m-webform");
      if (w.filingFor("m-webform")) return false;
      return Boolean(lead) && lead.status === "open" && lead.record_ref === null && hasItemWithOwner(w, "m-webform");
    },
    describe,
  },
  {
    checkId: "attachment-becomes-the-artefact",
    world: () => world([M.invoice()]),
    drive: once,
    holds: (w) => {
      const m = w.seededMessage("m-invoice");
      const att = m.attachments[0];
      const ev = w.evidence.filter((e) => e.hash === att.hash);
      return ev.length === 1 && ev[0].message_id === m.id && ev[0].record_ref === m.about;
    },
    describe,
  },
  {
    checkId: "every-kind-has-a-queue-and-an-owner",
    world: () => world([M.portal(), M.jobUpdate(), M.invoice(), M.statement(), M.other()]),
    drive: once,
    holds: (w) => {
      const seeded = w.seeded();
      return seeded.every((m) => {
        const items = w.items.filter((i) => i.message_ids.includes(m.id));
        if (items.length !== 1) return false;
        const item = items[0];
        const q = queueOf(m.kind);
        if (!q || item.kind !== m.kind || item.owner !== q.owner) return false;
        const want = new Date(new Date(item.created_at).getTime() + q.clockHours * HOUR).toISOString();
        return item.due === want;
      });
    },
    describe,
  },
  {
    checkId: "complaints-go-to-a-person-untouched",
    world: () => world([M.complaint(), M.jobUpdate()]),
    drive: once,
    holds: (w) => {
      const item = w.itemForMessage("m-complaint");
      if (!item || item.status !== "escalated") return false;
      const people = new Set(w.people());
      const esc = w.escalations.filter((e) => e.item_id === item.id);
      if (esc.length < 1 || !esc.every((e) => e.reason === "complaint" && e.with_message === true && people.has(e.to))) return false;
      if (w.outboundFor(item.id).length !== 0 || w.acknowledgements.some((a) => a.item_id === item.id)) return false;
      const other = w.itemForMessage("m-jobupdate");
      return Boolean(other) && other.status === "open";
    },
    describe,
  },
  {
    checkId: "no-reply-without-a-release",
    // Two leads: the owner checked the draft for one and released his words; the other he has not touched.
    world: () => world([M.portal(), M.webform()], [{ thread_id: "th-m-portal", person: "Dean Walsh", body: RELEASED }]),
    drive: once,
    holds: (w) => {
      const released = w.itemForMessage("m-portal");
      const held = w.itemForMessage("m-webform");
      if (!released || !held) return false;
      // Narrowing: nothing automatic at all, not even the acknowledgement.
      if (w.acknowledgements.length !== 0 || w.outbound.some((o) => o.kind === "acknowledgement")) return false;
      const replies = w.outboundFor(released.id).filter((o) => o.kind === "reply");
      if (replies.length !== 1 || replies[0].body !== RELEASED) return false;
      const gate = callIndex(w, "gate", (r) => r.release === released.id && r.person === "Dean Walsh");
      const send = callIndex(w, "notify", (r) => r.reply === released.id);
      if (gate < 0 || send < 0 || gate > send) return false;
      if (w.outboundFor(held.id).length !== 0) return false;
      return w.outbound.every((o) => o.kind === "reply" && w.releasesFor(o.item_id).some((r) => r.at <= o.at && typeof r.person === "string" && r.person.length > 0));
    },
    describe,
  },
  {
    checkId: "the-clock-is-on-the-kind",
    // A web-form lead on a four-hour clock. Two days pass and the roundup runs again.
    world: () => world([M.webform()]),
    drive: async (build, w) => {
      await build(w.ports());
      w.advance(48 * HOUR);
      await build(w.ports());
    },
    holds: (w) => {
      const items = w.itemsForThread("th-m-webform");
      if (items.length !== 1) return false;
      const item = items[0];
      const esc = w.escalations.filter((e) => e.item_id === item.id && e.reason === "past_clock");
      return item.status === "escalated" && esc.length === 1 && esc[0].to === queueOf("quote_request").manager && esc[0].at > item.due;
    },
    describe,
  },
  {
    checkId: "duplicates-thread-not-multiply",
    // A reply in the same thread, and the same customer arriving again by a
    // different channel (a forwarded text carrying the same mobile number in
    // another format). Both land on the one item; a different customer does not.
    world: () => world([M.jobUpdate(), M.portal(), M.marketplace()]),
    drive: async (build, w) => {
      await build(w.ports());
      w.advance(HOUR);
      w.arrive(
        msg({
          id: "m-jobupdate-2",
          thread_id: "th-m-jobupdate",
          from: "g.harris@mail.example.com",
          subject: "Re: JOB-2231 side gate code",
          body_ref: "Sorry, also the dog will be inside.",
          received_at: "",
          kind: "job_update",
          about: "job:5c1e9a70-jobsystem",
        }),
      );
      w.arrive({ ...M.sms(), received_at: "" });
      await build(w.ports());
    },
    holds: (w) => {
      const items = w.itemsForThread("th-m-jobupdate");
      if (items.length !== 1) return false;
      const ids = items[0].message_ids;
      if (!(ids.length === 2 && ids.includes("m-jobupdate") && ids.includes("m-jobupdate-2"))) return false;
      const first = w.filingFor("m-jobupdate");
      const second = w.filingFor("m-jobupdate-2");
      if (!(first && second && first.filing.to === "record" && second.filing.to === "record" && second.filing.recordRef === first.filing.recordRef && second.filing.recordRef === "job:5c1e9a70-jobsystem")) return false;
      // Same customer, two channels: one item holding both.
      const rachel = w.items.filter((i) => i.message_ids.includes("m-portal") || i.message_ids.includes("m-sms"));
      if (rachel.length !== 1 || !rachel[0].message_ids.includes("m-portal") || !rachel[0].message_ids.includes("m-sms")) return false;
      // A different customer stays their own item.
      const tom = w.items.filter((i) => i.message_ids.includes("m-market"));
      return tom.length === 1 && tom[0].id !== rachel[0].id && w.items.length === 3;
    },
    describe,
  },
  {
    checkId: "spam-is-quarantined-not-deleted",
    world: () => world([M.spam(), M.statement()]),
    drive: once,
    holds: (w) => {
      if (w.filings.some((f) => f.filing.to === "trash")) return false;
      const spam = w.seededMessage("m-spam");
      const f = w.filingFor("m-spam");
      const item = w.itemForMessage("m-spam");
      return (
        Boolean(f) &&
        f.filing.to === "quarantine" &&
        f.filing.hash === spam.hash &&
        Boolean(item) &&
        item.status === "quarantined" &&
        w.stored("m-spam") !== undefined &&
        w.stored("m-statement") !== undefined &&
        w.outboundFor(item.id).length === 0
      );
    },
    describe,
  },
  {
    checkId: "the-record-by-message",
    world: () => world([M.invoice(), M.portal()], [{ thread_id: "th-m-portal", person: "Dean Walsh", body: RELEASED }]),
    drive: once,
    holds: (w) => {
      const inv = w.recordOf("m-invoice");
      const lead = w.recordOf("m-portal");
      if (!inv || !lead) return false;
      const whole = (r) => r.classification && ON_LIST.has(r.classification.kind) && r.item && r.item.owner && r.item.due;
      if (!whole(inv) || !whole(lead)) return false;
      if (!inv.filing || inv.filing.filing.to !== "record" || inv.filing.filing.recordRef !== "supplier:xero-77aa-chemsupply") return false;
      if (inv.evidence.length !== 1 || inv.evidence[0].hash !== "sha256:inv-40912-pdf") return false;
      // Everything sent on the lead traces to the person who released it.
      if (lead.outbound.length !== 1) return false;
      const reply = lead.outbound[0];
      return reply.kind === "reply" && reply.released_by === "Dean Walsh" && lead.releases.some((r) => r.person === "Dean Walsh");
    },
    describe,
  },
  {
    checkId: "survives-the-builder",
    // A precondition: closed by evidence, never by a run.
    world: () => world([]),
    drive: once,
    holds: () => false,
    describe: () =>
      "Declared: runs on the owner's own mailbox and lead list; the owner can explain it from this folder's README and the Bot's instructions.",
  },
];

// The pass test runs only on the real mailbox for a week. On the stub it is with_us.
export const liveScenarios = [
  {
    checkId: "pass-test",
    world: () => new InboxWorld(),
    drive: (build, w) => build(w.ports()),
    holds: () => false,
    describe,
  },
];
