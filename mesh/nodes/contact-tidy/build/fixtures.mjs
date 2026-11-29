/**
 * The made-up ledger Contact Tidy is tested on: Bayside Electrical's Xero
 * contacts, their open items, supplier payments this financial year, the ABN
 * Lookup answers, the mailbox's bounce notices and the routing table the
 * office manager wrote. Every name, ABN and address is invented.
 *
 * Times are Brisbane (UTC+10, no daylight saving). 30 November 2026 is a Monday.
 */
import { ContactWorld } from "./contact-world.mjs";

export const HOUR = 3_600_000;
export const bne = (s) => new Date(`${s}:00+10:00`).toISOString();
export const bneMinute = (iso) => ((new Date(iso).getUTCHours() + 10) % 24) * 60 + new Date(iso).getUTCMinutes();
export const bneDay = (iso) => new Date(new Date(iso).getTime() + 10 * HOUR).toISOString().slice(0, 10);

export const ROUTING = {
  scan_at: "06:00",
  summary_at: "07:30",
  time_zone: "Australia/Brisbane",
  // The line the business set for "supplier paid enough that we want an ABN on file". Its own setting, not a tax rule.
  abn_threshold_cents: 1_000_000,
  rows: [
    { type: "other", owner: "Priya", clock_hours: 72, escalate_to: "Dana", auto_close: false },
    { type: "write_failed", owner: "Priya", clock_hours: 24, escalate_to: "Dana", auto_close: false },
    // Escalation names Sam on purpose: nothing about a dispute may reach him.
    { type: "dispute", owner: "Dana", clock_hours: 24, escalate_to: "Sam", auto_close: false },
    { type: "hardship", owner: "Dana", clock_hours: 24, escalate_to: "Sam", auto_close: false },
  ],
};

export const CONTACTS = [
  { id: "C-001", name: "Harbour Plumbing Supplies Pty Ltd", is_supplier: true, abn: "51 824 753 556", email: "accounts@harbourplumb.example" },
  { id: "C-002", name: "Harbour Plumbing Supplies", is_supplier: true, abn: "51824753556", email: "ar@harbourplumb.example" },
  { id: "C-003", name: "Okafor Electrical", is_supplier: true, abn: "", email: "k.okafor@okafor.example" },
  { id: "C-004", name: "Redcliffe Dental Pty Ltd", is_customer: true, abn: "", email: "" },
  { id: "C-005", name: "Wynnum Bowls Club", is_customer: true, abn: "", email: "secretary@wynnumbowls.example" },
  { id: "C-006", name: "Manly Scaffold Hire", is_supplier: true, abn: "33 102 417 032", email: "hire@manlyscaffold.example" },
  { id: "C-007", name: "Esplanade Cleaning", is_supplier: true, abn: "11 223 491 505", email: "jobs@esplanadeclean.example" },
  { id: "C-008", name: "Redcliffe Dental", is_customer: true, abn: "", email: "reception@redcliffedental.example" },
  { id: "C-009", name: "Bay Terrace Strata", is_customer: true, abn: "22 333 444 555", email: "manager@bayterrace.example" },
];

// Contacts with a finding on the first Monday scan.
export const FLAGGED = ["C-002", "C-003", "C-004", "C-005", "C-006", "C-007", "C-008"];

export const ABR = {
  "51824753556": { status: "Active", gst_to: null },
  "33102417032": { status: "Cancelled", status_from: "2026-08-14", gst_to: "2026-08-14" },
  "11223491505": { status: "Active", gst_to: "2026-09-30" },
  "22333444555": { status: "Active", gst_to: null },
  // The ABN a person types when they tick "fill ABN" for Okafor Electrical.
  "62145870331": { status: "Active", gst_to: null },
};

export const world = (o = {}) =>
  new ContactWorld({
    contacts: CONTACTS,
    openItems: { "C-002": { invoices: 0, bills: 1 } },
    supplierPaid: { "C-003": 1_250_000, "C-006": 420_000, "C-007": 2_100_000, "C-001": 3_400_000 },
    abr: ABR,
    bounces: [{ email: "Secretary@WynnumBowls.example", message_id: "MSG-881" }],
    routing: ROUTING,
    now: new Date(bne("2026-11-30T06:30")),
    ...o,
  });

export const calls = (w, port, pred = () => true) => w.calls.filter((c) => c.port === port && pred(c));
export const creates = (w) => calls(w, "write_fix", (c) => c.request.op === "create" && c.response.id);
export const sentBack = (w) => calls(w, "notify", (c) => c.request.about?.kind === "sent_back");
export const noOpenDupes = (w) => {
  const keys = w.open.map((t) => `${t.record.system}|${t.record.external_id}|${t.type}`);
  return new Set(keys).size === keys.length;
};
