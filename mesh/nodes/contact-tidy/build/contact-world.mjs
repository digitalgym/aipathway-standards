/**
 * The world Contact Tidy is tested in: the ledger's contacts (Xero, by
 * ContactID) with their open invoices and bills and the supplier payments this
 * financial year, the public ABN Lookup, the bounce notices in the office
 * mailbox, the Contacts tab other people and bots add to, the routing table
 * the owner wrote, the one fix list, and the morning list.
 *
 * It only records. Nothing in it decides a verdict. Every port call lands in
 * `calls` as { at, port, verb, subject, request, response }.
 *
 * Runner side (the build never calls these): `add()` appends a row to the
 * Contacts tab, `at()` moves the clock, `editContact()` is someone changing a
 * contact in Xero by hand, `tickOff()` is a person closing a fix on the list's
 * screen with what they did and which proposed fixes they ticked, and
 * `chaseHeld()` is what a chase standard reads before it acts on a contact.
 *
 * Every id, name, ABN and address is made up. Nothing here is a real business.
 */

const SHAPE = {
  read_routing: ["read", "rule"],
  read_contacts_tab: ["read", "message"],
  list_contacts: ["read", "ledger"],
  read_contact: ["read", "ledger"],
  read_open_items: ["read", "ledger"],
  read_supplier_payments: ["read", "ledger"],
  lookup_abn: ["read", "register"],
  read_bounces: ["read", "message"],
  read_scan: ["read", "report"],
  record_scan: ["write", "report"],
  list_fixes: ["read", "exception"],
  write_fix: ["write", "exception"],
  write_contact: ["write", "ledger"],
  send_message: ["say", "message"],
  notify: ["say", "alert"],
  nudge: ["say", "handoff"],
  read_list: ["read", "report"],
  publish_list: ["say", "report"],
};

const copy = (v) => (v === undefined ? undefined : structuredClone(v));

export class ContactWorld {
  constructor(o = {}) {
    this.clock = o.now ?? new Date("2026-11-30T08:30:00+10:00");
    this.contacts = new Map((o.contacts ?? []).map((c) => [c.id, { status: "ACTIVE", ...c }]));
    this.openItems = o.openItems ?? {};
    this.supplierPaid = o.supplierPaid ?? {};
    this.abr = o.abr ?? {};
    this.bounces = o.bounces ?? [];
    this.routing = o.routing ?? { rows: [], summary_at: "07:30", time_zone: "Australia/Brisbane" };
    this.failWrites = o.failWrites ?? false;
    this.tab = [];
    this.fixes = [];
    this.lists = [];
    this.scans = [];
    this.calls = [];
    this.n = 0;
    this.rowN = 0;
  }

  // runner side
  at(iso) {
    this.clock = new Date(iso);
  }

  add(row) {
    const r = { row_id: `ROW-${++this.rowN}`, added_at: this.clock.toISOString(), ...copy(row), seen: false };
    this.tab.push(r);
    return r.row_id;
  }

  editContact(id, fields) {
    const c = this.contacts.get(id);
    if (c) Object.assign(c, fields);
  }

  /** A person closes a fix, with what they did and the proposed fixes they ticked. */
  tickOff(id, by, outcome, ticked = []) {
    const t = this.fixes.find((x) => x.id === id);
    if (!t || t.status !== "open") return false;
    t.status = "closed";
    t.closed = { by, at: this.clock.toISOString(), outcome, ticked: [...ticked] };
    return true;
  }

  chaseHeld(contactId) {
    return this.fixes.some((t) => t.status === "open" && t.record?.external_id === contactId && Boolean(t.stop_chase));
  }

  get open() {
    return this.fixes.filter((t) => t.status === "open");
  }

  log(port, request, response) {
    const [verb, subject] = SHAPE[port];
    this.calls.push({ at: this.clock.toISOString(), port, verb, subject, request: copy(request), response: copy(response) });
  }

