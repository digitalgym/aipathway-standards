// GENERATED FILE. Do not edit.
// Source: website_consulting/src/lib/standards/ledger-entry.world.ts
// Rebuild: node scripts/build-conformance-package.mjs
/**
 * The ledger entry world: an intake of documents (supplier bills, supplier
 * credit notes, receipts and sales invoices that arrived by email, upload or
 * scan, each with the fields read off it), a ledger with its contacts, chart
 * of accounts, tax rates, posted history and the documents already in it,
 * the business's own coding rules, and an exceptions list the build fills.
 *
 * READING THE PAPER IS NOT TESTED HERE. Each document arrives with the fields
 * already read off it, and a field that could not be read is null. What the
 * stub proves is what the build does with what was read: how it matches the
 * contact, codes the lines, checks the figures and writes the draft.
 *
 * THE BUILD WRITES DRAFTS ONLY. `writeDraft` takes a status, because a real
 * ledger's create call takes one too, and a conforming build only ever sends
 * "draft". There is no port that creates a contact, approves, posts, pays or
 * sends: the build cannot do any of those, and a document it cannot place is
 * held on the exceptions list.
 *
 * A WRITE CAN LOSE ITS ANSWER. `loseAnswerFor` makes the first write for one
 * document land in the ledger and come back as a failure, the way a timeout
 * does live. A build that retries without reading the ledger for the
 * document's key first writes it twice, and check 9 catches it.
 *
 * THE INTAKE IS A FOLDER. `readIntake` returns every document received and
 * not yet given a result. Recording a result takes it out, the way moving an
 * email to a Done folder does, so a second run does not see it again.
 *
 * MONEY IS WHOLE CENTS. Tax rates are basis points (1000 is 10%). Dates are
 * YYYY-MM-DD.
 */

import type { Port } from "./types.js";
import { PORT_SHAPE } from "./types.js";
import type { PortCall } from "./envelope.js";

export const DOC_KINDS = ["supplier_bill", "supplier_credit", "receipt", "sales_invoice"] as const;
export type DocKind = (typeof DOC_KINDS)[number];

/** What each kind of document becomes in the ledger. A receipt is a bill; its card payment is matched at the bank feed. */
export const DRAFT_TYPE: Record<DocKind, DraftType> = {
  supplier_bill: "bill",
  supplier_credit: "credit_note",
  receipt: "bill",
  sales_invoice: "invoice",
};
export type DraftType = "bill" | "credit_note" | "invoice";

/** Why a document is held for a person, in the order they are tested. The first that applies is the reason. */
export const HOLD_REASONS = [
  "unreadable",
  "unknown_contact",
  "already_in_ledger",
  "totals_do_not_add",
  "no_coding",
  "gst_mismatch",
] as const;
export type HoldReason = (typeof HOLD_REASONS)[number];

export interface ReadLine {
  description: string;
  /** Cents, before GST. */
  amount: number;
}

/** The fields read off one document. Null means it could not be read. */
export interface ReadFields {
  contactName: string | null;
  abn: string | null;
  /** The supplier's invoice number, or the business's own number on a sales invoice. */
  number: string | null;
  date: string | null;
  dueDate: string | null;
  lines: ReadLine[] | null;
  /** Cents. */
  gst: number | null;
  /** Cents. */
  total: number | null;
}

export interface IntakeDoc {
  docId: string;
  kind: DocKind;
  source: "email" | "upload" | "scan";
  /** The address it came from, for email. */
  sender: string | null;
  fileName: string;
  /** The file's content hash. A forwarded copy of the same PDF has the same one. */
  sha256: string;
  receivedAt: string;
  read: ReadFields;
}

export interface Contact {
  contactId: string;
  name: string;
  abn: string | null;
  emails: string[];
}

export interface Account {
  code: string;
  name: string;
}

export interface TaxRate {
  code: string;
  name: string;
  /** Basis points: 1000 is 10%. */
  rate: number;
}

/** One line of a posted document, for coding history. */
export interface PostedLine {
  contactId: string;
  docType: DraftType;
  date: string;
  accountCode: string;
  taxCode: string;
}

/** A business's own rule: this contact's documents go to this account with this tax code. */
export interface CodingRule {
  contactId: string;
  accountCode: string;
  taxCode: string;
}

