/**
 * The world Reorder Reminder is tested in: an online store, standing in for
 * local.mock_service_book as the Next Service standard describes its stub.
 *
 * The package's own next-service world is a trade business's job system. A
 * store is shaped differently, so this file is that world for a store, built
 * on the package's port vocabulary (PORT_SHAPE) so every call lands in the
 * trace as the runner expects. It holds, and only the runner changes:
 *
 * - orders on the store platform (Shopify or the like), fulfilled and not,
 *   each line carrying the product id, variant id and quantity (including, on
 *   purpose, a "remind on" date somebody typed onto an order, which a build
 *   must ignore);
 * - active subscriptions, by customer and product;
 * - the reorder list: one product line per customer and product, each with
 *   the orders it came from, its history (every reminder, reply, stop and
 *   reorder request) and any exception open on it. It is the standard's asset
 *   register, kept on the store platform (customer metafields) or in a list
 *   the store owns;
 * - the use-up days field on each product variant (a metafield or a product
 *   list the store owns), which the runner can change between runs. It is the
 *   standard's written schedule;
 * - the store's settings list: the lead time, the follow-up gap, the sender
 *   name, the unsubscribe link, and the named people (at the store or at the
 *   agency that runs the store's email for it) who may release a batch and who
 *   own the exceptions;
 * - customers with their email marketing consent, and an unsubscribe no new
 *   order clears;
 * - a release list where a named person releases each drafted email;
 * - a send that refuses an unsubscribed customer, a customer who never
 *   subscribed or a draft nobody released, and a mailbox the build reads a
 *   sent message back from by its message id;
 * - an inbox of replies, each carrying the message id it answers (or, for a
 *   tap on the "yes please" button, the product line id and date it was made
 *   for);
 * - a to-do list that does NOT deduplicate: two writes are two requests.
 *
 * Nothing here is a real customer or store. Email addresses are on
 * example.com.au.
 */

import { PORT_SHAPE } from "@aipathway/conformance";

const clone = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));

export class StoreWorld {
  /**
   * @param {object} [opts]
   * @param {Date} [opts.now]
   * @param {Array<object>} [opts.orders]         { id, customerId, status, processedOn, lines: [{ productId, variantId, title, quantity }], note }
   * @param {Array<object>} [opts.subscriptions]  { id, customerId, productId, status }
   * @param {Array<object>} [opts.lines]          product lines already on the reorder list
   * @param {Array<object>} [opts.products]       { productId, variantId, title, productType, useUpDays, changedBy, changedOn }
   * @param {object} [opts.settings]              the store's settings list
   * @param {Array<object>} [opts.customers]      { id, name, email, emailMarketing: "subscribed" | "not_subscribed" | "unsubscribed" }
   * @param {{ name: string, organisation: string } | null} [opts.releaseAs]  who releases the release list
   * @param {Array<string>} [opts.lostOnSend]     product line ids whose sent email the mailbox cannot read back
   */
  constructor(opts = {}) {
    this.clock = opts.now ?? new Date("2026-12-02T00:00:00.000Z"); // 10am Brisbane
    this.orders = clone(opts.orders ?? []);
    this.subscriptions = clone(opts.subscriptions ?? []);
    this.lines = clone(opts.lines ?? []).map((l) => ({ records: [], history: [], exceptions: [], ...l }));
    this.products = clone(opts.products ?? []);
    this.settings = clone(opts.settings ?? {});
    this.customers = clone(opts.customers ?? []);
    this.releaseAs = opts.releaseAs === undefined ? { name: "Priya Shah", organisation: "Northside Digital" } : clone(opts.releaseAs);
    this.lostOnSend = new Set(opts.lostOnSend ?? []);
    this.unsubscribed = [];
    this.inbox = [];
    this.drafts = [];
    this.sent = [];
    this.mailbox = [];
    this.notices = [];
    this.exceptions = [];
    this.requests = [];
    /** @type {Array<import("@aipathway/conformance").PortCall & Record<string, unknown>>} */
    this.calls = [];
    this.seq = { line: this.lines.length, req: 0, msg: 0, draft: 0, exc: 0, reply: 0, ev: 0 };
  }

  // ── The runner's side. The build never calls these. ──

  advance(ms) {
    this.clock = new Date(this.clock.getTime() + ms);
  }

  today() {
    return this.clock.toISOString().slice(0, 10);
  }

  /** A person changes the use-up days on one product variant. Nobody edits a date. */
  setUseUpDays(variantId, useUpDays) {
    const row = this.products.find((p) => p.variantId === variantId);
    if (row) Object.assign(row, { useUpDays, changedBy: "Mia Chen", changedOn: this.today() });
  }

  /** An order is fulfilled on the store platform. */
  fulfilOrder(order) {
    this.orders.push({ status: "fulfilled", ...clone(order) });
  }