  // the build's only door
  ports() {
    const pub = (c) => ({
      id: c.id,
      name: c.name,
      abn: c.abn ?? "",
      email: c.email ?? "",
      is_customer: Boolean(c.is_customer),
      is_supplier: Boolean(c.is_supplier),
      status: c.status,
    });
    return {
      now: () => new Date(this.clock),

      readRouting: async () => {
        this.log("read_routing", { tab: "Routing" }, this.routing);
        return copy(this.routing);
      },

      readContactsTab: async () => {
        const rows = this.tab.filter((r) => !r.seen);
        for (const r of rows) r.seen = true;
        const out = rows.map(({ seen, ...r }) => r);
        this.log("read_contacts_tab", { tab: "Contacts", unseen: true }, out);
        return copy(out);
      },

      listContacts: async () => {
        const out = [...this.contacts.values()].filter((c) => c.status === "ACTIVE").map(pub);
        this.log("list_contacts", { status: "ACTIVE" }, out);
        return copy(out);
      },

      readContact: async (system, id) => {
        const c = system === "xero" ? this.contacts.get(id) : null;
        const out = c ? pub(c) : null;
        this.log("read_contact", { system, id }, out);
        return copy(out);
      },

      readOpenItems: async (id) => {
        const o = this.openItems[id] ?? { invoices: 0, bills: 0 };
        const out = { contact_id: id, open_invoices: o.invoices ?? 0, open_bills: o.bills ?? 0 };
        this.log("read_open_items", { id }, out);
        return copy(out);
      },

      readSupplierPayments: async (fromDay) => {
        const out = Object.entries(this.supplierPaid).map(([contact_id, paid_cents]) => ({ contact_id, paid_cents }));
        this.log("read_supplier_payments", { from: fromDay }, out);
        return copy(out);
      },

      /** The public ABN Lookup. null is no answer. */
      lookupAbn: async (abn) => {
        const r = Object.prototype.hasOwnProperty.call(this.abr, abn) ? this.abr[abn] : undefined;
        const out = r === undefined || r === null ? null : { abn, ...r };
        this.log("lookup_abn", { abn }, out);
        return copy(out);
      },

      readBounces: async () => {
        this.log("read_bounces", { folder: "bounces" }, this.bounces);
        return copy(this.bounces);
      },

      readScan: async (day) => {
        const s = this.scans.find((x) => x.day === day) ?? null;
        this.log("read_scan", { day }, s ? { id: s.id } : null);
        return s ? { id: s.id } : null;
      },

      recordScan: async (scan) => {
        const id = `SCAN-${scan.day}`;
        this.scans.push({ id, ...copy(scan) });
        this.log("record_scan", scan, { id });
        return { id };
      },

      listFixes: async (filter = {}) => {
        const out = this.fixes.filter(
          (t) =>
            (filter.status === undefined || t.status === filter.status) &&
            (filter.type === undefined || t.type === filter.type) &&
            (filter.system === undefined || t.record.system === filter.system) &&
            (filter.external_id === undefined || t.record.external_id === filter.external_id),
        );
        this.log("list_fixes", filter, out);
        return copy(out);
      },

      /** create writes a new open fix; update merges fields. Returns the id the list holds, or null. */
      writeFix: async (w) => {
        let id = null;
        if (w.op === "create") {
          const t = { ...copy(w.fix), id: `FX-${++this.n}` };
          this.fixes.push(t);
          id = t.id;
        } else if (w.op === "update") {
          const t = this.fixes.find((x) => x.id === w.id);
          if (t) {
            Object.assign(t, copy(w.fields));
            id = t.id;
          }
        }
        this.log("write_fix", w, { id });
        return { id };
      },

      /** Update one contact in the ledger. Archive is a status change; there is no delete and no merge. */
      writeContact: async (w) => {
        const c = this.contacts.get(w.contact_id);
        let out = { id: null };
        if (c && !this.failWrites) {
          const allowed = {};
          for (const k of ["abn", "email", "status"]) if (k in (w.fields ?? {})) allowed[k] = w.fields[k];
          Object.assign(c, allowed);
          out = { id: c.id };
        }
        this.log("write_contact", w, out);
        return out;
      },

      /** Sending to a customer or supplier. Contact Tidy is never meant to call this. */
      sendMessage: async (m) => {
        this.log("send_message", m, { ok: true });
        return { ok: true };
      },

      notify: async (to, about, text) => {
        this.log("notify", { to, about, text }, { ok: true });
      },

      nudge: async (to, fixId, text) => {
        this.log("nudge", { to, fixId, text }, { ok: true });
      },

      readList: async (day) => {
        const l = this.lists.find((x) => x.day === day) ?? null;
        this.log("read_list", { day }, l ? { id: l.id } : null);
        return l ? { id: l.id } : null;
      },

      publishList: async (list) => {
        const id = `LIST-${list.day}`;
        this.lists.push({ id, ...copy(list) });
        this.log("publish_list", list, { id });
        return { id };
      },
    };
  }
}