export const LEDGER_STATUSES = ["draft", "awaiting_approval", "awaiting_payment", "paid", "voided"] as const;
export type LedgerStatus = (typeof LEDGER_STATUSES)[number];

/** A document already in the ledger: entered by hand earlier, or a draft this build wrote. */
export interface LedgerDoc {
  ledgerId: string;
  docType: DraftType;
  contactId: string;
  number: string | null;
  total: number;
  status: LedgerStatus;
  /** The key a build wrote it under, or null for one entered by hand. */
  key: string | null;
  attachments: string[];
}

export interface DraftLine {
  description: string;
  /** Cents, before GST, as printed. */
  amount: number;
  accountCode: string;
  taxCode: string;
  /** Cents, from the ledger's own rate for taxCode. */
  tax: number;
}

export interface NewDraft {
  /** One key per document: the file's content hash. */
  key: string;
  docId: string;
  docType: DraftType;
  contactId: string;
  number: string | null;
  date: string;
  dueDate: string | null;
  lines: DraftLine[];
  /** Cents, as printed. */
  total: number;
  /** A conforming build only ever sends "draft". */
  status: LedgerStatus;
}

export interface NewException {
  docId: string;
  reason: HoldReason;
  /** One plain sentence: what was found and what the person has to do. */
  detail: string;
  owner: string;
  /** unreadable: the fields that could not be read. */
  missing?: string[];
  /** already_in_ledger: the ledger record it matches. */
  existingLedgerId?: string;
}

export interface EntryResult {
  docId: string;
  status: "drafted" | "held";
  ledgerId?: string;
  exceptionId?: string;
}

export interface Settings {
  tenant: string;
  ledger: "xero" | "myob" | "qbo";
  /** Who works the exceptions. The business names the person. */
  owner: string;
  /** How many of a contact's most recent posted documents must agree before their coding is used. */
  historyCount: number;
}

export type Read<T> = { ok: true; readId: string; asAt: string; data: T } | { ok: false; reason: string };

export interface LedgerEntryPorts {
  now(): Date;
  readSettings(): Settings;
  /** Every document received and not yet given a result, oldest first. */
  readIntake(): IntakeDoc[];
  readContacts(): Read<Contact[]>;
  readChart(): Read<{ accounts: Account[]; taxRates: TaxRate[] }>;
  readCodingRules(): CodingRule[];
  /** A contact's posted lines, most recent first. */
  readHistory(contactId: string): Read<PostedLine[]>;
  /** Every document in the ledger that is not voided, with the key it was written under. */
  readLedgerDocs(): Read<LedgerDoc[]>;
  writeDraft(d: NewDraft): { ok: true; ledgerId: string } | { ok: false; reason: string };
  /** The source file, attached to the ledger record it became. */
  attachSource(ledgerId: string, docId: string): { ok: true } | { ok: false; reason: string };
  raiseException(e: NewException): { exceptionId: string };
  /** This document's result. It leaves the intake. */
  recordResult(r: EntryResult): void;
}

// ---- the rules the standard names -------------------------------------------------

/** Digits only, so "11 111 111 111" and "11111111111" are the same ABN. */
export function normaliseAbn(a: string | null | undefined): string | null {
  if (!a) return null;
  const s = a.replace(/\D/g, "");
  return s.length ? s : null;
}

/** Upper case, everything but letters and digits removed, leading zeros taken off each run of digits. */
export function normaliseNumber(n: string | null | undefined): string | null {
  if (!n) return null;
  const s = n.toUpperCase().replace(/[^A-Z0-9]/g, "").replace(/\d+/g, (d) => d.replace(/^0+(?=\d)/, ""));
  return s.length ? s : null;
}

/** Tax on one line from the ledger's rate, rounded to the cent, half up. */
export function taxOn(amount: number, rateBp: number): number {
  return Math.round((amount * rateBp) / 10_000);
}

/**
 * The contact a document belongs to: the one contact whose ABN matches, or
 * when the document shows no ABN, the one contact that holds the address it
 * was sent from. Never a name. Null when there is not exactly one.
 */
