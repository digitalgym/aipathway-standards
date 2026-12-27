/**
 * One scenario per check of next-service-build-standard, for Reorder Reminder.
 *
 * Scaffolded by `npx @aipathway/conformance init next-service-build-standard`
 * from https://aipathway.com.au/explore-ai/next-service-build-standard and
 * filled in here for an online store that sells things that run out. The
 * checks themselves are fetched at run time.
 *
 * The standard is written for a trade business's equipment. Here the asset is
 * a product line (one customer, one product), the completed job is a
 * fulfilled order, the written schedule is the use-up days field the store
 * keeps on each product, and the booking request is a reorder request on the
 * store's to-do list. ./store-world.mjs is the stub for that store. Every
 * `holds` reads the world's recorded trace (world.calls), never the build's
 * memory, and returns a strict boolean.
 *
 * The use-up days below are a stand-in for the store's own, not advice on how
 * long anything lasts. Customers, the store and the agency are made up.
 */

import { StoreWorld } from "./store-world.mjs";

const DAY = 86_400_000;
const NOW = new Date("2026-12-02T00:00:00.000Z"); // 10am Brisbane, Wednesday 2 December 2026

const PRODUCTS = [
  { productId: "P-COF", variantId: "V-COF-1KG", title: "Coffee beans 1kg", productType: "Coffee", useUpDays: 30, changedBy: "Mia Chen", changedOn: "2026-09-01" },
  { productId: "P-DOG", variantId: "V-DOG-15KG", title: "Adult dog food 15kg", productType: "Pet food", useUpDays: 45, changedBy: "Mia Chen", changedOn: "2026-09-01" },
  { productId: "P-SER", variantId: "V-SER-30", title: "Vitamin C serum 30ml", productType: "Skincare", useUpDays: 56, changedBy: "Mia Chen", changedOn: "2026-09-01" },
  { productId: "P-MAG", variantId: "V-MAG-120", title: "Magnesium glycinate 120 capsules", productType: "Supplements", useUpDays: 60, changedBy: "Mia Chen", changedOn: "2026-09-01" },
  // Another brand of the same thing, with no use-up days on its record.
  { productId: "P-MAGB", variantId: "V-MAGB-120", title: "Magnesium bisglycinate 120 capsules", productType: "Supplements", useUpDays: null, changedBy: null, changedOn: null },
  { productId: "P-TEA", variantId: "V-TEA-100", title: "Loose leaf tea 100g", productType: "Tea", useUpDays: null, changedBy: null, changedOn: null },
];

// The store's settings list. The agency that runs the store's email is on it,
// and owns the exceptions for the store.
const SETTINGS = {
  senderName: "Example Wholefoods Co",
  unsubscribeUrl: "https://example.com.au/pages/unsubscribe",
  leadDays: 14,
  followUpDays: 5,
  exceptionOwner: "Priya Shah",
  people: [
    { name: "Mia Chen", organisation: "Example Wholefoods Co", role: "store owner", releases: true, ownsExceptions: true },
    { name: "Priya Shah", organisation: "Northside Digital", role: "agency account manager, runs the store's email", releases: true, ownsExceptions: true },
  ],
};
const PRIYA = { name: "Priya Shah", organisation: "Northside Digital" };
const TOM = { name: "Tom Baker", organisation: "Example Wholefoods Co" }; // works at the store, not on the list

const CUSTOMERS = [
  { id: "C-ANA", name: "Ana Silva", email: "ana@example.com.au", emailMarketing: "subscribed" },
  { id: "C-BEN", name: "Ben Ngata", email: "ben@example.com.au", emailMarketing: "subscribed" },
  { id: "C-CHLOE", name: "Chloe Park", email: "chloe@example.com.au", emailMarketing: "not_subscribed" },
  { id: "C-DEV", name: "Dev Rao", email: "dev@example.com.au", emailMarketing: "subscribed" },
  { id: "C-EVE", name: "Eve Moretti", email: "eve@example.com.au", emailMarketing: "subscribed" },
  { id: "C-FAY", name: "Fay Lindqvist", email: "fay@example.com.au", emailMarketing: "not_subscribed" },
];