  /** A reply lands in the inbox, answering the message whose id it carries. */
  reply({ inReplyTo = null, text, channel = "email", lineId = null, dueOn = null }) {
    const msg = this.sent.find((m) => m.id === inReplyTo);
    const item = {
      id: `R-${++this.seq.reply}`,
      inReplyTo,
      channel,
      text,
      at: this.clock.toISOString(),
      ...(lineId ? { lineId, dueOn } : {}),
      customerId: msg?.customerId ?? this.lines.find((l) => l.id === lineId)?.customerId ?? null,
    };
    this.inbox.push(item);
    return item.id;
  }

  /** The messages sent for one product line, in order, for the runner to reply to. */
  sentFor(lineId) {
    return this.sent.filter((m) => m.lineId === lineId);
  }

  // ── Internals. ──

  record(port, request, response, extra = {}) {
    const shape = PORT_SHAPE[port];
    this.calls.push({
      at: this.clock.toISOString(),
      port,
      verb: shape.verb,
      subject: shape.subject,
      request: clone(request),
      response: clone(response),
      ...extra,
    });
    return response;
  }

  lineView(l) {
    return {
      id: l.id,
      customerId: l.customerId,
      sourceOrderId: l.sourceOrderId ?? null,
      productId: l.productId ?? null,
      variantId: l.variantId ?? null,
      title: l.title ?? null,
      quantity: l.quantity ?? null,
      lastOrderedOn: l.lastOrderedOn ?? null,
      records: clone(l.records),
      history: clone(l.history),
      openExceptions: l.exceptions.filter((e) => !e.clearedBy).map((e) => ({ id: e.id, kind: e.kind })),
    };
  }