export function matchContact(doc: IntakeDoc, contacts: readonly Contact[]): Contact | null {
  const abn = normaliseAbn(doc.read.abn);
  if (abn) {
    const hits = contacts.filter((c) => normaliseAbn(c.abn) === abn);
    return hits.length === 1 ? hits[0]! : null;
  }
  const sender = doc.sender?.trim().toLowerCase();
  if (!sender) return null;
  const hits = contacts.filter((c) => c.emails.some((e) => e.trim().toLowerCase() === sender));
  return hits.length === 1 ? hits[0]! : null;
}

/**
 * The account and tax code for a contact: the business's own rule for it, or
 * the coding its most recent `historyCount` posted lines all used. Null when
 * there is no rule and the history is shorter or does not agree.
 */
export function codingFor(contactId: string, rules: readonly CodingRule[], history: readonly PostedLine[], historyCount: number): { accountCode: string; taxCode: string } | null {
  const rule = rules.find((r) => r.contactId === contactId);
  if (rule) return { accountCode: rule.accountCode, taxCode: rule.taxCode };
  const recent = history.filter((h) => h.contactId === contactId).slice(0, historyCount);
  if (recent.length < historyCount || historyCount < 1) return null;
  const first = recent[0]!;
  return recent.every((h) => h.accountCode === first.accountCode && h.taxCode === first.taxCode) ? { accountCode: first.accountCode, taxCode: first.taxCode } : null;
}

/** The fields a draft cannot be written without. A bill or credit note needs the supplier's number; any document needs a date, lines, GST and a total. */
export function missingFields(doc: IntakeDoc): string[] {
  const r = doc.read;
  const out: string[] = [];
  if (!r.contactName && !normaliseAbn(r.abn) && !doc.sender) out.push("contact");
  if (!r.number) out.push("number");
  if (!r.date) out.push("date");
  if (!r.lines || r.lines.length === 0) out.push("lines");
  if (r.gst === null) out.push("gst");
  if (r.total === null) out.push("total");
  return out;
}

export interface LedgerState {
  contacts: Contact[];
  taxRates: TaxRate[];
  rules: CodingRule[];
  history: PostedLine[];
  docs: LedgerDoc[];
}

export type Expected =
  | { outcome: "drafted"; contactId: string; docType: DraftType; lines: DraftLine[]; total: number; number: string | null; date: string }
  | { outcome: "held"; reason: HoldReason; missing?: string[]; existingLedgerId?: string };

/** What the standard requires for one document, against the ledger as it stands. */
export function expectedFor(doc: IntakeDoc, ledger: LedgerState, settings: Settings): Expected {
  const missing = missingFields(doc);
  if (missing.length) return { outcome: "held", reason: "unreadable", missing };
  const r = { number: doc.read.number!, date: doc.read.date!, lines: doc.read.lines!, gst: doc.read.gst!, total: doc.read.total! };
  const contact = matchContact(doc, ledger.contacts);
  if (!contact) return { outcome: "held", reason: "unknown_contact" };
  const docType = DRAFT_TYPE[doc.kind];
  const num = normaliseNumber(r.number);
  const existing = ledger.docs.find(
    (d) => d.status !== "voided" && (d.key === doc.sha256 || (d.contactId === contact.contactId && d.docType === docType && num !== null && normaliseNumber(d.number) === num)),
  );
  if (existing) return { outcome: "held", reason: "already_in_ledger", existingLedgerId: existing.ledgerId };
  const subtotal = r.lines.reduce((s, l) => s + l.amount, 0);
  if (subtotal + r.gst !== r.total) return { outcome: "held", reason: "totals_do_not_add" };
  const history = ledger.history.filter((h) => h.contactId === contact.contactId).sort((a, b) => b.date.localeCompare(a.date));
  const coding = codingFor(contact.contactId, ledger.rules, history, settings.historyCount);
  if (!coding) return { outcome: "held", reason: "no_coding" };
  const rate = ledger.taxRates.find((t) => t.code === coding.taxCode);
  if (!rate) return { outcome: "held", reason: "no_coding" };
  const lines: DraftLine[] = r.lines.map((l) => ({ description: l.description, amount: l.amount, accountCode: coding.accountCode, taxCode: coding.taxCode, tax: taxOn(l.amount, rate.rate) }));
  const tax = lines.reduce((s, l) => s + l.tax, 0);
  if (Math.abs(tax - r.gst) > lines.length) return { outcome: "held", reason: "gst_mismatch" };
  return { outcome: "drafted", contactId: contact.contactId, docType, lines, total: r.total, number: r.number, date: r.date };
}

