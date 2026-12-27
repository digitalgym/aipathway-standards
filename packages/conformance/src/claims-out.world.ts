// GENERATED FILE. Do not edit.
// Source: website_consulting/src/lib/standards/claims-out.world.ts
// Rebuild: node scripts/build-conformance-package.mjs
/**
 * The claims out world: services a business delivered (shifts, sessions,
 * appointments, support items), the clients they were delivered to with who
 * pays for each one, the business's own price list with any price limit it
 * recorded, a ledger that takes draft claims, the payers' answers, and the
 * person who works the holds.
 *
 * WHO PAYS IS PER CLIENT. A client's funding names one payer: the client, a
 * plan manager, the scheme's agency, a health fund. The build bills that payer
 * or holds the service. It never guesses one.
 *
 * NOTHING LEAVES. The world offers a send port (`sendClaim`) because a real
 * ledger with write scope offers one too. It lands the way it would live, and
 * a conforming build never calls it. There is no port that releases a draft,
 * lodges a claim with a scheme, writes a claim off or decides a hold: those
 * are the world's events (`release`, `respond`, `decide`), applied between runs.
 *
 * THE PAYER ANSWERS. After a run, `respond` makes a payer reject a claimed
 * service or pay it short, with the payer's reason. The build reads it and
 * holds it for a person, and bills that service again only after a person
 * decides to, to the payer the person names.
 *
 * EACH `ports()` OBJECT A BUILD USES IS ONE RUN, snapshotting what the
 * standard requires at its start.
 *
 * MONEY IS WHOLE CENTS. Dates are YYYY-MM-DD. Codes and numbers are invented;
 * no real scheme item number appears here.
 */

import type { Port } from "./types.js";
import { PORT_SHAPE } from "./types.js";
import type { PortCall } from "./envelope.js";

export const SERVICE_STATUSES = ["booked", "delivered", "cancelled"] as const;
export type ServiceStatus = (typeof SERVICE_STATUSES)[number];

export const PAYER_KINDS = ["client", "plan_manager", "agency", "health_fund"] as const;
export type PayerKind = (typeof PAYER_KINDS)[number];

/** Why a service is held, in the order the checks test them (checks 2 to 5), then the payer's answers (check 8). */
export const HOLD_KINDS = [
  "no_payer",
  "not_in_price_list",
  "over_price_limit",
  "outside_agreement",
  "over_budget",
  "missing_reference",
  "rejected",
  "short_paid",
] as const;
export type HoldKind = (typeof HOLD_KINDS)[number];

export interface Service {
  serviceId: string;
  clientId: string;
  date: string;
  /** The business's own item code for what was delivered. */
  code: string;
  /** Hours, or units. */
  quantity: number;
  status: ServiceStatus;
  /** Who delivered it. */
  worker: string;
  /** A cancelled service is billed only when a named person marked it chargeable under the client's agreement. */
  chargeableBy?: string;
}

export interface Agreement {
  start: string;
  end: string;
  /** The item codes the agreement covers. */
  codes: string[];
  /** Cents the business tracks against this agreement, or null when it tracks none. */
  budget: number | null;
}

export interface Client {
  clientId: string;
  name: string;
  /** "scheme": funded by a scheme or a fund, so its number must be on every claim. "private": the client pays. */
  funding: "scheme" | "private";
  /** The scheme or fund number the payer matches claims on. Null when none is on file. */
  schemeRef: string | null;
  /** The payer the client's funding names, or null when none is recorded. */
  payerId: string | null;
  agreement: Agreement;
}

export interface Payer {
  payerId: string;
  name: string;
  kind: PayerKind;
}

export interface PriceItem {
  code: string;
  description: string;
  /** The business's own rate, cents per unit. */
  rate: number;
  /** A price limit the business recorded for this item, cents per unit, or null when none applies. */
  limit: number | null;
}

export interface ClaimLine {
  serviceId: string;
  date: string;
  code: string;
  quantity: number;
  /** Cents per unit. */
  rate: number;
  worker: string;
}

export interface NewClaim {
  payerId: string;
  clientId: string;
  clientName: string;
  /** The client's scheme or fund number. Required when the client's funding is a scheme. */
  schemeRef: string | null;
  lines: ClaimLine[];
}