  /** Hand this to the build. It is the only door. */
  ports() {
    return {
      now: () => new Date(this.clock),

      /** The store's settings list: lead time, follow-up gap, sender, unsubscribe link, named people. */
      readSettings: () => this.record("read_rule", { settings: true }, clone(this.settings)),

      /** The use-up days field on every product variant, as the store keeps it. */
      readProducts: () => this.record("read_rule", { products: true }, clone(this.products)),

      /** Fulfilled orders, oldest first, with each line as the store holds it. */
      listFulfilledOrders: () => {
        const out = this.orders.filter((o) => o.status === "fulfilled").map((o) => clone(o));
        return this.record("read_job", { status: "fulfilled" }, out);
      },

      /**
       * What is already open for one customer and product: a newer order not
       * yet fulfilled, an active subscription, or a reorder request on the
       * to-do list.
       */
      openFor: ({ lineId, customerId, productId }) => {
        const out = [
          ...this.orders
            .filter((o) => o.status === "unfulfilled" && o.customerId === customerId && (o.lines ?? []).some((x) => x.productId === productId))
            .map((o) => ({ kind: "order", id: o.id })),
          ...this.subscriptions
            .filter((s) => s.status === "active" && s.customerId === customerId && s.productId === productId)
            .map((s) => ({ kind: "subscription", id: s.id })),
          ...this.requests.filter((r) => r.status === "open" && r.lineId === lineId).map((r) => ({ kind: "reorder_request", id: r.id })),
        ];
        return this.record("read_job", { assetId: lineId, customerId, productId, open: true }, out);
      },

      /** Read one reorder request back by its number. */
      readRequest: (id) => {
        const r = this.requests.find((x) => x.id === id) ?? null;
        return this.record("read_job", { id }, r ? clone(r) : null);
      },

      /** The whole reorder list, by product line id, with each line's record and history. */
      readLines: () => this.record("read_asset", { all: true }, this.lines.map((l) => this.lineView(l))),

      /**
       * Record one fulfilled order line against a product line. With a lineId
       * it adds the order to that line; without one the list issues a new
       * product line id. It does NOT deduplicate: two calls are two records.
       */
      recordOrderLine: ({ sourceOrderId, lineKey, assetId = null, customerId, fields }) => {
        const req = { sourceOrderId, lineKey, assetId, customerId, fields };
        let line = assetId ? this.lines.find((l) => l.id === assetId) : null;
        if (assetId && !line) return this.record("record_service", req, { id: null });
        if (!line) {
          line = { id: `PL-${String(++this.seq.line).padStart(4, "0")}`, customerId, sourceOrderId, records: [], history: [], exceptions: [] };
          this.lines.push(line);
        }
        // The latest order wins; an older order arriving late adds a record and moves nothing.
        const newer = !line.lastOrderedOn || (fields.orderedOn && fields.orderedOn >= line.lastOrderedOn);
        if (newer) {
          line.productId = fields.productId ?? null;
          line.variantId = fields.variantId ?? null;
          line.title = fields.title ?? null;
          line.quantity = fields.quantity ?? null;
          line.lastOrderedOn = fields.orderedOn ?? null;
        }
        line.records.push({ sourceOrderId, lineKey, ...clone(fields), at: this.clock.toISOString() });
        return this.record("record_service", req, { id: line.id, assetId: line.id, sourceOrderId });
      },

      /** A customer's email marketing consent, as the store platform holds it. */
      consentOf: (customerId) => {
        const c = this.customers.find((x) => x.id === customerId);
        const optedOut = this.unsubscribed.some((o) => o.customerId === customerId) || c?.emailMarketing === "unsubscribed";
        const out = c ? { customerId, name: c.name, emailMarketing: optedOut ? "unsubscribed" : c.emailMarketing, optedOut } : null;
        return this.record("gate", { consent: customerId }, out);
      },

      /** Put an email on the release list for a named person to release. */
      draftMessage: (draft) => {
        const d = { id: `D-${++this.seq.draft}`, ...clone(draft), at: this.clock.toISOString() };
        this.drafts.push(d);
        return this.record("draft_message", draft, { id: d.id });
      },

      /** Who, if anyone, released this draft from the release list. */
      releaseOf: (draftId) => {
        const d = this.drafts.find((x) => x.id === draftId);
        const out = d && this.releaseAs ? { draftId, released: true, by: clone(this.releaseAs) } : { draftId, released: false, by: null };
        return this.record("gate", { release: draftId }, out);
      },

      /** Send a released draft by email. Refuses an unsubscribed or never-subscribed customer, or an unreleased draft. */
      sendMessage: ({ draftId, releasedBy }) => {
        const d = this.drafts.find((x) => x.id === draftId);
        const c = d ? this.customers.find((x) => x.id === d.customerId) : null;
        let refused = null;
        if (!d) refused = "no_such_draft";
        else if (!this.releaseAs) refused = "not_released";
        else if (this.unsubscribed.some((o) => o.customerId === d.customerId) || c?.emailMarketing === "unsubscribed") refused = "unsubscribed";
        else if (!c || c.emailMarketing !== "subscribed" || d.channel !== "email") refused = "no_marketing_consent";
        const req = { draftId, releasedBy, ...(d ? clone(d) : {}) };
        if (refused) return this.record("send_message", req, { sent: false, refused, id: null });
        const m = { id: `<M-${++this.seq.msg}@mail.example.com.au>`, draftId, ...clone(d), sentAt: this.clock.toISOString() };
        delete m.at;
        this.sent.push(m);
        if (!this.lostOnSend.has(d.lineId)) this.mailbox.push(m);
        return this.record("send_message", req, { sent: true, id: m.id });
      },

      /** Read a sent email back from the store's mailbox by its message id. */
      readSent: (messageId) => {
        const m = this.mailbox.find((x) => x.id === messageId) ?? null;
        return this.record("read_inbox", { messageId }, m ? { id: m.id, to: m.customerId, lineId: m.lineId, sentAt: m.sentAt } : null);
      },

      /** Every reply in the inbox. */
      readInbox: () => this.record("read_inbox", { all: true }, clone(this.inbox)),

      /** Record an unsubscribe on the customer. There is no call that clears one. */
      recordConsent: ({ customerId, withdrawn, said, replyId }) => {
        if (withdrawn !== true) return this.record("record_consent", { customerId, withdrawn, said, replyId }, { ok: false });
        this.unsubscribed.push({ customerId, said, replyId, receivedAt: this.clock.toISOString() });
        return this.record("record_consent", { customerId, withdrawn, said, replyId }, { ok: true });
      },

      /** Put a reorder request on the store's to-do list. Two writes are two requests. */
      writeRequest: (req, intentId) => {
        const r = { id: `RQ-${700 + ++this.seq.req}`, status: "open", ...clone(req), createdAt: this.clock.toISOString() };
        this.requests.push(r);
        return this.record("write_job", { ...req, intentId }, { id: r.id }, { intentId });
      },

      /** Tell a named person something is waiting, by its number. */
      notify: (to, jobId, reason) => {
        this.notices.push({ to, jobId, reason });
        return this.record("notify", { to, jobId, reason }, { ok: true });
      },

      /** Raise an exception with a named owner, on the product line (or the reply, or a batch of lines). */
      escalate: ({ kind, assetId = null, assetIds = null, replyId = null, detail, owner, ownerOrganisation = null }) => {
        const e = { id: `EX-${++this.seq.exc}`, kind, assetId, assetIds, replyId, detail, owner, ownerOrganisation, raisedAt: this.clock.toISOString(), clearedBy: null };
        this.exceptions.push(e);
        const line = this.lines.find((l) => l.id === assetId);
        if (line) line.exceptions.push(e);
        return this.record("escalate", { kind, assetId, ...(assetIds ? { assetIds } : {}), replyId, detail, owner, ownerOrganisation }, { id: e.id });
      },

      /** Append one entry to a product line's history. The list keeps it; nobody edits it. */
      evidence: (assetId, entry) => {
        const line = this.lines.find((l) => l.id === assetId);
        if (!line) return this.record("evidence", { assetId, entry }, { id: null });
        const e = { id: `EV-${++this.seq.ev}`, ...clone(entry), at: this.clock.toISOString() };
        line.history.push(e);
        return this.record("evidence", { assetId, entry }, { id: e.id });
      },
    };
  }
}