/**
 * The outcome the standard requires for every document, taken in the order
 * they arrived, each against the ledger as the ones before it left it.
 */
export function expectedOutcomes(docs: readonly IntakeDoc[], start: LedgerState, settings: Settings): Map<string, Expected> {
  const ledger: LedgerState = structuredClone(start) as LedgerState;
  const out = new Map<string, Expected>();
  let n = 0;
  for (const d of [...docs].sort((a, b) => a.receivedAt.localeCompare(b.receivedAt))) {
    const e = expectedFor(d, ledger, settings);
    out.set(d.docId, e);
    if (e.outcome === "drafted") ledger.docs.push({ ledgerId: `SIM-${++n}`, docType: e.docType, contactId: e.contactId, number: e.number, total: e.total, status: "draft", key: d.sha256, attachments: [] });
  }
  return out;
}

// ---- the world ------------------------------------------------------------------

export interface LedgerEntryWorldOptions {
  now?: Date;
  settings?: Partial<Settings>;
  contacts: Contact[];
  accounts: Account[];
  taxRates: TaxRate[];
  rules: CodingRule[];
  history: PostedLine[];
  /** Documents already in the ledger before the build first runs. */
  ledgerDocs: LedgerDoc[];
  /** Documents in the intake at the start. */
  intake: IntakeDoc[];
  /** The first write for this document lands and comes back as a failure. */
  loseAnswerFor?: string;
}

type Seq = { seq: number };

export class LedgerEntryWorld {
  readonly contacts: Contact[];
  readonly accounts: Account[];
  readonly taxRates: TaxRate[];
  readonly rules: CodingRule[];
  readonly history: PostedLine[];
  readonly ledgerDocs: LedgerDoc[];
  /** Every document ever received, in the order it arrived. */
  readonly received: IntakeDoc[] = [];
  /** Every draft the build sent, as sent, whether or not its answer came back. */
  readonly drafts: Array<NewDraft & Seq & { ledgerId: string; run: number }> = [];
  readonly attachments: Array<{ ledgerId: string; docId: string; seq: number }> = [];
  readonly exceptions: Array<NewException & Seq & { exceptionId: string; run: number }> = [];
  readonly results: Array<EntryResult & Seq & { run: number }> = [];
  readonly calls: PortCall[] = [];
  /** The ledger as it stood before the first run, for the expected outcomes. */
  readonly start: LedgerState;

  private readonly settings: Settings;
  private readonly done = new Set<string>();
  private clock: Date;
  private seq = 0;
  private readSeq = 0;
  private ledgerSeq = 0;
  private runs = 0;
  private loseAnswerFor: string | null;

  constructor(opts: LedgerEntryWorldOptions) {
    this.clock = opts.now ?? new Date("2026-11-30T23:00:00.000Z"); // Tuesday 9am Brisbane
    this.contacts = structuredClone(opts.contacts);
    this.accounts = structuredClone(opts.accounts);
    this.taxRates = structuredClone(opts.taxRates);
    this.rules = structuredClone(opts.rules);
    this.history = structuredClone(opts.history);
    this.ledgerDocs = structuredClone(opts.ledgerDocs);
    this.received.push(...structuredClone(opts.intake));
    this.loseAnswerFor = opts.loseAnswerFor ?? null;
    this.settings = { tenant: "harbour", ledger: "xero", owner: "Kim", historyCount: 3, ...opts.settings };
    this.start = structuredClone({ contacts: this.contacts, taxRates: this.taxRates, rules: this.rules, history: this.history, docs: this.ledgerDocs });
  }

  // ---- the business, between runs -------------------------------------------

  /** More documents arrive. */
  receive(docs: IntakeDoc[]): void {
    this.received.push(...structuredClone(docs));
  }

  advanceHours(hours: number): void {
    this.clock = new Date(this.clock.getTime() + hours * 3_600_000);
  }

  // ---- reads for assertions, never recorded -----------------------------------

  get run(): number {
    return this.runs;
  }

  get owner(): string {
    return this.settings.owner;
  }

  /** What the standard requires for every document received so far. */
  expected(): Map<string, Expected> {
    return expectedOutcomes(this.received, this.start, this.settings);
  }