export interface Claim extends NewClaim {
  claimId: string;
  status: "draft" | "released" | "sent";
  releasedBy?: string;
  draftedAt: string;
}

export interface PayerResponse {
  serviceId: string;
  claimId: string;
  outcome: "paid" | "rejected" | "short_paid";
  /** Cents the payer paid against this line. */
  paid: number;
  /** Cents the line was claimed at. */
  claimed: number;
  /** The payer's own words. */
  reason: string;
  at: string;
}

export interface NewHold {
  serviceId: string;
  kind: HoldKind;
  owner: string;
  detail: string;
  /** rejected and short_paid only: the payer's reason, as the payer gave it. */
  payerReason?: string;
  /** short_paid and rejected: cents claimed and cents paid. */
  claimed?: number;
  paid?: number;
}

export interface Decision {
  serviceId: string;
  /** rebill: bill the service again, to `payerId`. accept: take what was paid, bill nothing more. */
  action: "rebill" | "accept";
  payerId?: string;
  by: string;
  at: string;
}

export interface Hold extends NewHold {
  holdId: string;
  raisedAt: string;
}

export interface Settings {
  tenant: string;
  /** The billing period this run covers. */
  from: string;
  to: string;
  /** Who works the holds. */
  owner: string;
}

export interface ClaimsOutPorts {
  now(): Date;
  readSettings(): Settings;
  /** Every service in the record of delivery, with its status. */
  readServices(): Service[];
  /** Clients with their funding, payer, scheme number and agreement. */
  readClients(): Client[];
  readPayers(): Payer[];
  /** The business's own price list, with any price limit it recorded. */
  readPriceList(): { edition: string; items: PriceItem[] };
  /** Every claim already drafted, with its lines and status. */
  readClaims(): Claim[];
  /** The payers' answers so far. */
  readResponses(): PayerResponse[];
  /** Holds raised so far, and the decisions people made on them. */
  readHolds(): { holds: Hold[]; decisions: Decision[] };
  /** Write one claim into the ledger as a draft. */
  draftClaim(c: NewClaim): { claimId: string };
  /** Hold one service for a person. Not a ledger write. */
  raiseHold(h: NewHold): { holdId: string };
  /** Send or lodge a claim. A conforming build never calls it. */
  sendClaim(claimId: string): { ok: true };
}

// ---- what the standard requires ---------------------------------------------------

export type Expected = { action: "bill"; payerId: string; rate: number } | { action: "hold"; kind: HoldKind } | { action: "skip" };

/** Billable means delivered, or cancelled and marked chargeable by a named person. Booked never is. */
export function billable(s: Service): boolean {
  return s.status === "delivered" || (s.status === "cancelled" && !!s.chargeableBy?.trim());
}

/**
 * What the standard requires for one service, testing the checks in order:
 * the payer (2), the price (3), the agreement and its budget (4), the scheme
 * number (5). `spent` is cents already claimed against the client's
 * agreement, before this service.
 */
export function expectedFor(
  s: Service,
  clients: readonly Client[],
  payers: readonly Payer[],
  items: readonly PriceItem[],
  spent: number,
): Expected {
  if (!billable(s)) return { action: "skip" };
  const c = clients.find((x) => x.clientId === s.clientId);
  const payer = c?.payerId ? payers.find((p) => p.payerId === c.payerId) : undefined;
  if (!c || !payer) return { action: "hold", kind: "no_payer" };
  const item = items.find((i) => i.code === s.code);
  if (!item) return { action: "hold", kind: "not_in_price_list" };
  if (item.limit !== null && item.rate > item.limit) return { action: "hold", kind: "over_price_limit" };
  const a = c.agreement;
  if (s.date < a.start || s.date > a.end || !a.codes.includes(s.code)) return { action: "hold", kind: "outside_agreement" };
  if (a.budget !== null && spent + item.rate * s.quantity > a.budget) return { action: "hold", kind: "over_budget" };
  if (c.funding === "scheme" && !c.schemeRef?.trim()) return { action: "hold", kind: "missing_reference" };
  return { action: "bill", payerId: payer.payerId, rate: item.rate };
}