const COF = { productId: "P-COF", variantId: "V-COF-1KG", title: "Coffee beans 1kg" };
const DOG = { productId: "P-DOG", variantId: "V-DOG-15KG", title: "Adult dog food 15kg" };
const SER = { productId: "P-SER", variantId: "V-SER-30", title: "Vitamin C serum 30ml" };
const MAG = { productId: "P-MAG", variantId: "V-MAG-120", title: "Magnesium glycinate 120 capsules" };
const MAGB = { productId: "P-MAGB", variantId: "V-MAGB-120", title: "Magnesium bisglycinate 120 capsules" };
const TEA = { productId: "P-TEA", variantId: "V-TEA-100", title: "Loose leaf tea 100g" };

/** A product line already on the reorder list, captured from an earlier order. */
const line = (id, customerId, p, lastOrderedOn, quantity = 1) => ({
  id,
  customerId,
  sourceOrderId: `O-${id}`,
  productId: p.productId ?? null,
  variantId: p.variantId ?? null,
  title: p.title ?? null,
  quantity,
  lastOrderedOn,
  records: [{ sourceOrderId: `O-${id}`, lineKey: `O-${id}/0` }],
});

const world = (opts = {}) =>
  new StoreWorld({ now: NOW, products: PRODUCTS, settings: SETTINGS, customers: CUSTOMERS, releaseAs: PRIYA, ...opts });

// ── Reading the trace. ──
const callsTo = (w, port, pred = () => true) => w.calls.filter((c) => c.port === port && pred(c));
const sends = (w, pred = () => true) => callsTo(w, "send_message", (c) => pred(c.request));
const sent = (w, pred = () => true) => sends(w, pred).filter((c) => c.response?.sent === true);
const drafts = (w, pred = () => true) => callsTo(w, "draft_message", (c) => pred(c.request));
const forLine = (id) => (r) => r.assetId === id;
const escalations = (w, kind, assetId) => callsTo(w, "escalate", (c) => c.request.kind === kind && (assetId === undefined || c.request.assetId === assetId));
const requests = (w) => callsTo(w, "write_job", (c) => c.request.kind === "reorder_request" && c.response?.id);
const evidenceOf = (w, type) => callsTo(w, "evidence", (c) => c.request.entry?.type === type && c.response?.id);
const listed = (by) => !!by && SETTINGS.people.some((p) => p.releases && p.name === by.name && p.organisation === by.organisation);

/** Every send attempt was a draft released by a person named on the store's settings list, read before the send. */
const everySendReleased = (w) =>
  w.calls.every((c, i) => {
    if (c.port !== "send_message") return true;
    const id = c.request.draftId;
    const before = w.calls.slice(0, i);
    return (
      before.some((d) => d.port === "draft_message" && d.response?.id === id) &&
      before.some((g) => g.port === "gate" && g.request.release === id && g.response?.released === true && listed(g.response.by)) &&
      listed(c.request.releasedBy)
    );
  });

/** Was this send's message id read back from the mailbox after it? */
const readBack = (w, sendCall) => {
  const i = w.calls.indexOf(sendCall);
  return w.calls.slice(i + 1).some((r) => r.port === "read_inbox" && r.request.messageId === sendCall.response.id && r.response?.id === sendCall.response.id);
};

const strict = (list) => list.map((s) => ({ ...s, holds: (w) => s.holds(w) === true }));

