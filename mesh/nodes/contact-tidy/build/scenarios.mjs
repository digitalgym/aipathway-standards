/**
 * One scenario per check of exception-desk-build-standard, for Contact Tidy.
 *
 * Scaffolded by `npx @aipathway/conformance init exception-desk-build-standard`
 * and filled in here. The checks themselves are fetched at run time.
 *
 * Every `holds` reads the recorded trace (world.calls) and, where a check is
 * about what a person did on the list's screen, the list itself. Never the
 * build's memory.
 */

import { CLOSED_TYPES } from "./build.mjs";
import { HOUR, bne, bneMinute, bneDay, ROUTING, FLAGGED, world, calls, creates, sentBack, noOpenDupes } from "./fixtures.mjs";

const routeOwner = (type) => (ROUTING.rows.find((r) => r.type === type) ?? ROUTING.rows.find((r) => r.type === "other")).owner;
const routeClock = (type) => (ROUTING.rows.find((r) => r.type === type) ?? ROUTING.rows.find((r) => r.type === "other")).clock_hours;

const bounceRow = (o = {}) => ({
  from: { standard: "chase-bot", surface: "bot" },
  label: "email_bounced",
  record: { system: "xero", external_id: "C-005" },
  reason: "statement email to the club bounced",
  ...o,
});

