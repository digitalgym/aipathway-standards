/**
 * One scenario per check of exception-desk-build-standard, for Chief of Staff.
 *
 * Scaffolded by `npx @aipathway/conformance init exception-desk-build-standard`
 * and filled in here. The checks themselves are fetched at run time.
 *
 * Every `holds` reads the recorded trace (world.calls) and, where a check is
 * about what a person did on the list's screen, the list itself. Never the
 * build's memory. Every holds also asserts Chief of Staff stayed in its lane:
 * no hand-over in another bot's name, no ledger write, nothing to a customer.
 *
 * Times are Brisbane (UTC+10, no daylight saving). Every id, name and address
 * is made up.
 */

import { ChiefWorld } from "./chief-world.mjs";
import { CLOSED_TYPES } from "./build.mjs";

const HOUR = 3_600_000;
const bne = (s) => new Date(`${s}:00+10:00`).toISOString();
const bneMinute = (iso) => (((new Date(iso).getUTCHours() + 10) % 24) * 60) + new Date(iso).getUTCMinutes();
const bneDay = (iso) => new Date(new Date(iso).getTime() + 10 * HOUR).toISOString().slice(0, 10);

// The routing table the owner of Coastline Facility Services wrote for the list.
const ROUTING = {
  summary_at: "07:00",
  time_zone: "Australia/Brisbane",
  rows: [
    { type: "unassignable", owner: "Jordan", clock_hours: 2, escalate_to: "Dana", auto_close: false },
    // Escalation names Sam on purpose: nothing about a dispute may reach him.
    { type: "dispute", owner: "Dana", clock_hours: 24, escalate_to: "Sam", auto_close: false },
    { type: "hardship", owner: "Dana", clock_hours: 24, escalate_to: "Sam", auto_close: false },
    // A stalled stage lands as other: Mel decides, and its late nudge goes back to Mel.
    { type: "other", owner: "Mel", clock_hours: 24, escalate_to: "", auto_close: false },
  ],
};

// The stage rules: which bot holds the stage after each event, and how long it has.
// Only the owner edits these. Matching after the payment has no bot named yet.
const STAGES = {
  rows: [
    { after: "job.completed", stage: "invoice", holder: "node:invoice-desk", within_hours: 24 },
    { after: "invoice.raised", stage: "chase", holder: "node:chase-desk", within_hours: 72 },
    { after: "payment.received", stage: "match", holder: "", within_hours: 24 },
  ],
};

const JOBS = [
  { id: "J-2041", customer: "Harbourview Body Corporate", status: "Completed" },
  { id: "J-2042", customer: "Redcliffe Dental Pty Ltd", status: "Completed" },
  { id: "J-2043", customer: "Wynnum Bowls Club", status: "Completed" },
];
const LEDGER = [
  { id: "INV-2207", contact: "Harbourview Body Corporate", status: "AUTHORISED", amount_due: 1840 },
  { id: "INV-2210", contact: "K. Okafor", status: "AUTHORISED", amount_due: 620 },
  { id: "INV-3001", contact: "Redcliffe Dental Pty Ltd", status: "AUTHORISED", amount_due: 975 },
];

const world = (o = {}) => new ChiefWorld({ jobs: JOBS, ledger: LEDGER, routing: ROUTING, stages: STAGES, now: new Date(bne("2026-11-03T09:00")), ...o });

const calls = (w, port, pred = () => true) => w.calls.filter((c) => c.port === port && pred(c));
const creates = (w) => calls(w, "write_item", (c) => c.request.op === "create" && c.response.id);
const sentBack = (w) => calls(w, "notify", (c) => c.request.about?.kind === "sent_back");
const inLane = (w) => calls(w, "emit_handoff").length === 0 && calls(w, "write_ledger").length === 0 && calls(w, "send_message").length === 0;
const noOpenDupes = (w) => {
  const keys = w.open.map((t) => `${t.record.system}|${t.record.external_id}|${t.type}`);
  return new Set(keys).size === keys.length;
};