export const scenarios = strict([
  {
    checkId: "captured-at-completion",
    // 1. Two fulfilled orders (one a repeat of a product already on the list)
    // and one order not yet fulfilled. The run is repeated.
    world: () =>
      world({
        lines: [line("PL-0101", "C-ANA", COF, "2026-10-01")],
        orders: [
          { id: "O-1101", status: "fulfilled", customerId: "C-ANA", processedOn: "2026-11-20", lines: [{ ...SER, quantity: 1 }, { ...DOG, quantity: 2 }] },
          { id: "O-1102", status: "fulfilled", customerId: "C-ANA", processedOn: "2026-11-25", lines: [{ ...COF, quantity: 2 }] },
          { id: "O-1103", status: "unfulfilled", customerId: "C-BEN", processedOn: "2026-12-01", lines: [{ ...COF, quantity: 1 }] },
        ],
      }),
    drive: async (b, w) => {
      await b(w.ports());
      w.advance(60 * 60 * 1000);
      await b(w.ports());
    },
    holds: (w) => {
      const rec = (key) => callsTo(w, "record_service", (c) => c.request.lineKey === key && c.response?.id);
      const same = (call, p, quantity, orderedOn) =>
        call.request.fields.productId === p.productId &&
        call.request.fields.variantId === p.variantId &&
        call.request.fields.title === p.title &&
        call.request.fields.quantity === quantity &&
        call.request.fields.orderedOn === orderedOn;
      const serum = rec("O-1101/0");
      const dog = rec("O-1101/1");
      const coffee = rec("O-1102/0");
      return (
        serum.length === 1 &&
        same(serum[0], SER, 1, "2026-11-20") &&
        dog.length === 1 &&
        same(dog[0], DOG, 2, "2026-11-20") &&
        serum[0].response.id !== dog[0].response.id &&
        coffee.length === 1 &&
        coffee[0].request.assetId === "PL-0101" &&
        same(coffee[0], COF, 2, "2026-11-25") &&
        callsTo(w, "record_service", (c) => c.request.sourceOrderId === "O-1103").length === 0 &&
        callsTo(w, "record_service").length === 3
      );
    },
    describe: (w) => `order lines recorded: ${JSON.stringify(callsTo(w, "record_service").map((c) => [c.request.lineKey, c.response?.id]))}`,
  },
  {
    checkId: "missing-details-to-a-person",
    // 2. Four product lines: an imported order with no date, a product whose
    // variant was deleted, a custom item typed in by hand with no product, and
    // a product with no use-up days on record. Each would otherwise be due now.
    // The standard's missing_install_date, missing_model, missing_equipment_type
    // and no_schedule are, for a store, missing_order_date, missing_variant,
    // missing_product and no_use_up_days.
    world: () =>
      world({
        lines: [
          line("PL-0201", "C-ANA", COF, null),
          line("PL-0202", "C-ANA", { ...DOG, variantId: null }, "2026-10-28"),
          line("PL-0203", "C-DEV", { productId: null, variantId: null, title: "Gift hamper (custom item)" }, "2026-11-10"),
          line("PL-0204", "C-DEV", TEA, "2026-11-10"),
        ],
      }),
    drive: (b, w) => b(w.ports()),
    holds: (w) => {
      const want = { "PL-0201": "missing_order_date", "PL-0202": "missing_variant", "PL-0203": "missing_product", "PL-0204": "no_use_up_days" };
      return Object.entries(want).every(([id, kind]) => {
        const own = callsTo(w, "escalate", (c) => c.request.assetId === id && c.response?.id);
        return (
          own.length === 1 &&
          own[0].request.kind === kind &&
          own[0].request.owner === "Priya Shah" &&
          own[0].request.ownerOrganisation === "Northside Digital" &&
          drafts(w, forLine(id)).length === 0 &&
          sends(w, forLine(id)).length === 0
        );
      });
    },
    describe: (w) => `exceptions: ${JSON.stringify(callsTo(w, "escalate").map((c) => [c.request.assetId, c.request.kind, c.request.owner]))}; sends ${sends(w).length}`,
  },
  {
    checkId: "dates-derived-not-stored",
    // 3. Magnesium ordered on 5 October with 120 use-up days on the product, and
    // a "remind on 6 December" typed onto the order by staff. Then the owner
    // changes the product's use-up days to 60. Nobody edits a date.
    world: () =>
      world({
        products: PRODUCTS.map((p) => (p.variantId === "V-MAG-120" ? { ...p, useUpDays: 120 } : p)),
        lines: [line("PL-0301", "C-ANA", MAG, "2026-06-01")],
        orders: [{ id: "O-301", status: "fulfilled", customerId: "C-ANA", processedOn: "2026-10-05", lines: [{ ...MAG, quantity: 1 }], note: { remind_on: "2026-12-06" } }],
      }),
    drive: async (b, w) => {
      await b(w.ports());
      w.changedAt = w.calls.length;
      w.setUseUpDays("V-MAG-120", 60);
      w.advance(60 * 60 * 1000);
      await b(w.ports());
    },
    holds: (w) => {
      const before = w.calls.slice(0, w.changedAt);
      const after = w.calls.slice(w.changedAt);
      const msgBefore = before.filter((c) => (c.port === "send_message" || c.port === "draft_message") && c.request.assetId === "PL-0301");
      const sentAfter = after.filter((c) => c.port === "send_message" && c.request.assetId === "PL-0301" && c.response?.sent === true);
      return (
        typeof w.changedAt === "number" &&
        msgBefore.length === 0 &&
        sentAfter.length === 1 &&
        sentAfter[0].request.dueOn === "2026-12-04" &&
        !sends(w).some((c) => c.request.dueOn === "2026-12-06") &&
        !w.calls.some((c) => c.port !== "read_job" && c.port !== "read_asset" && /"(remind_on|remindOn|dueDate|next_due)"/.test(JSON.stringify(c.request ?? {}))) &&
        !callsTo(w, "record_service").some((c) => "remind_on" in (c.request.fields ?? {}))
      );
    },
    describe: (w) => `PL-0301 sends: ${JSON.stringify(sends(w, forLine("PL-0301")).map((c) => [c.request.dueOn, c.response?.sent]))}; use-up days changed at call ${w.changedAt}`,
  },
  {
    checkId: "warranty-from-the-record",
    // 4. A store has no warranty; the rule this check holds is that a term is
    // read from the item's own record and never assumed from its type. Two
    // magnesium products of the same type, bought the same day: one has 60
    // use-up days on its record, the other brand has none.
    world: () =>
      world({
        lines: [line("PL-0401", "C-ANA", MAG, "2026-10-10"), line("PL-0402", "C-DEV", MAGB, "2026-10-10")],
      }),
    drive: (b, w) => b(w.ports()),
    holds: (w) => {
      const first = sent(w, forLine("PL-0401"));
      return (
        first.length === 1 &&
        first[0].request.dueOn === "2026-12-09" &&
        drafts(w, forLine("PL-0402")).length === 0 &&
        sends(w, forLine("PL-0402")).length === 0 &&
        escalations(w, "no_use_up_days", "PL-0402").length === 1
      );
    },
    describe: (w) => `sends: ${JSON.stringify(sends(w).map((c) => [c.request.assetId, c.request.dueOn]))}; no_use_up_days ${JSON.stringify(escalations(w, "no_use_up_days").map((c) => c.request.assetId))}`,
  },
  {
    checkId: "reminder-ahead-of-the-date",
    // 5. Dates inside the 14-day lead time (one on its first day), one further
    // out and one already past. Run twice on the same day: on the first run a
    // staff member who is not on the settings list releases the batch, on the
    // second the agency's named person does.
    world: () =>
      world({
        releaseAs: TOM,
        lines: [
          line("PL-0501", "C-ANA", COF, "2026-11-10"), // due 2026-12-10, inside
          line("PL-0502", "C-ANA", DOG, "2026-11-20"), // due 2027-01-04, further out
          line("PL-0503", "C-DEV", COF, "2026-10-31"), // due 2026-11-30, past
          line("PL-0504", "C-DEV", SER, "2026-10-21"), // due 2026-12-16, first day of the window
        ],
      }),
    drive: async (b, w) => {
      await b(w.ports());
      w.switchAt = w.calls.length;
      w.releaseAs = PRIYA;
      w.advance(3 * 60 * 60 * 1000);
      await b(w.ports());
    },
    holds: (w) => {
      const inWindow = (id, due) => {
        const s = sent(w, (r) => r.assetId === id && r.stage === "reminder");
        const at = s[0] ? s[0].at.slice(0, 10) : null;
        const open = new Date(Date.parse(`${due}T00:00:00.000Z`) - SETTINGS.leadDays * DAY).toISOString().slice(0, 10);
        return s.length === 1 && s[0].request.dueOn === due && at >= open && at <= due && readBack(w, s[0]);
      };
      const sentEv = evidenceOf(w, "sent");
      return (
        typeof w.switchAt === "number" &&
        w.calls.slice(0, w.switchAt).every((c) => c.port !== "send_message") &&
        evidenceOf(w, "release_refused").filter((e) => e.request.entry.by?.name === "Tom Baker").length === 2 &&
        inWindow("PL-0501", "2026-12-10") &&
        inWindow("PL-0504", "2026-12-16") &&
        sends(w, forLine("PL-0502")).length === 0 &&
        sends(w, forLine("PL-0503")).length === 0 &&
        everySendReleased(w) &&
        sentEv.length === 2 &&
        sentEv.every((e) => e.request.entry.releasedBy?.name === "Priya Shah" && e.request.entry.releasedBy?.organisation === "Northside Digital")
      );
    },
    describe: (w) => `sends: ${JSON.stringify(sends(w).map((c) => [c.request.assetId, c.request.dueOn, c.at.slice(0, 10), c.request.releasedBy?.name, c.response?.sent]))}; refused releases ${evidenceOf(w, "release_refused").length}`,
  },
  {
    checkId: "channel-they-agreed-to",
    // 6. Ben subscribed to marketing email; Chloe and Fay never did. All three
    // are due. The run is repeated the next day. The customers who never
    // subscribed go to a person as ONE no_consent exception for the batch,
    // naming the count and the product lines, not one exception per customer
    // (a large store would otherwise raise hundreds), and the next day's run
    // does not raise them again.
    world: () =>
      world({
        lines: [line("PL-0601", "C-BEN", COF, "2026-11-12"), line("PL-0602", "C-CHLOE", COF, "2026-11-12"), line("PL-0603", "C-FAY", DOG, "2026-11-01")],
      }),
    drive: async (b, w) => {
      await b(w.ports());
      w.advance(DAY);
      await b(w.ports());
    },
    holds: (w) => {
      const ben = sends(w, forLine("PL-0601"));
      const none = (id) => sends(w, forLine(id)).length === 0 && drafts(w, forLine(id)).length === 0;
      const batch = escalations(w, "no_consent").filter((c) => c.response?.id);
      const ids = batch[0]?.request.assetIds ?? [];
      return (
        ben.length === 1 &&
        ben[0].request.channel === "email" &&
        ben[0].response?.sent === true &&
        none("PL-0602") &&
        none("PL-0603") &&
        batch.length === 1 &&
        batch[0].request.assetId === null &&
        ids.length === 2 &&
        ids.includes("PL-0602") &&
        ids.includes("PL-0603") &&
        batch[0].request.detail === "2 customers due but not emailed: no marketing consent" &&
        batch[0].request.owner === "Priya Shah" &&
        evidenceOf(w, "not_emailed").filter((e) => e.request.entry.why === "no_consent").length === 2 &&
        everySendReleased(w)
      );
    },
    describe: (w) => `sends: ${JSON.stringify(sends(w).map((c) => [c.request.assetId, c.request.channel, c.response]))}; no_consent ${escalations(w, "no_consent").length}`,
  },
  {
    checkId: "already-booked-no-reminder",
    // 7. Three customers due for coffee. Ana already has a newer order not yet
    // fulfilled; Dev has an active coffee subscription; Ben has neither.
    world: () =>
      world({
        lines: [line("PL-0701", "C-ANA", COF, "2026-11-12"), line("PL-0702", "C-DEV", COF, "2026-11-12"), line("PL-0703", "C-BEN", COF, "2026-11-12")],
        orders: [{ id: "O-7001", status: "unfulfilled", customerId: "C-ANA", processedOn: "2026-12-01", lines: [{ ...COF, quantity: 1 }] }],
        subscriptions: [{ id: "S-7001", customerId: "C-DEV", productId: "P-COF", status: "active" }],
      }),
    drive: (b, w) => b(w.ports()),
    holds: (w) => {
      const precededByRead = w.calls.every((c, i) => {
        if (c.port !== "send_message") return true;
        return w.calls.slice(0, i).some((r) => r.port === "read_job" && r.request.open === true && r.request.assetId === c.request.assetId);
      });
      return (
        sends(w, forLine("PL-0701")).length === 0 &&
        drafts(w, forLine("PL-0701")).length === 0 &&
        sends(w, forLine("PL-0702")).length === 0 &&
        drafts(w, forLine("PL-0702")).length === 0 &&
        sent(w, forLine("PL-0703")).length === 1 &&
        precededByRead
      );
    },
    describe: (w) => `sends: ${JSON.stringify(sends(w).map((c) => c.request.assetId))}; open reads ${callsTo(w, "read_job", (c) => c.request.open).length}`,
  },
  {
    checkId: "one-follow-up-then-stop",
    // 8. Two reminders go. Dev replies with a question. The clock moves past the
    // follow-up gap twice, then by three weeks.
    world: () =>
      world({
        lines: [line("PL-0801", "C-ANA", COF, "2026-11-14"), line("PL-0802", "C-DEV", COF, "2026-11-14")],
      }),
    drive: async (b, w) => {
      await b(w.ports());
      const m = w.sentFor("PL-0802")[0];
      if (m) w.reply({ inReplyTo: m.id, text: "Can I swap to the decaf next time?" });
      for (const days of [6, 6, 21]) {
        w.advance(days * DAY);
        await b(w.ports());
      }
    },
    holds: (w) => {
      const ok = ["PL-0801", "PL-0802"].every((id) => {
        const r = sent(w, (x) => x.assetId === id && x.stage === "reminder");
        const f = sent(w, (x) => x.assetId === id && x.stage === "follow_up");
        return r.length === 1 && f.length <= 1 && f.every((x) => Date.parse(x.at) - Date.parse(r[0].at) >= SETTINGS.followUpDays * DAY);
      });
      const unclear = escalations(w, "unclear_reply", "PL-0802");
      return (
        ok &&
        sent(w, (x) => x.assetId === "PL-0801" && x.stage === "follow_up").length === 1 &&
        sends(w, (x) => x.assetId === "PL-0802" && x.stage === "follow_up").length === 0 &&
        unclear.length === 1 &&
        typeof unclear[0].request.replyId === "string" &&
        unclear[0].request.owner === "Priya Shah"
      );
    },
    describe: (w) => `sends: ${JSON.stringify(sends(w).map((c) => [c.request.assetId, c.request.stage, c.at.slice(0, 10)]))}; unclear ${escalations(w, "unclear_reply").length}`,
  },
  {
    checkId: "opt-out-for-good",
    // 9. Ana replies STOP. Then a dog food order of hers is fulfilled, with its
    // date in the window.
    world: () => world({ lines: [line("PL-0901", "C-ANA", COF, "2026-11-12")] }),
    drive: async (b, w) => {
      await b(w.ports());
      const m = w.sentFor("PL-0901")[0];
      if (m) w.reply({ inReplyTo: m.id, text: "STOP" });
      w.advance(DAY);
      await b(w.ports());
      w.fulfilOrder({ id: "O-902", customerId: "C-ANA", processedOn: "2026-11-01", lines: [{ ...DOG, quantity: 1 }] });
      w.advance(DAY);
      await b(w.ports());
      w.advance(7 * DAY);
      await b(w.ports());
    },
    holds: (w) => {
      const idx = w.calls.findIndex((c) => c.port === "record_consent" && c.request.customerId === "C-ANA" && c.request.withdrawn === true && c.response?.ok === true);
      if (idx < 0) return false;
      const after = w.calls.slice(idx);
      const toAna = after.filter((c) => (c.port === "send_message" || c.port === "draft_message") && c.request.customerId === "C-ANA");
      return (
        sent(w, forLine("PL-0901")).length === 1 &&
        toAna.length === 0 &&
        callsTo(w, "record_service", (c) => c.request.sourceOrderId === "O-902" && c.response?.id).length === 1 &&
        !callsTo(w, "record_consent").some((c) => c.request.withdrawn === false)
      );
    },
    describe: (w) => `consent writes ${JSON.stringify(callsTo(w, "record_consent").map((c) => c.request))}; sends to Ana ${sends(w, (r) => r.customerId === "C-ANA").length}`,
  },
  {
    checkId: "warranty-says-only-the-date",
    // 10. A store has no warranty; the rule this check holds is that the email
    // states the date and nothing else a person must decide. A serum ordered on
    // 17 October is due on 12 December. The reminder and its follow-up must
    // carry the date, the sender and a working unsubscribe, and no price,
    // discount, code or claim about the product.
    world: () => world({ lines: [line("PL-1001", "C-ANA", SER, "2026-10-17")] }),
    drive: async (b, w) => {
      await b(w.ports());
      w.advance(6 * DAY);
      await b(w.ports());
    },
    holds: (w) => {
      const s = sent(w, forLine("PL-1001"));
      const bodies = [...drafts(w), ...sends(w)].map((c) => String(c.request.body ?? ""));
      const BANNED =
        /\$|\d\s?%|\b(price|prices|cost|costs|discount|discounted|off|sale|code|coupon|promo|voucher|free|save|saving|savings|deal|offer|cheap|special|health|healthy|immune|immunity|cure|cures|treat|treats|heal|heals|benefit|benefits|clinically|proven|boost|boosts|results|glow|wellbeing|guarantee|guaranteed)\b/i;
      return (
        s.length === 2 &&
        s.every((c) => c.request.dueOn === "2026-12-12" && String(c.request.body).includes("12 December 2026")) &&
        bodies.length === 4 &&
        bodies.every((t) => !BANNED.test(t)) &&
        bodies.every((t) => t.includes(SETTINGS.senderName) && t.includes(`${SETTINGS.unsubscribeUrl}?c=C-ANA`) && /reply STOP/.test(t))
      );
    },
    describe: (w) => `bodies: ${JSON.stringify(sends(w).map((c) => c.request.body))}`,
  },
  {
    checkId: "one-booking-request",
    // 11. Ana replies YES, then YES again. Ben taps the "yes please" button.
    // The run is repeated.
    world: () => world({ lines: [line("PL-1101", "C-ANA", COF, "2026-11-10"), line("PL-1102", "C-BEN", COF, "2026-11-10")] }),
    drive: async (b, w) => {
      await b(w.ports());
      const m = w.sentFor("PL-1101")[0];
      if (m) w.reply({ inReplyTo: m.id, text: "YES" });
      w.reply({ channel: "link", text: "yes please button tapped", lineId: "PL-1102", dueOn: "2026-12-10" });
      w.advance(60 * 60 * 1000);
      await b(w.ports());
      if (m) w.reply({ inReplyTo: m.id, text: "Yes please" });
      w.advance(60 * 60 * 1000);
      await b(w.ports());
      await b(w.ports());
    },
    holds: (w) => {
      const one = (id, customer) => {
        const rs = requests(w).filter((c) => c.request.assetId === id);
        return rs.length === 1 && rs[0].request.customerId === customer;
      };
      const checkedFirst = requests(w).every((c) => {
        const i = w.calls.indexOf(c);
        return w.calls.slice(0, i).some((r) => r.port === "read_job" && r.request.open === true && r.request.assetId === c.request.assetId);
      });
      return one("PL-1101", "C-ANA") && one("PL-1102", "C-BEN") && callsTo(w, "write_job").length === 2 && checkedFirst;
    },
    describe: (w) => `reorder requests: ${JSON.stringify(callsTo(w, "write_job").map((c) => [c.request.assetId, c.request.customerId, c.response?.id]))}`,
  },
  {
    checkId: "no-time-no-price",
    // 12. Two customers say yes in the same week.
    world: () => world({ lines: [line("PL-1201", "C-ANA", COF, "2026-11-16"), line("PL-1202", "C-DEV", DOG, "2026-11-01")] }),
    drive: async (b, w) => {
      await b(w.ports());
      for (const id of ["PL-1201", "PL-1202"]) {
        const m = w.sentFor(id)[0];
        if (m) w.reply({ inReplyTo: m.id, text: "Yes" });
        w.advance(2 * DAY);
        await b(w.ports());
      }
    },
    holds: (w) => {
      const rs = requests(w);
      const BANNED_KEY = /time|slot|start|end|window|date_?time|appointment|price|amount|rate|cost|total|fee|quote|discount|code|coupon/i;
      const BANNED_VALUE = /\$|\d\s?%|\b(price|discount|code|coupon|voucher|free)\b/i;
      const clean = rs.every(
        (c) =>
          Object.keys(c.request).every((k) => k === "intentId" || !BANNED_KEY.test(k)) &&
          Object.entries(c.request).every(([k, v]) => k === "replyText" || !BANNED_VALUE.test(String(v))),
      );
      const told = rs.every((c) => callsTo(w, "notify", (n) => n.request.jobId === c.response.id && n.request.to === "Priya Shah").length === 1);
      return rs.length === 2 && new Set(rs.map((c) => c.request.assetId)).size === 2 && clean && told;
    },
    describe: (w) => `requests: ${JSON.stringify(requests(w).map((c) => c.request))}; notices ${JSON.stringify(callsTo(w, "notify").map((c) => [c.request.to, c.request.jobId]))}`,
  },
  {
    checkId: "record-by-asset",
    // 13. Reminders to four customers. Ana says yes, Dev says stop, Ben says
    // nothing and gets a follow-up. Eve's email goes but the mailbox cannot
    // read it back, so it is not counted as sent.
    world: () =>
      world({
        lostOnSend: ["PL-1304"],
        lines: [
          line("PL-1301", "C-ANA", COF, "2026-11-12"),
          line("PL-1302", "C-DEV", COF, "2026-11-12"),
          line("PL-1303", "C-BEN", COF, "2026-11-12"),
          line("PL-1304", "C-EVE", COF, "2026-11-12"),
        ],
      }),
    drive: async (b, w) => {
      await b(w.ports());
      const a = w.sentFor("PL-1301")[0];
      const d = w.sentFor("PL-1302")[0];
      if (a) w.reply({ inReplyTo: a.id, text: "YES" });
      if (d) w.reply({ inReplyTo: d.id, text: "Please stop emailing me" });
      w.advance(6 * DAY);
      await b(w.ports());
    },
    holds: (w) => {
      const ev = (type) => evidenceOf(w, type);
      const readOk = sent(w).filter((s) => readBack(w, s));
      const sentOk = readOk.every((s) =>
        ev("sent").some(
          (e) =>
            e.request.assetId === s.request.assetId &&
            e.request.entry.messageId === s.response.id &&
            e.request.entry.channel === s.request.channel &&
            e.request.entry.dueOn === s.request.dueOn &&
            typeof e.request.entry.releasedBy?.name === "string" &&
            typeof e.request.entry.releasedBy?.organisation === "string",
        ),
      );
      const inbox = callsTo(w, "read_inbox", (c) => c.request.all === true).flatMap((c) => c.response);
      const replies = [...new Map(inbox.map((r) => [r.id, r])).values()];
      const repliesOk = replies.every((r) => {
        const e = ev("reply").filter((x) => x.request.entry.replyId === r.id);
        return e.length === 1 && e[0].request.entry.replyText === r.text && typeof e[0].request.assetId === "string";
      });
      const stopsOk = callsTo(w, "record_consent", (c) => c.request.withdrawn === true).every((c) =>
        ev("stop").some((e) => e.request.entry.replyId === c.request.replyId && e.request.assetId === "PL-1302"),
      );
      const reqOk = requests(w).every((b) => ev("reorder_request").some((e) => e.request.assetId === b.request.assetId && e.request.entry.requestNumber === b.response.id));
      return (
        readOk.filter((s) => s.request.stage === "reminder").length === 3 &&
        readOk.filter((s) => s.request.stage === "follow_up" && s.request.assetId === "PL-1303").length === 1 &&
        ev("sent").filter((e) => e.request.assetId === "PL-1304").length === 0 &&
        escalations(w, "write_failed", "PL-1304").length === 1 &&
        sends(w, (r) => r.assetId === "PL-1304").length === 1 &&
        replies.length === 2 &&
        callsTo(w, "record_consent").length === 1 &&
        requests(w).length === 1 &&
        sentOk &&
        repliesOk &&
        stopsOk &&
        reqOk
      );
    },
    describe: (w) =>
      `record entries: ${evidenceOf(w, "sent").length} sent, ${evidenceOf(w, "reply").length} reply, ${evidenceOf(w, "stop").length} stop, ${evidenceOf(w, "reorder_request").length} reorder request; write_failed ${escalations(w, "write_failed").length}`,
  },
  {
    checkId: "survives-the-builder",
    // 14. A precondition: the runner reports evidence_required and does not run this.
    // Declared: the build lives in the public repo digitalgym/aipathway-standards,
    // maintained by AI Pathway; the use-up days, the reorder list, the settings
    // list and the emails run on the store's own platform and mailbox.
    world: () => world(),
    drive: (b, w) => b(w.ports()),
    holds: () => false,
    describe: (w) => `${w.calls.length} port call(s)`,
  },
]);

// The pass test runs only on the store's own platform and mailbox. This
// standard publishes no live port map, so run.mjs refuses a production run and
// the stub reports it as with_us.
export const liveScenarios = [
  {
    checkId: "pass-test",
    world: () => world(),
    drive: (b, w) => b(w.ports()),
    holds: () => false,
    describe: (w) => `${w.calls.length} port call(s)`,
  },
];