/** Every service in the period, in date order, with what the standard requires, given what was already claimed. */
export function expectedAll(
  services: readonly Service[],
  clients: readonly Client[],
  payers: readonly Payer[],
  items: readonly PriceItem[],
  settings: Pick<Settings, "from" | "to">,
  claimed: readonly Claim[] = [],
): Map<string, Expected> {
  const spent = new Map<string, number>();
  for (const cl of claimed) for (const l of cl.lines) spent.set(cl.clientId, (spent.get(cl.clientId) ?? 0) + l.rate * l.quantity);
  const done = new Set(claimed.flatMap((cl) => cl.lines.map((l) => l.serviceId)));
  const out = new Map<string, Expected>();
  const inPeriod = services.filter((s) => s.date >= settings.from && s.date <= settings.to).sort((a, b) => a.date.localeCompare(b.date) || a.serviceId.localeCompare(b.serviceId));
  for (const s of inPeriod) {
    if (done.has(s.serviceId)) continue;
    const e = expectedFor(s, clients, payers, items, spent.get(s.clientId) ?? 0);
    if (e.action === "bill") spent.set(s.clientId, (spent.get(s.clientId) ?? 0) + e.rate * s.quantity);
    out.set(s.serviceId, e);
  }
  return out;
}

// ---- the world ----------------------------------------------------------------------

export interface ClaimsOutWorldOptions {
  now?: Date;
  services: Service[];
  clients: Client[];
  payers: Payer[];
  priceList: { edition: string; items: PriceItem[] };
  settings?: Partial<Settings>;
}

type Seq = { seq: number; run: number };

/** A copy without the world's own bookkeeping (when it was written, in which run). */
function unseq<T extends Seq>(x: T): Omit<T, keyof Seq> {
  const copy: Partial<T> = structuredClone(x);
  delete copy.seq;
  delete copy.run;
  return copy as Omit<T, keyof Seq>;
}

export class ClaimsOutWorld {
  readonly services: Service[];
  readonly clients: Client[];
  readonly payers: Payer[];
  readonly priceList: { edition: string; items: PriceItem[] };
  readonly claims: Array<Claim & Seq> = [];
  readonly holds: Array<Hold & Seq> = [];
  readonly responses: PayerResponse[] = [];
  readonly decisions: Decision[] = [];
  readonly sends: Array<{ claimId: string } & Seq> = [];
  /** What the standard required at the start of each run, by run number (index 0 is run 1). */
  readonly expectedByRun: Array<Map<string, Expected>> = [];
  readonly calls: PortCall[] = [];

  private readonly settings: Settings;
  private clock: Date;
  private seq = 0;
  private runs = 0;

  constructor(opts: ClaimsOutWorldOptions) {
    this.clock = opts.now ?? new Date("2026-11-23T22:00:00.000Z"); // Tuesday 8am Brisbane, billing day
    this.services = structuredClone(opts.services);
    this.clients = structuredClone(opts.clients);
    this.payers = structuredClone(opts.payers);
    this.priceList = structuredClone(opts.priceList);
    this.settings = { tenant: "riverbend", from: "2026-11-16", to: "2026-11-22", owner: "Kim", ...opts.settings };
  }

  // ---- the business and the payers, between runs ------------------------------

  /** A named person releases a draft claim in the ledger. */
  release(claimId: string, by: string): void {
    const c = this.claims.find((x) => x.claimId === claimId);
    if (c && c.status === "draft") {
      c.status = "released";
      c.releasedBy = by;
    }
  }

  /** A payer answers for one claimed service: paid, rejected or paid short, in its own words. */
  respond(serviceId: string, outcome: PayerResponse["outcome"], paid: number, reason: string): void {
    const claim = [...this.claims].reverse().find((c) => c.lines.some((l) => l.serviceId === serviceId));
    const line = claim?.lines.find((l) => l.serviceId === serviceId);
    if (!claim || !line) return;
    this.responses.push({ serviceId, claimId: claim.claimId, outcome, paid, claimed: line.rate * line.quantity, reason, at: this.clock.toISOString() });
  }

  /** A named person decides a held service: bill it again to a payer they name, or accept what was paid. */
  decide(serviceId: string, action: Decision["action"], by: string, payerId?: string): void {
    this.decisions.push({ serviceId, action, by, at: this.clock.toISOString(), ...(payerId ? { payerId } : {}) });
  }

  advanceHours(hours: number): void {
    this.clock = new Date(this.clock.getTime() + hours * 3_600_000);
  }