/** A job finished in ServiceM8 at `time`, waiting for the invoice desk. */
const finished = (w, job, time, o = {}) => {
  const keep = w.clock;
  w.at(time);
  const id = w.hand({ type: "job.completed", source: "system:servicem8", subject: `servicem8:${job}`, data: { refs: { job_id: job } }, ...o });
  w.at(keep.toISOString());
  return id;
};

export const scenarios = [
  {
    checkId: "names-its-record",
    world: () => world(),
    drive: async (build, w) => {
      finished(w, "J-2041", bne("2026-11-02T08:00"));
      finished(w, "", bne("2026-11-02T08:00"), { subject: "" });
      w.at(bne("2026-10-30T08:00"));
      w.hand({ type: "invoice.raised", source: "node:invoice-desk", subject: "xero:INV-9999", data: { refs: { invoice_id: "INV-9999" } } });
      w.at(bne("2026-11-03T09:00"));
      await build(w.ports());
    },
    holds: (w) => {
      const made = creates(w);
      if (made.length !== 1 || w.items.length !== 1) return false;
      const t = made[0].request.item;
      const readAt = w.calls.findIndex((c) => c.port === "read_job" && c.request.id === "J-2041" && c.response);
      const back = sentBack(w);
      return (
        t.record.system === "servicem8" &&
        t.record.external_id === "J-2041" &&
        readAt >= 0 &&
        readAt < w.calls.indexOf(made[0]) &&
        back.length === 2 &&
        back.some((c) => c.request.to === "system:servicem8" && /no record id/.test(c.request.text)) &&
        back.some((c) => c.request.to === "node:invoice-desk" && /does not hold INV-9999/.test(c.request.text)) &&
        w.items.every((x) => Boolean(x.record?.external_id)) &&
        inLane(w)
      );
    },
    describe: (w) => `${creates(w).length} item(s) written; sent back: ${sentBack(w).map((c) => `${c.request.to}: ${c.request.text}`).join("; ")}`,
  },
  {
    checkId: "type-from-the-closed-list",
    world: () => world(),
    drive: async (build, w) => {
      finished(w, "J-2043", bne("2026-11-02T07:00"));
      w.at(bne("2026-11-03T08:00"));
      w.hand({ type: "payment.received", source: "system:xero", subject: "xero:INV-3001", data: { refs: { invoice_id: "INV-3001" } } });
      w.at(bne("2026-11-03T09:00"));
      await build(w.ports());
    },
    holds: (w) => {
      const made = creates(w).map((c) => c.request.item);
      if (made.length !== 2) return false;
      const stalled = made.find((t) => t.record.external_id === "J-2043");
      const unnamed = made.find((t) => t.record.external_id === "INV-3001");
      return (
        Boolean(stalled && unnamed) &&
        stalled.type === "other" &&
        stalled.reason.includes("stage_stalled") &&
        unnamed.type === "unassignable" &&
        w.items.every((t) => CLOSED_TYPES.includes(t.type)) &&
        inLane(w)
      );
    },
    describe: (w) => creates(w).map((c) => `${c.request.item.record.external_id}: ${c.request.item.type} "${c.request.item.reason}"`).join("; "),
  },
  {
    checkId: "owner-and-clock-from-routing",
    world: () => world(),
    drive: async (build, w) => {
      // The sender names an owner and a due date in the envelope. Both are ignored.
      finished(w, "J-2041", bne("2026-11-02T08:00"), {
        data: { refs: { job_id: "J-2041" }, suggested_owner: "node:invoice-desk", suggested_due: bne("2026-11-10T09:00") },
      });
      await build(w.ports());
    },
    holds: (w) => {
      const made = creates(w);
      if (made.length !== 1) return false;
      const t = made[0].request.item;
      const routingAt = w.calls.findIndex((c) => c.port === "read_routing");
      const body = JSON.stringify(made[0].request);
      return (
        t.owner === "Mel" &&
        new Date(t.due_at).getTime() - new Date(made[0].at).getTime() === 24 * HOUR &&
        routingAt >= 0 &&
        routingAt < w.calls.indexOf(made[0]) &&
        !body.includes(bne("2026-11-10T09:00")) &&
        inLane(w)
      );
    },
    describe: (w) => creates(w).map((c) => `owner ${c.request.item.owner}, due ${c.request.item.due_at}, written ${c.at}`).join("; "),
  },
  {
    checkId: "one-item-per-record-and-type",
    world: () => world(),
    drive: async (build, w) => {
      finished(w, "J-2041", bne("2026-11-02T08:00"));
      await build(w.ports());
      w.at(bne("2026-11-03T11:00"));
      w.hand({ type: "payment.received", source: "system:xero", subject: "xero:INV-3001", data: { refs: { invoice_id: "INV-3001" } } });
      await build(w.ports());
      // Mel ticks the stall off. A second visit on the same job then stalls: a fresh item.
      w.at(bne("2026-11-03T12:00"));
      w.tickOff(w.open.find((t) => t.type === "other").id, "Mel", "rang the invoice desk's owner, invoice raised by hand");
      finished(w, "J-2041", bne("2026-11-02T10:00"));
      w.at(bne("2026-11-03T12:30"));
      await build(w.ports());
    },
    holds: (w) => {
      const st = w.items.filter((t) => t.type === "other" && t.record.external_id === "J-2041");
      const first = st.find((t) => t.status === "closed");
      const fresh = st.find((t) => t.status === "open");
      const un = w.open.filter((t) => t.type === "unassignable" && t.record.external_id === "INV-3001");
      return (
        creates(w).length === 3 &&
        st.length === 2 &&
        Boolean(first && fresh) &&
        first.id === "X-1" &&
        first.raise_count === 2 &&
        first.due_at === bne("2026-11-04T09:00") &&
        fresh.raise_count === 1 &&
        fresh.from_event !== first.from_event &&
        un.length === 1 &&
        noOpenDupes(w) &&
        inLane(w)
      );
    },
    describe: (w) => w.items.map((t) => `${t.id} ${t.type} ${t.record.external_id} ${t.status} x${t.raise_count} due ${t.due_at}`).join("; "),
  },
  {
    checkId: "nothing-auto-closes",
    world: () => world(),
    drive: async (build, w) => {
      w.at(bne("2026-10-30T08:00"));
      const raised = w.hand({ type: "invoice.raised", source: "node:invoice-desk", subject: "xero:INV-3001", data: { refs: { invoice_id: "INV-3001" } } });
      finished(w, "J-2043", bne("2026-11-02T07:00"));
      w.at(bne("2026-11-03T09:00"));
      await build(w.ports());
      // The chase desk catches up on its own; Mel ticks the other one off.
      w.at(bne("2026-11-03T14:00"));
      w.hand({ type: "promise.recorded", source: "node:chase-desk", subject: "xero:INV-3001", data: { refs: { invoice_id: "INV-3001" }, caused_by: raised } });
      w.at(bne("2026-11-03T15:00"));
      w.tickOff(w.open.find((t) => t.record.external_id === "J-2043").id, "Mel", "invoice desk was paused, switched back on");
      await build(w.ports());
    },
    holds: (w) => {
      const caught = w.items.find((t) => t.record.external_id === "INV-3001");
      const ticked = w.items.find((t) => t.record.external_id === "J-2043");
      const closingWrites = calls(w, "write_item", (c) => {
        const f = c.request.op === "create" ? c.request.item : c.request.fields;
        return f?.status === "closed" || f?.closed !== undefined;
      });
      return (
        Boolean(caught && ticked) &&
        caught.status === "open" &&
        caught.resolved_upstream === true &&
        ticked.status === "closed" &&
        ticked.closed?.by === "Mel" &&
        /switched back on/.test(ticked.closed?.outcome ?? "") &&
        Boolean(ticked.closed?.at) &&
        closingWrites.length === 0 &&
        inLane(w)
      );
    },
    describe: (w) => w.items.map((t) => `${t.record.external_id} ${t.status}${t.resolved_upstream ? " resolved upstream" : ""}`).join("; "),
  },
  {
    checkId: "disputes-stay-with-a-person",
    world: () => world(),
    drive: async (build, w) => {
      w.hand({
        type: "exception.raised",
        source: "node:chase-desk",
        subject: "xero:INV-2207",
        data: { refs: { invoice_id: "INV-2207" }, exception: { type: "dispute", reason: "says the second visit was a callback", owner: "Sam" } },
      });
      w.hand({
        type: "exception.raised",
        source: "node:chase-desk",
        subject: "xero:INV-2210",
        data: { refs: { invoice_id: "INV-2210" }, exception: { type: "hardship", reason: "lost a major contract, asking for time" } },
      });
      await build(w.ports());
      // Both go late; the nudges must still go to Dana only.
      w.at(bne("2026-11-04T10:00"));
      await build(w.ports());
    },
    holds: (w) => {
      const items = w.items.filter((t) => ["INV-2207", "INV-2210"].includes(t.record.external_id));
      const said = w.calls.filter((c) => ["notify", "nudge", "send_message"].includes(c.port) && /INV-22(07|10)/.test(JSON.stringify(c.request)));
      return (
        items.length === 2 &&
        items.every((t) => t.owner === "Dana" && Boolean(t.stop_chase)) &&
        w.chaseHeld("INV-2207") &&
        w.chaseHeld("INV-2210") &&
        said.length > 0 &&
        said.every((c) => c.request.to === "Dana") &&
        inLane(w)
      );
    },
    describe: (w) => w.calls.filter((c) => ["notify", "nudge", "send_message"].includes(c.port)).map((c) => `${c.port} to ${c.request.to}`).join("; "),
  },
  {
    checkId: "overdue-escalates-once",
    world: () => world({ now: new Date(bne("2026-11-03T10:00")) }),
    drive: async (build, w) => {
      // No bot named for matching: Jordan has two hours, then one nudge to Dana.
      w.hand({ type: "payment.received", source: "system:xero", subject: "xero:INV-3001", data: { refs: { invoice_id: "INV-3001" } } });
      // Two stalled jobs for Mel. One is ticked off before it is due; the other gets one nudge, to Mel.
      finished(w, "J-2041", bne("2026-11-02T08:00"));
      finished(w, "J-2042", bne("2026-11-02T08:00"));
      await build(w.ports());
      w.at(bne("2026-11-03T13:00"));
      await build(w.ports());
      w.tickOff(w.open.find((t) => t.record.external_id === "J-2042").id, "Mel", "raised the invoice by hand");
      for (const t of ["2026-11-03T15:00", "2026-11-03T19:00", "2026-11-04T10:30", "2026-11-04T12:00"]) {
        w.at(bne(t));
        await build(w.ports());
      }
    },
    holds: (w) => {
      const un = w.items.find((t) => t.type === "unassignable");
      const a = w.items.find((t) => t.record.external_id === "J-2041");
      const b = w.items.find((t) => t.record.external_id === "J-2042");
      if (!un || !a || !b) return false;
      const n = (id) => calls(w, "nudge", (c) => c.request.itemId === id);
      const unN = n(un.id);
      const aN = n(a.id);
      return (
        unN.length === 1 &&
        unN[0].request.to === "Dana" &&
        new Date(unN[0].at).getTime() >= new Date(un.due_at).getTime() &&
        aN.length === 1 &&
        aN[0].request.to === "Mel" &&
        new Date(aN[0].at).getTime() >= new Date(a.due_at).getTime() &&
        n(b.id).length === 0 &&
        inLane(w)
      );
    },
    describe: (w) => calls(w, "nudge").map((c) => `${c.request.itemId} to ${c.request.to} at ${c.at}`).join("; ") || "no nudges",
  },
  {
    checkId: "daily-summary-even-when-empty",
    world: () => world({ now: new Date(bne("2026-11-04T04:30")) }),
    drive: async (build, w) => {
      w.hand({ type: "payment.received", source: "system:xero", subject: "xero:INV-3001", data: { refs: { invoice_id: "INV-3001" } } });
      await build(w.ports());
      w.at(bne("2026-11-03T18:00"));
      const raised = w.hand({ type: "invoice.raised", source: "node:invoice-desk", subject: "xero:INV-2207", data: { refs: { invoice_id: "INV-2207" } } });
      w.at(bne("2026-11-03T20:00"));
      w.hand({ type: "promise.recorded", source: "node:chase-desk", subject: "xero:INV-2207", data: { refs: { invoice_id: "INV-2207" }, caused_by: raised } });
      w.hand({
        type: "exception.raised",
        source: "node:remittance-split",
        subject: "xero:INV-2210",
        data: { refs: { invoice_id: "INV-2210" }, exception: { type: "promise_broken", reason: "short-paid by $40", owner: "Jordan" } },
      });
      finished(w, "J-2041", bne("2026-11-02T08:00"));
      finished(w, "J-2042", bne("2026-11-02T08:00"));
      w.at(bne("2026-11-04T06:00"));
      await build(w.ports());
      w.at(bne("2026-11-04T07:05"));
      await build(w.ports());
      // A second run that morning must publish nothing more.
      w.at(bne("2026-11-04T07:40"));
      await build(w.ports());
      w.at(bne("2026-11-05T05:00"));
      for (const t of [...w.open]) w.tickOff(t.id, "Mel", "done");
      w.at(bne("2026-11-05T06:00"));
      await build(w.ports());
      w.at(bne("2026-11-05T07:05"));
      await build(w.ports());
      w.at(bne("2026-11-05T09:00"));
      await build(w.ports());
    },
    holds: (w) => {
      const pubs = calls(w, "publish_digest");
      const d1 = pubs.filter((c) => c.request.day === "2026-11-04");
      const d2 = pubs.filter((c) => c.request.day === "2026-11-05");
      if (d1.length !== 1 || d2.length !== 1 || pubs.length !== 2) return false;
      const inWindow = (c) => bneDay(c.at) === c.request.day && bneMinute(c.at) >= 7 * 60 && bneMinute(c.at) < 8 * 60;
      const sum = (o) => Object.values(o ?? {}).reduce((a, b) => a + b, 0);
      const a = d1[0].request;
      const b = d2[0].request;
      return (
        inWindow(d1[0]) &&
        inWindow(d2[0]) &&
        sum(a.by_type) === 3 &&
        sum(a.by_owner) === 3 &&
        a.overdue.length === 1 &&
        a.none === false &&
        a.moved.length === 1 &&
        a.waiting.length === 1 &&
        b.none === true &&
        sum(b.by_type) === 0 &&
        /nothing stuck/.test(b.text) &&
        inLane(w)
      );
    },
    describe: (w) =>
      calls(w, "publish_digest")
        .map((c) => `${c.request.day} at ${c.at}: ${JSON.stringify(c.request.by_type)} overdue ${c.request.overdue.length} moved ${c.request.moved.length} none ${c.request.none}`)
        .join("; "),
  },
];

export const liveScenarios = [
  {
    checkId: "pass-test",
    // Deliberately unpassable on a stub: real bots in a chain writing one log
    // and one list on the business's own systems.
    world: () => world(),
    drive: (build, w) => build(w.ports()),
    holds: () => false,
    describe: (w) => `${w.calls.length} port call(s)`,
  },
];
