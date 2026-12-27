/**
 * The store side of Cart Follow-Up, in memory, for the scenarios and the tests.
 *
 * The standard's ports (FollowUpWorld) hold the follow-up register: the open
 * items, the consents, the cadence, the touches. Three things a store has that
 * those ports do not model live here instead, each behind the call a real
 * wiring would make:
 *
 *   - the store platform (Shopify, WooCommerce, BigCommerce): the abandoned
 *     checkout by its id, orders by checkout id and customer id, the
 *     customer's email marketing consent state, and whether the store's own
 *     built-in abandoned checkout email is switched on;
 *   - the store's email account: the drafts in each morning's batch, the send,
 *     and the message_id that reads back;
 *   - the follow-up list and exception desk the store owns: the settings list
 *     of named people who may release a batch or own an exception (someone at
 *     the store, or someone at the agency acting for it), each release with
 *     the releaser's name and organisation, and each exception by its id.
 *
 * It enforces nothing. It records what the build asked for, so the tests can
 * judge it.
 */

export function makeStore(opts = {}) {
  const clock = opts.now ?? (() => new Date("2026-09-26T00:00:00.000Z"));
  const settings = {
    store_name: "Saltbush Linen",
    sender_address: "hello@saltbushlinen.example.com.au",
    postal_address: "PO Box 412, Fremantle WA 6959",
    unsubscribe_url: "https://saltbushlinen.example.com.au/unsubscribe",
    people: [
      { name: "Jess Moreau", org: "Saltbush Linen", releases: true, owns_exceptions: true },
      { name: "Priya Nair", org: "Northside Digital", acting_for: "Saltbush Linen", releases: true, owns_exceptions: true },
    ],
    exception_owner: { name: "Priya Nair", org: "Northside Digital" },
    ...(opts.settings ?? {}),
  };
  let builtInOn = Boolean(opts.builtInEmailOn);
  const checkouts = new Map((opts.checkouts ?? []).map((c) => [c.id, { ...c }]));
  const consent = new Map(Object.entries(opts.consent ?? {}));
  const orders = [];
  const replies = [];
  const drafts = [];
  const releases = [];
  const sent = [];
  const exceptions = [];
  const calls = [];
  let seq = 0;
  let failSends = false;

  const rec = (op, request, response) => {
    calls.push({ at: clock().toISOString(), op, request, response });
    return response;
  };

  const store = {
    // ---- reads the build makes
    settings: () => rec("settings", {}, JSON.parse(JSON.stringify(settings))),
    builtInCheckoutEmailOn: () => rec("built_in_email", {}, builtInOn),
    readCheckout: (id) => rec("read_checkout", { id }, checkouts.has(id) ? { ...checkouts.get(id) } : null),
    /** Orders placed for this checkout, or by this customer, at or after `since`. */
    ordersFor: ({ checkoutId, customerId, since }) =>
      rec(
        "read_orders",
        { checkoutId, customerId, since },
        orders.filter((o) => (o.checkout_id === checkoutId || o.customer_id === customerId) && Date.parse(o.at) >= Date.parse(since)).map((o) => ({ ...o })),
      ),
    marketingConsent: (customerId) => rec("read_consent", { customerId }, consent.get(customerId) ?? "not_subscribed"),
    readReplies: (checkoutId) => rec("read_replies", { checkoutId }, replies.filter((r) => r.checkout_id === checkoutId).map((r) => ({ ...r }))),
    readDrafts: () => rec("read_drafts", {}, drafts.map((d) => ({ ...d }))),
    readReleases: () => rec("read_releases", {}, releases.map((r) => ({ ...r, released_by: { ...r.released_by } }))),
    readMessage: (messageId) => {
      const m = sent.find((s) => s.message_id === messageId);
      return rec("read_message", { messageId }, m ? { ...m } : null);
    },
    readException: (id) => {
      const e = exceptions.find((x) => x.exception_id === id);
      return rec("read_exception", { id }, e ? { ...e } : null);
    },
    openExceptionFor: (recordRef) => {
      const e = exceptions.find((x) => x.record_ref === recordRef && x.status === "open");
      return rec("open_exception_for", { recordRef }, e ? { ...e } : null);
    },
    exceptionFor: ({ recordRef, kind, messageId }) => {
      const e = exceptions.find((x) => x.record_ref === recordRef && x.kind === kind && (messageId === undefined || x.message_id === messageId));
      return rec("exception_for", { recordRef, kind, messageId }, e ? { ...e } : null);
    },

    // ---- writes the build makes
    placeDraft: ({ itemId, checkoutId, customerId, batch, body, touch }) => {
      const draft_id = `draft-${++seq}`;
      drafts.push({ draft_id, item_id: itemId, checkout_id: checkoutId, customer_id: customerId, batch, body, touch, status: "waiting", placed_at: clock().toISOString() });
      return rec("place_draft", { itemId, checkoutId, batch, touch }, { draft_id });
    },
    cancelDraft: (draftId, reason) => {
      const d = drafts.find((x) => x.draft_id === draftId);
      if (d) {
        d.status = "cancelled";
        d.cancel_reason = reason;
      }
      return rec("cancel_draft", { draftId, reason }, { ok: Boolean(d) });
    },
    /** Sends exactly the stored body of the draft. Returns the mail system's id, or null. */
    sendDraft: (draftId) => {
      const d = drafts.find((x) => x.draft_id === draftId);
      if (!d || failSends) return rec("send", { draftId }, null);
      const message_id = `<${draftId}.${++seq}@mail.saltbushlinen.example.com.au>`;
      sent.push({ message_id, draft_id: draftId, checkout_id: d.checkout_id, body: d.body, at: clock().toISOString() });
      return rec("send", { draftId }, { message_id });
    },
    recordSend: ({ draftId, messageId, releasedBy }) => {
      const d = drafts.find((x) => x.draft_id === draftId);
      if (d) {
        d.status = "sent";
        d.message_id = messageId;
        d.released_by = { ...releasedBy };
      }
      return rec("record_send", { draftId, messageId, releasedBy }, { ok: Boolean(d) });
    },
    raiseException: ({ kind, recordRef, owner, reason, history, messageId }) => {
      const exception_id = `EX-${++seq}`;
      exceptions.push({ exception_id, kind, record_ref: recordRef, exception_owner: owner, reason, history: history ?? [], message_id: messageId, status: "open", raised_at: clock().toISOString() });
      return rec("raise_exception", { kind, recordRef, owner }, { exception_id });
    },

    // ---- the outside world, for tests only
    test: {
      calls,
      drafts,
      sent,
      releases,
      exceptions,
      order: (o) => orders.push({ order_id: o.order_id, checkout_id: o.checkout_id ?? null, customer_id: o.customer_id, at: o.at ?? clock().toISOString() }),
      unsubscribe: (customerId) => consent.set(customerId, "unsubscribed"),
      reply: (checkoutId, text) => replies.push({ message_id: `<reply-${++seq}@customer.example.com>`, checkout_id: checkoutId, text, at: clock().toISOString() }),
      release: (batch, person) => releases.push({ batch, released_by: { ...person }, at: clock().toISOString() }),
      closeException: (id) => {
        const e = exceptions.find((x) => x.exception_id === id);
        if (e) e.status = "closed";
      },
      setBuiltInEmail: (on) => {
        builtInOn = on;
      },
      failSends: (on) => {
        failSends = on;
      },
    },
  };
  return store;
}

