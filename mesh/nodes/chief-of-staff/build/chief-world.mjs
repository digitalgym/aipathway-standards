/**
 * The world Chief of Staff is tested in: the job system (ServiceM8, by job
 * id), the ledger (Xero, by invoice id), the hand-off log every bot in the
 * chain appends to, the stage rules the owner wrote (which bot holds each
 * stage and how long it has), the routing table for the one list of items,
 * the list itself, and the digest the owner reads.
 *
 * It only records. Nothing in it decides a verdict. Every port call lands in
 * `calls` as { at, port, verb, subject, request, response }.
 *
 * Runner side (the build never calls these): `hand()` appends an envelope to
 * the log as a bot or system would, `at()` moves the clock, `tickOff()` is a
 * person ticking an item off with what they did, and `chaseHeld()` is what a
 * chase bot reads before it acts on an invoice.
 *
 * Every id, name and address is made up. Nothing here is a real customer.
 */

const SHAPE = {
  read_handoffs: ["read", "handoff"],
  read_stage_rules: ["read", "rule"],
  read_job: ["read", "job"],
  read_ledger: ["read", "ledger"],
  read_routing: ["read", "rule"],
  list_items: ["read", "exception"],
  write_item: ["write", "exception"],
  emit_handoff: ["write", "handoff"],
  write_ledger: ["write", "ledger"],
  send_message: ["say", "message"],
  notify: ["say", "alert"],
  nudge: ["say", "handoff"],
  read_digest: ["read", "report"],
  publish_digest: ["say", "report"],
};

const copy = (v) => (v === undefined ? undefined : structuredClone(v));

export class ChiefWorld {
  constructor(o = {}) {
    this.clock = o.now ?? new Date("2026-11-03T08:30:00+10:00");
    this.jobs = new Map((o.jobs ?? []).map((j) => [j.id, { ...j }]));
    this.ledger = new Map((o.ledger ?? []).map((r) => [r.id, { ...r }]));
    this.stages = o.stages ?? { rows: [] };
    this.routing = o.routing ?? { rows: [], summary_at: "07:30", time_zone: "Australia/Brisbane" };
    this.log_ = [];
    this.items = [];
    this.digests = [];
    this.calls = [];
    this.n = 0;
    this.e = 0;
  }

  // runner side
  at(iso) {
    this.clock = new Date(iso);
  }

  /** A bot or system appends one envelope to the hand-off log. Returns its id. */
  hand(env) {
    const id = env.id ?? `E-${++this.e}`;
    this.log_.push({ specversion: "1.0", aiphandoffversion: "1.0", time: this.clock.toISOString(), ...copy(env), id, data: { refs: {}, ...copy(env.data ?? {}) } });
    return id;
  }

  tickOff(id, by, outcome) {
    const t = this.items.find((x) => x.id === id);
    if (!t || t.status !== "open") return false;
    t.status = "closed";
    t.closed = { by, at: this.clock.toISOString(), outcome };
    return true;
  }

  chaseHeld(invoiceId) {
    return this.items.some((t) => t.status === "open" && t.record?.external_id === invoiceId && Boolean(t.stop_chase));
  }

  get open() {
    return this.items.filter((t) => t.status === "open");
  }

  log(port, request, response) {
    const [verb, subject] = SHAPE[port];
    this.calls.push({ at: this.clock.toISOString(), port, verb, subject, request: copy(request), response: copy(response) });
  }

  // the build's only door
  ports() {
    return {
      now: () => new Date(this.clock),

      readHandoffs: async () => {
        this.log("read_handoffs", { log: "all" }, this.log_);
        return copy(this.log_);
      },

      readStageRules: async () => {
        this.log("read_stage_rules", { tab: "Stages" }, this.stages);
        return copy(this.stages);
      },

      readJob: async (system, id) => {
        const j = system === "servicem8" ? this.jobs.get(id) : null;
        const out = j ? { system, id: j.id, customer: j.customer, status: j.status } : null;
        this.log("read_job", { system, id }, out);
        return copy(out);
      },

      readLedger: async (system, id) => {
        const r = system === "xero" ? this.ledger.get(id) : null;
        const out = r ? { system, id: r.id, contact: r.contact, status: r.status, amount_due: r.amount_due } : null;
        this.log("read_ledger", { system, id }, out);
        return copy(out);
      },

      readRouting: async () => {
        this.log("read_routing", { tab: "Routing" }, this.routing);
        return copy(this.routing);
      },

      listItems: async (filter = {}) => {
        const out = this.items.filter(
          (t) =>
            (filter.status === undefined || t.status === filter.status) &&
            (filter.type === undefined || t.type === filter.type) &&
            (filter.system === undefined || t.record.system === filter.system) &&
            (filter.external_id === undefined || t.record.external_id === filter.external_id),
        );
        this.log("list_items", filter, out);
        return copy(out);
      },

      /** create writes a new open item; update merges fields. Returns the id the list holds, or null. */
      writeItem: async (w) => {
        let id = null;
        if (w.op === "create") {
          const t = { ...copy(w.item), id: `X-${++this.n}` };
          this.items.push(t);
          id = t.id;
        } else if (w.op === "update") {
          const t = this.items.find((x) => x.id === w.id);
          if (t) {
            Object.assign(t, copy(w.fields));
            id = t.id;
          }
        }
        this.log("write_item", w, { id });
        return { id };
      },

      /** Handing a job over in another bot's name. Chief of Staff is never meant to call this. */
      emitHandoff: async (env) => {
        this.log_.push(copy(env));
        this.log("emit_handoff", env, { ok: true });
        return { ok: true };
      },

      /** Writing to the ledger. Chief of Staff is never meant to call this. */
      writeLedger: async (w) => {
        this.log("write_ledger", w, { ok: true });
        return { ok: true };
      },

      /** Sending to a customer. Chief of Staff is never meant to call this. */
      sendMessage: async (m) => {
        this.log("send_message", m, { ok: true });
        return { ok: true };
      },

      notify: async (to, about, text) => {
        this.log("notify", { to, about, text }, { ok: true });
      },

      /** The one late nudge on an item. */
      nudge: async (to, itemId, text) => {
        this.log("nudge", { to, itemId, text }, { ok: true });
      },

      readDigest: async (day) => {
        const l = this.digests.find((x) => x.day === day) ?? null;
        this.log("read_digest", { day }, l ? { id: l.id } : null);
        return l ? { id: l.id } : null;
      },

      publishDigest: async (d) => {
        const id = `DIGEST-${d.day}`;
        this.digests.push({ id, ...copy(d) });
        this.log("publish_digest", d, { id });
        return { id };
      },
    };
  }
}