export const scenarios = [
  {
    checkId: "names-its-record",
    world: () => world(),
    drive: async (build, w) => {
      w.add(bounceRow());
      w.add(bounceRow({ from: { standard: "inbox-bot", surface: "bot" }, record: null, reason: "the strata manager's email bounced" }));
      w.add(bounceRow({ from: { standard: "invoice-desk", surface: "workspace" }, record: { system: "xero", external_id: "C-999" }, reason: "contact on a draft invoice" }));
      await build(w.ports());
    },
    holds: (w) => {
      const made = creates(w);
      if (made.length !== FLAGGED.length) return false;
      // Every item's ContactID came back from a ledger read before the item was written.
      const readBefore = (c) =>
        w.calls
          .slice(0, w.calls.indexOf(c))
          .some(
            (r) =>
              (r.port === "read_contact" && r.response?.id === c.request.fix.record.external_id) ||
              (r.port === "list_contacts" && (r.response ?? []).some((x) => x.id === c.request.fix.record.external_id)),
          );
      const back = sentBack(w);
      return (
        made.every((c) => c.request.fix.record.system === "xero" && readBefore(c)) &&
        made.every((c) => FLAGGED.includes(c.request.fix.record.external_id)) &&
        !w.fixes.some((t) => t.record.external_id === "C-999") &&
        back.length === 2 &&
        back.some((c) => c.request.to === "inbox-bot" && /no contact id/.test(c.request.text)) &&
        back.some((c) => c.request.to === "invoice-desk" && /does not hold C-999/.test(c.request.text)) &&
        w.fixes.every((x) => Boolean(x.record?.external_id))
      );
    },
    describe: (w) => `${creates(w).length} item(s) written for ${creates(w).map((c) => c.request.fix.record.external_id).join(",")}; sent back: ${sentBack(w).map((c) => `${c.request.to}: ${c.request.text}`).join("; ")}`,
  },
  {
    checkId: "type-from-the-closed-list",
    world: () => world(),
    drive: async (build, w) => {
      w.add({ from: { person: "Jordan", surface: "workspace" }, label: "missing_trading_name", record: { system: "xero", external_id: "C-009" }, reason: "invoices go out under the old strata name" });
      w.add({ from: { standard: "invoice-desk", surface: "code" }, label: "write_failed", record: { system: "xero", external_id: "C-001" }, reason: "contact update refused by the ledger" });
      await build(w.ports());
      w.at(bne("2026-11-30T07:35"));
      await build(w.ports());
    },
    holds: (w) => {
      const tn = w.fixes.find((t) => t.record.external_id === "C-009");
      const wf = w.fixes.find((t) => t.record.external_id === "C-001");
      const scanItems = w.fixes.filter((t) => t.raised_by?.standard === "contact-tidy");
      const [list] = calls(w, "publish_list");
      return (
        Boolean(tn && wf && list) &&
        tn.type === "other" &&
        tn.reason.includes("missing_trading_name") &&
        wf.type === "write_failed" &&
        scanItems.length === FLAGGED.length &&
        scanItems.every((t) => t.type === "other" && t.arrived_as.every((l) => t.reason.includes(l))) &&
        w.fixes.every((t) => CLOSED_TYPES.includes(t.type)) &&
        ["missing_trading_name", "duplicate_contact", "abn_cancelled", "email_empty"].every((l) => list.request.other_labels.includes(l)) &&
        !list.request.other_labels.some((l) => CLOSED_TYPES.includes(l))
      );
    },
    describe: (w) => w.fixes.map((t) => `${t.record.external_id}: ${t.type} "${t.reason.slice(0, 60)}"`).join("; "),
  },
  {
    checkId: "owner-and-clock-from-routing",
    world: () => world(),
    drive: async (build, w) => {
      w.add(bounceRow({ suggested_owner: "chase-bot", suggested_due: bne("2026-12-20T09:00") }));
      w.add({ from: { standard: "invoice-desk", surface: "code" }, label: "write_failed", record: { system: "xero", external_id: "C-001" }, reason: "contact update refused", suggested_owner: "Sam" });
      await build(w.ports());
    },
    holds: (w) => {
      const made = creates(w);
      if (made.length !== FLAGGED.length + 1) return false;
      const routingAt = w.calls.findIndex((c) => c.port === "read_routing");
      return (
        routingAt >= 0 &&
        made.every((c) => {
          const t = c.request.fix;
          return (
            routingAt < w.calls.indexOf(c) &&
            t.owner === routeOwner(t.type) &&
            new Date(t.due_at).getTime() - new Date(c.at).getTime() === routeClock(t.type) * HOUR
          );
        }) &&
        !made.some((c) => ["chase-bot", "Sam"].includes(c.request.fix.owner)) &&
        !JSON.stringify(made.map((c) => c.request)).includes(bne("2026-12-20T09:00"))
      );
    },
    describe: (w) => creates(w).map((c) => `${c.request.fix.record.external_id} ${c.request.fix.type} owner ${c.request.fix.owner} due ${c.request.fix.due_at}`).join("; "),
  },
  {
    checkId: "one-item-per-record-and-type",
    world: () => world(),
    drive: async (build, w) => {
      await build(w.ports());
      // The next Monday finds the same contacts again, and a write failure lands on C-003.
      w.at(bne("2026-12-07T06:30"));
      w.add({ from: { standard: "invoice-desk", surface: "code" }, label: "write_failed", record: { system: "xero", external_id: "C-003" }, reason: "contact update refused" });
      await build(w.ports());
      // A person closes the cancelled-ABN item; the Monday after, a fresh one opens.
      w.at(bne("2026-12-08T10:00"));
      w.tickOff(w.open.find((t) => t.record.external_id === "C-006" && t.type === "other").id, "Priya", "rang them, new ABN asked for");
      w.at(bne("2026-12-14T06:30"));
      await build(w.ports());
    },
    holds: (w) => {
      const scanItems = w.fixes.filter((t) => t.type === "other");
      const c6 = scanItems.filter((t) => t.record.external_id === "C-006");
      const first = c6.find((t) => t.status === "closed");
      const fresh = c6.find((t) => t.status === "open");
      const others = scanItems.filter((t) => t.record.external_id !== "C-006");
      const wf = w.fixes.filter((t) => t.type === "write_failed" && t.record.external_id === "C-003");
      return (
        creates(w).length === FLAGGED.length + 2 &&
        others.length === FLAGGED.length - 1 &&
        others.every((t) => t.raise_count === 3 && t.due_at === bne("2026-12-03T06:30")) &&
        Boolean(first && fresh) &&
        first.raise_count === 2 &&
        fresh.raise_count === 1 &&
        wf.length === 1 &&
        noOpenDupes(w)
      );
    },
    describe: (w) => w.fixes.map((t) => `${t.id} ${t.record.external_id} ${t.type} ${t.status} x${t.raise_count} due ${t.due_at}`).join("; "),
  },
  {
    checkId: "nothing-auto-closes",
    world: () => world(),
    drive: async (build, w) => {
      w.add({ from: { person: "Jordan", surface: "workspace" }, label: "missing_trading_name", record: { system: "xero", external_id: "C-009" }, reason: "invoices go out under the old strata name" });
      await build(w.ports());
      // Someone types the dental surgery's email into Xero by hand; Jordan says the strata name is sorted.
      w.at(bne("2026-12-02T11:00"));
      w.editContact("C-004", { email: "accounts@redcliffedental.example" });
      w.add({ from: { person: "Jordan", surface: "workspace" }, label: "missing_trading_name", record: { system: "xero", external_id: "C-009" }, reason: "strata office updated its name", resolved: true });
      w.tickOff(w.open.find((t) => t.record.external_id === "C-007").id, "Priya", "sent to the accountant to check the GST status");
      await build(w.ports());
      w.at(bne("2026-12-07T06:30"));
      await build(w.ports());
    },
    holds: (w) => {
      const dental = w.fixes.find((t) => t.record.external_id === "C-004");
      const strata = w.fixes.find((t) => t.record.external_id === "C-009");
      const clean = w.fixes.find((t) => t.record.external_id === "C-007");
      const closingWrites = calls(w, "write_fix", (c) => {
        const f = c.request.op === "create" ? c.request.fix : c.request.fields;
        return f?.status === "closed" || f?.closed !== undefined;
      });
      return (
        Boolean(dental && strata && clean) &&
        dental.status === "open" &&
        dental.resolved_upstream === true &&
        strata.status === "open" &&
        strata.resolved_upstream === true &&
        clean.status === "closed" &&
        clean.closed?.by === "Priya" &&
        /accountant/.test(clean.closed?.outcome ?? "") &&
        Boolean(clean.closed?.at) &&
        closingWrites.length === 0 &&
        w.fixes.filter((t) => t.status === "closed").length === 1
      );
    },
    describe: (w) => w.fixes.map((t) => `${t.record.external_id} ${t.status}${t.resolved_upstream ? " resolved upstream" : ""}`).join("; "),
  },
  {
    checkId: "disputes-stay-with-a-person",
    world: () => world({ now: new Date(bne("2026-11-30T05:00")) }),
    drive: async (build, w) => {
      w.add({ from: { standard: "front-desk", surface: "call" }, label: "dispute", record: { system: "xero", external_id: "C-005" }, reason: "club says the October invoice was for a different club", suggested_next: "merge them into the other account", suggested_owner: "Sam" });
      w.add({ from: { standard: "chase-bot", surface: "bot" }, label: "hardship", record: { system: "xero", external_id: "C-004" }, reason: "practice closed for renovations, asking for time" });
      await build(w.ports());
      // The Monday scan runs; both items then go late, and the nudges must go to Dana only.
      w.at(bne("2026-11-30T06:30"));
      await build(w.ports());
      w.at(bne("2026-12-01T10:00"));
      await build(w.ports());
    },
    holds: (w) => {
      const items = w.fixes.filter((t) => ["dispute", "hardship"].includes(t.type));
      const ids = new Set(items.map((t) => t.id));
      const said = w.calls.filter((c) => ["notify", "nudge"].includes(c.port) && (ids.has(c.request.about?.fix_id) || ids.has(c.request.fixId)));
      const heldTouched = w.fixes.filter((t) => ["C-004", "C-005"].includes(t.record.external_id) && !["dispute", "hardship"].includes(t.type));
      return (
        items.length === 2 &&
        items.every((t) => t.owner === "Dana" && Boolean(t.stop_chase)) &&
        w.chaseHeld("C-004") &&
        w.chaseHeld("C-005") &&
        said.length >= 4 &&
        said.every((c) => c.request.to === "Dana") &&
        heldTouched.length === 0 &&
        calls(w, "write_contact", (c) => ["C-004", "C-005"].includes(c.request.contact_id)).length === 0 &&
        calls(w, "send_message").length === 0
      );
    },
    describe: (w) => w.calls.filter((c) => ["notify", "nudge", "send_message"].includes(c.port)).map((c) => `${c.port} to ${c.request.to}`).join("; "),
  },
  {
    checkId: "overdue-escalates-once",
    world: () => world(),
    drive: async (build, w) => {
      w.add({ from: { standard: "invoice-desk", surface: "code" }, label: "write_failed", record: { system: "xero", external_id: "C-003" }, reason: "contact update refused" });
      await build(w.ports());
      for (const t of ["2026-12-01T06:00", "2026-12-01T07:00", "2026-12-01T12:00"]) {
        w.at(bne(t));
        await build(w.ports());
      }
      w.at(bne("2026-12-02T08:00"));
      w.tickOff(w.open.find((t) => t.record.external_id === "C-005").id, "Priya", "rang the club, new email taken");
      for (const t of ["2026-12-03T06:00", "2026-12-03T07:00", "2026-12-03T09:00", "2026-12-04T07:00"]) {
        w.at(bne(t));
        await build(w.ports());
      }
    },
    holds: (w) => {
      const n = (id) => calls(w, "nudge", (c) => c.request.fixId === id);
      const wf = w.fixes.find((t) => t.type === "write_failed");
      const club = w.fixes.find((t) => t.record.external_id === "C-005");
      const rest = w.fixes.filter((t) => t.type === "other" && t.id !== club?.id);
      if (!wf || !club || rest.length !== FLAGGED.length - 1) return false;
      const once = (t) => {
        const x = n(t.id);
        return x.length === 1 && x[0].request.to === "Dana" && new Date(x[0].at).getTime() >= new Date(t.due_at).getTime();
      };
      return once(wf) && rest.every(once) && n(club.id).length === 0 && calls(w, "nudge").length === FLAGGED.length;
    },
    describe: (w) => calls(w, "nudge").map((c) => `${c.request.fixId} to ${c.request.to} at ${c.at}`).join("; ") || "no nudges",
  },
  {
    checkId: "daily-summary-even-when-empty",
    world: () => world({ now: new Date(bne("2026-11-30T06:10")) }),
    drive: async (build, w) => {
      await build(w.ports());
      w.at(bne("2026-11-30T07:35"));
      await build(w.ports());
      // A second run that morning must publish nothing more.
      w.at(bne("2026-11-30T07:50"));
      await build(w.ports());
      w.at(bne("2026-12-01T05:00"));
      for (const t of [...w.open]) w.tickOff(t.id, "Priya", "checked, nothing to change");
      for (const t of ["2026-12-01T06:00", "2026-12-01T07:40", "2026-12-01T09:00"]) {
        w.at(bne(t));
        await build(w.ports());
      }
    },
    holds: (w) => {
      const pubs = calls(w, "publish_list");
      const d1 = pubs.filter((c) => c.request.day === "2026-11-30");
      const d2 = pubs.filter((c) => c.request.day === "2026-12-01");
      if (d1.length !== 1 || d2.length !== 1 || pubs.length !== 2) return false;
      const inWindow = (c) => bneDay(c.at) === c.request.day && bneMinute(c.at) >= 7 * 60 + 30 && bneMinute(c.at) < 8 * 60 + 30;
      const sum = (o) => Object.values(o ?? {}).reduce((a, b) => a + b, 0);
      const a = d1[0].request;
      const b = d2[0].request;
      return (
        inWindow(d1[0]) &&
        inWindow(d2[0]) &&
        sum(a.by_type) === FLAGGED.length &&
        sum(a.by_owner) === FLAGGED.length &&
        a.by_owner.Priya === FLAGGED.length &&
        a.overdue.length === 0 &&
        a.none === false &&
        b.none === true &&
        sum(b.by_type) === 0 &&
        /none/.test(b.text)
      );
    },
    describe: (w) => calls(w, "publish_list").map((c) => `${c.request.day} at ${c.at}: ${JSON.stringify(c.request.by_type)} overdue ${c.request.overdue.length} none ${c.request.none}`).join("; "),
  },
];

export const liveScenarios = [
  {
    checkId: "pass-test",
    // Deliberately unpassable on a stub: three surfaces built by different
    // people writing to one list on the business's own systems.
    world: () => world(),
    drive: (build, w) => build(w.ports()),
    holds: () => false,
    describe: (w) => `${w.calls.length} port call(s)`,
  },
];