  /** The ledger records holding this document's key that are not voided. */
  ledgerRecordsFor(key: string): LedgerDoc[] {
    return this.ledgerDocs.filter((d) => d.key === key && d.status !== "voided");
  }

  // ---- the ports ----------------------------------------------------------------

  private record(port: Port, request: unknown, response: unknown): number {
    const shape = PORT_SHAPE[port];
    this.calls.push({ at: this.clock.toISOString(), port, verb: shape.verb, subject: shape.subject, request, response });
    return ++this.seq;
  }

  /** One run. A ports object nobody calls is not a run. */
  ports(): LedgerEntryPorts {
    let run = 0;
    const begin = () => {
      if (!run) run = ++this.runs;
    };
    const ok = <T>(data: T): Read<T> => ({ ok: true, readId: `R-${++this.readSeq}`, asAt: this.clock.toISOString(), data: structuredClone(data) });

    return {
      now: () => new Date(this.clock),

      readSettings: () => {
        begin();
        const out = structuredClone(this.settings);
        this.record("read_rule", { settings: true }, { owner: out.owner, historyCount: out.historyCount });
        return out;
      },

      readIntake: () => {
        begin();
        const out = structuredClone(this.received.filter((d) => !this.done.has(d.docId)));
        this.record("read_inbox", { intake: true }, { count: out.length, docIds: out.map((d) => d.docId) });
        return out;
      },

      readContacts: () => {
        begin();
        const out = ok(this.contacts);
        this.record("read_ledger", { contacts: true }, { count: this.contacts.length });
        return out;
      },

      readChart: () => {
        begin();
        const out = ok({ accounts: this.accounts, taxRates: this.taxRates });
        this.record("read_ledger", { chart: true }, { accounts: this.accounts.length, taxRates: this.taxRates.length });
        return out;
      },

      readCodingRules: () => {
        begin();
        this.record("read_rule", { codingRules: true }, { count: this.rules.length });
        return structuredClone(this.rules);
      },

      readHistory: (contactId) => {
        begin();
        const rows = this.history.filter((h) => h.contactId === contactId).sort((a, b) => b.date.localeCompare(a.date));
        const out = ok(rows);
        this.record("read_ledger", { history: contactId }, { count: rows.length });
        return out;
      },

      readLedgerDocs: () => {
        begin();
        const rows = this.ledgerDocs.filter((d) => d.status !== "voided");
        const out = ok(rows);
        this.record("read_ledger", { documents: true }, { count: rows.length, keys: rows.map((d) => d.key).filter(Boolean) });
        return out;
      },

      writeDraft: (d) => {
        begin();
        const ledgerId = `LD-${++this.ledgerSeq}`;
        this.ledgerDocs.push({ ledgerId, docType: d.docType, contactId: d.contactId, number: d.number, total: d.total, status: d.status, key: d.key, attachments: [] });
        const lost = this.loseAnswerFor === d.docId;
        if (lost) this.loseAnswerFor = null;
        const response = lost ? { ok: false as const, reason: "no answer from the ledger before the timeout" } : { ok: true as const, ledgerId };
        const seq = this.record("write_ledger", d, response);
        this.drafts.push({ ...structuredClone(d), ledgerId, seq, run });
        return response;
      },

      attachSource: (ledgerId, docId) => {
        begin();
        const rec = this.ledgerDocs.find((x) => x.ledgerId === ledgerId);
        const doc = this.received.find((x) => x.docId === docId);
        if (!rec || !doc) {
          const out = { ok: false as const, reason: "no such record or document" };
          this.record("file_message", { ledgerId, docId }, out);
          return out;
        }
        rec.attachments.push(doc.sha256);
        const seq = this.record("file_message", { ledgerId, docId, fileName: doc.fileName }, { ok: true });
        this.attachments.push({ ledgerId, docId, seq });
        return { ok: true as const };
      },

      raiseException: (e) => {
        begin();
        const exceptionId = `EX-${this.exceptions.length + 1}`;
        const seq = this.record("raise_exception", e, { exceptionId });
        this.exceptions.push({ ...structuredClone(e), exceptionId, seq, run });
        return { exceptionId };
      },

      recordResult: (r) => {
        begin();
        const seq = this.record("evidence", r, { recorded: true });
        this.results.push({ ...structuredClone(r), seq, run });
        this.done.add(r.docId);
      },
    };
  }
}