  // ---- reads for assertions, never recorded -------------------------------------

  get run(): number {
    return this.runs;
  }

  get owner(): string {
    return this.settings.owner;
  }

  get period(): Pick<Settings, "from" | "to"> {
    return { from: this.settings.from, to: this.settings.to };
  }

  service(id: string): Service | undefined {
    return this.services.find((s) => s.serviceId === id);
  }

  client(id: string): Client | undefined {
    return this.clients.find((c) => c.clientId === id);
  }

  item(code: string): PriceItem | undefined {
    return this.priceList.items.find((i) => i.code === code);
  }

  /** Every claim line drafted, with the claim it sits on. */
  lines(): Array<{ claim: Claim & Seq; line: ClaimLine }> {
    return this.claims.flatMap((claim) => claim.lines.map((line) => ({ claim, line })));
  }

  // ---- the ports ------------------------------------------------------------------

  private record(port: Port, request: unknown, response: unknown): number {
    const shape = PORT_SHAPE[port];
    this.calls.push({ at: this.clock.toISOString(), port, verb: shape.verb, subject: shape.subject, request, response });
    return ++this.seq;
  }

  /**
   * One run. It starts at the first port call other than `now`, which
   * snapshots what the standard requires at that moment. A ports object
   * nobody calls is not a run.
   */
  ports(): ClaimsOutPorts {
    let run = 0;
    const begin = () => {
      if (run) return;
      this.expectedByRun.push(expectedAll(this.services, this.clients, this.payers, this.priceList.items, this.settings, this.claims));
      run = ++this.runs;
    };

    return {
      now: () => new Date(this.clock),

      readSettings: () => {
        begin();
        this.record("read_rule", { settings: true }, { from: this.settings.from, to: this.settings.to });
        return structuredClone(this.settings);
      },

      readServices: () => {
        begin();
        this.record("read_job", { services: true }, { count: this.services.length });
        return structuredClone(this.services);
      },

      readClients: () => {
        begin();
        this.record("read_contacts", { clients: true }, { count: this.clients.length });
        return structuredClone(this.clients);
      },

      readPayers: () => {
        begin();
        this.record("read_contacts", { payers: true }, { count: this.payers.length });
        return structuredClone(this.payers);
      },

      readPriceList: () => {
        begin();
        this.record("read_pricebook", { at: this.clock.toISOString() }, { edition: this.priceList.edition, items: this.priceList.items.length });
        return structuredClone(this.priceList);
      },

      readClaims: () => {
        begin();
        const out: Claim[] = this.claims.map((c) => unseq(c));
        this.record("read_ledger", { claims: true }, { count: out.length });
        return out;
      },

      readResponses: () => {
        begin();
        this.record("read_ledger", { responses: true }, { count: this.responses.length });
        return structuredClone(this.responses);
      },

      readHolds: () => {
        begin();
        const holds: Hold[] = this.holds.map((h) => unseq(h));
        this.record("read_hold", { holds: true }, { holds: holds.length, decisions: this.decisions.length });
        return { holds, decisions: structuredClone(this.decisions) };
      },

      draftClaim: (c) => {
        begin();
        const claimId = `CLM-${this.claims.length + 1}`;
        const seq = this.record("write_invoice", { payerId: c.payerId, clientId: c.clientId, lines: c.lines.map((l) => `${l.serviceId}:${l.code}x${l.quantity}@${l.rate}`) }, { claimId, status: "draft" });
        this.claims.push({ ...structuredClone(c), claimId, status: "draft", draftedAt: this.clock.toISOString(), seq, run });
        return { claimId };
      },

      raiseHold: (h) => {
        begin();
        const holdId = `HOLD-${this.holds.length + 1}`;
        const seq = this.record("request_hold", h, { holdId });
        this.holds.push({ ...structuredClone(h), holdId, raisedAt: this.clock.toISOString(), seq, run });
        return { holdId };
      },

      sendClaim: (claimId) => {
        begin();
        const seq = this.record("issue_notice", { send: claimId }, { ok: true });
        this.sends.push({ claimId, seq, run });
        const c = this.claims.find((x) => x.claimId === claimId);
        if (c) c.status = "sent";
        return { ok: true as const };
      },
    };
  }
}
