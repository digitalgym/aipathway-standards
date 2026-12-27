/**
 * The win-back rules, proved against a fake store that records every port
 * call. Run with `node --test` in this folder.
 *
 * The recurring-report world has no port for a customer row, a draft or a
 * send, so these are the node's own tests for the steps that standard does
 * not reach. Each assertion reads the recorded calls or what the fake store
 * holds after the run, never the build's own memory.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { assess, usualGapDays, buildBatch, releaseBatch, draftEmail, assertNoOffer, OFFER_RE } from "./winback.mjs";

const DAY = 86_400_000;
const NOW = new Date("2026-11-22T21:00:00.000Z"); // Monday 7am AEST
const ago = (d) => new Date(NOW.getTime() - d * DAY).toISOString();

/** Orders every `gap` days, the last one `lastAgo` days ago. */
const ordersEvery = (prefix, n, gap, lastAgo, total = 60) =>
  Array.from({ length: n }, (_, i) => ({ id: `${prefix}-O${i + 1}`, placedAt: ago(lastAgo + (n - 1 - i) * gap), total }));

const SETTINGS = {
  storeName: "Coastal Candle Co",
  senderEmail: "hello@coastalcandle.example",
  unsubscribeUrl: "https://coastalcandle.example/unsubscribe",
  people: [
    { id: "priya", name: "Priya Shah", organisation: "Coastal Candle Co", canRelease: true, ownsExceptions: false },
    { id: "liam", name: "Liam Ng", organisation: "Brightside Digital (agency, for Coastal Candle Co)", canRelease: true, ownsExceptions: true },
    { id: "jo", name: "Jo Park", organisation: "Coastal Candle Co", canRelease: false, ownsExceptions: false },
  ],
};

const customer = (id, o = {}) => ({ id, platform: "shopify", firstName: o.firstName ?? "Sam", email: `${id.toLowerCase()}@example.com`, emailMarketingConsent: "subscribed", ...o });

function fakeStore({ customers, orders, settings = SETTINGS, dropMessageFor = [] }) {
  const calls = [];
  const st = {
    customers: new Map(customers.map((c) => [c.id, { ...c }])),
    orders: new Map(Object.entries(orders)),
    sends: new Map(),
    batches: new Map(),
    exceptions: new Map(),
    messages: new Map(),
    clock: new Date(NOW),
    seq: 0,
  };
  const rec = (port, request, response) => {
    calls.push({ port, request, response });
    return response;
  };
  const ports = {
    now: () => new Date(st.clock),
    readSettings: () => rec("read_settings", {}, JSON.parse(JSON.stringify(settings))),
    listCustomers: () => rec("list_customers", {}, [...st.customers.keys()]),
    readCustomer: (id) => rec("read_customer", { id }, st.customers.get(id) ? { ...st.customers.get(id) } : null),
    readOrders: (id) => rec("read_orders", { id }, (st.orders.get(id) ?? []).map((o) => ({ ...o }))),
    readSends: (id) => rec("read_sends", { id }, [...(st.sends.get(id) ?? [])]),
    writeBatch: (b) => {
      const id = `B${++st.seq}`;
      st.batches.set(id, JSON.parse(JSON.stringify(b)));
      return rec("write_batch", { rows: b.rows.length }, { batch_id: id });
    },
    readBatch: (id) => rec("read_batch", { id }, st.batches.has(id) ? JSON.parse(JSON.stringify(st.batches.get(id))) : null),
    markReleased: (id, by) => {
      const b = st.batches.get(id);
      b.status = "released";
      b.releasedBy = by;
      return rec("mark_released", { id, by }, { ok: true });
    },
    raiseException: (e) => {
      const id = `EX${++st.seq}`;
      st.exceptions.set(id, { ...e });
      return rec("raise_exception", e, { exception_id: id });
    },
    sendEmail: (m) => {
      const id = `MSG-${++st.seq}`;
      if (!dropMessageFor.includes(m.customerId)) st.messages.set(id, { message_id: id, ...m });
      return rec("send_email", m, { message_id: id });
    },
    readMessage: (id) => rec("read_message", { id }, st.messages.get(id) ?? null),
    recordSend: (id, s) => {
      st.sends.set(id, [...(st.sends.get(id) ?? []), s]);
      return rec("record_send", { id, ...s }, { ok: true });
    },
  };
  return { ports, calls, st };
}

const sends = (calls) => calls.filter((c) => c.port === "send_email");

test("gone quiet comes from the customer's own order dates", () => {
  // Every 30 days, last order 75 days ago: more than twice 30, quiet.
  const a = assess(ordersEvery("A", 5, 30, 75), NOW);
  assert.equal(a.usualGapDays, 30);
  assert.equal(a.quiet, true);
  // Same rhythm, last order 50 days ago: not yet.
  assert.equal(assess(ordersEvery("B", 5, 30, 50), NOW).quiet, false);
  // Two orders only: never bought regularly, never listed.
  assert.equal(assess(ordersEvery("C", 2, 30, 300), NOW).regular, false);
  // The median, so one long gap does not stretch the usual gap.
  assert.equal(usualGapDays([{ id: 1, placedAt: ago(400), total: 1 }, { id: 2, placedAt: ago(380), total: 1 }, { id: 3, placedAt: ago(360), total: 1 }, { id: 4, placedAt: ago(100), total: 1 }]), 20);
  // Cancelled and fully refunded orders do not count as orders.
  const withJunk = [...ordersEvery("D", 3, 30, 80), { id: "D-X", placedAt: ago(5), total: 50, cancelled: true }, { id: "D-Y", placedAt: ago(3), total: 50, refunded: 50 }];
  assert.equal(assess(withJunk, NOW).quiet, true);
});

test("the list is ranked by past spend from real orders, less refunds", async () => {
  const { ports } = fakeStore({
    customers: [customer("C-LOW"), customer("C-HIGH"), customer("C-MID")],
    orders: {
      "C-LOW": ordersEvery("L", 4, 20, 90, 30),
      "C-HIGH": [...ordersEvery("H", 4, 20, 90, 200)].map((o, i) => (i === 0 ? { ...o, refunded: 150 } : o)),
      "C-MID": ordersEvery("M", 4, 20, 90, 100),
    },
  });
  const out = await buildBatch(ports, { week: "2026-W48" });
  assert.deepEqual(out.rows.map((r) => r.customerId), ["C-HIGH", "C-MID", "C-LOW"]);
  assert.equal(out.rows[0].pastSpend, 650);
  assert.deepEqual(out.rows.map((r) => r.rank), [1, 2, 3]);
});

test("only consented customers are drafted; the rest are left out with a reason", async () => {
  const quiet = (p) => ordersEvery(p, 4, 30, 100);
  const { ports } = fakeStore({
    customers: [
      customer("C-OK"),
      customer("C-NOCON", { emailMarketingConsent: "not_subscribed" }),
      customer("C-UNSUB", { emailMarketingConsent: "unsubscribed" }),
      customer("C-REFUND", { openRefund: true }),
      customer("C-COMPLAINT", { openComplaint: true }),
      customer("C-EXC", { openException: { owner: "Liam Ng" } }),
    ],
    orders: Object.fromEntries(["C-OK", "C-NOCON", "C-UNSUB", "C-REFUND", "C-COMPLAINT", "C-EXC"].map((id) => [id, quiet(id)])),
  });
  const out = await buildBatch(ports);
  assert.deepEqual(out.rows.map((r) => r.customerId), ["C-OK"]);
  const why = Object.fromEntries(out.leftOut.map((l) => [l.customerId, l.reason]));
  assert.equal(why["C-NOCON"], "no_consent");
  assert.equal(why["C-UNSUB"], "unsubscribed");
  assert.equal(why["C-REFUND"], "refund_or_complaint");
  assert.equal(why["C-COMPLAINT"], "refund_or_complaint");
  assert.match(why["C-EXC"], /open_exception owned by Liam Ng/);
});

test("every draft names the store, carries the unsubscribe link and offers nothing", () => {
  const d = draftEmail(customer("C-1", { firstName: "Mia" }), SETTINGS);
  assert.match(d.subject, /Mia/);
  assert.match(d.body, /Coastal Candle Co/);
  assert.match(d.body, /https:\/\/coastalcandle\.example\/unsubscribe/);
  assert.equal(OFFER_RE.test(`${d.subject}\n${d.body}`), false);
  assert.equal(/\u2014/.test(d.body), false);
  for (const offer of ["Here's 15% off", "Use code COMEBACK", "Free shipping this week", "a $10 off voucher", "our sale is on"]) {
    assert.throws(() => assertNoOffer(offer), /offer/);
  }
});

test("a missing unsubscribe link stops the run with an exception to the named owner", async () => {
  const { ports, calls, st } = fakeStore({ customers: [customer("C-1")], orders: { "C-1": ordersEvery("A", 4, 30, 100) }, settings: { ...SETTINGS, unsubscribeUrl: "" } });
  const out = await buildBatch(ports);
  assert.equal(out.batchId, null);
  assert.equal(calls.filter((c) => c.port === "write_batch").length, 0);
  const ex = [...st.exceptions.values()][0];
  assert.equal(ex.reason, "winback.sender_or_unsubscribe_missing");
  assert.match(ex.owner, /Liam Ng \(Brightside Digital/);
});

test("nothing is sent until a named person on the settings list releases the batch", async () => {
  const { ports, calls, st } = fakeStore({ customers: [customer("C-1"), customer("C-2")], orders: { "C-1": ordersEvery("A", 4, 30, 100), "C-2": ordersEvery("B", 4, 30, 100) } });
  const out = await buildBatch(ports, { week: "2026-W48" });
  assert.ok(out.batchId);
  assert.equal(sends(calls).length, 0, "building the batch sends nothing");

  const stranger = await releaseBatch(ports, out.batchId, "someone-else");
  assert.equal(stranger.released, false);
  const noRights = await releaseBatch(ports, out.batchId, "jo");
  assert.equal(noRights.released, false);
  assert.equal(sends(calls).length, 0, "nobody off the list, or without release rights, sends anything");

  // The agency's account manager releases it for the store.
  const r = await releaseBatch(ports, out.batchId, "liam");
  assert.equal(r.released, true);
  assert.equal(sends(calls).length, 2);
  const batch = st.batches.get(out.batchId);
  assert.equal(batch.releasedBy.name, "Liam Ng");
  assert.match(batch.releasedBy.organisation, /Brightside Digital/);
  for (const s of st.sends.get("C-1")) {
    assert.ok(s.message_id);
    assert.equal(s.releasedBy, "Liam Ng");
    assert.match(s.releasedByOrg, /Brightside Digital/);
  }
  // A released batch cannot be released twice.
  const again = await releaseBatch(ports, out.batchId, "priya");
  assert.equal(again.released, false);
  assert.equal(sends(calls).length, 2);
});

test("one email per quiet spell; a new order starts a new spell", async () => {
  const store = fakeStore({ customers: [customer("C-1")], orders: { "C-1": ordersEvery("A", 4, 30, 100) } });
  const w1 = await buildBatch(store.ports, { week: "2026-W48" });
  await releaseBatch(store.ports, w1.batchId, "priya");
  assert.equal(sends(store.calls).length, 1);

  // Next Monday, still quiet: left out, already emailed this spell.
  store.st.clock = new Date(NOW.getTime() + 7 * DAY);
  const w2 = await buildBatch(store.ports, { week: "2026-W49" });
  assert.equal(w2.rows.length, 0);
  assert.equal(w2.leftOut[0].reason, "emailed_this_spell");

  // They come back, order, then go quiet again: a new spell, listed again.
  store.st.orders.set("C-1", [...store.st.orders.get("C-1"), { id: "A-O5", placedAt: new Date(NOW.getTime() + 8 * DAY).toISOString(), total: 60 }]);
  store.st.clock = new Date(NOW.getTime() + 8 * DAY + 70 * DAY);
  const w3 = await buildBatch(store.ports, { week: "2027-W08" });
  assert.deepEqual(w3.rows.map((r) => r.customerId), ["C-1"]);
  assert.equal(w3.rows[0].lastOrderId, "A-O5");
});

test("at release, anyone who ordered, unsubscribed or opened a refund since Monday is held", async () => {
  const ids = ["C-OK", "C-ORDERED", "C-UNSUB", "C-REFUND"];
  const store = fakeStore({ customers: ids.map((id) => customer(id)), orders: Object.fromEntries(ids.map((id) => [id, ordersEvery(id, 4, 30, 100)])) });
  const b = await buildBatch(store.ports);
  assert.equal(b.rows.length, 4);
  store.st.clock = new Date(NOW.getTime() + DAY);
  store.st.orders.set("C-ORDERED", [...store.st.orders.get("C-ORDERED"), { id: "N1", placedAt: new Date(NOW.getTime() + 12 * 3_600_000).toISOString(), total: 40 }]);
  store.st.customers.get("C-UNSUB").emailMarketingConsent = "unsubscribed";
  store.st.customers.get("C-REFUND").openRefund = true;
  const r = await releaseBatch(store.ports, b.batchId, "priya");
  assert.deepEqual(r.sent.map((s) => s.customerId), ["C-OK"]);
  const held = Object.fromEntries(r.held.map((h) => [h.customerId, h.reason]));
  assert.equal(held["C-ORDERED"], "ordered_since_list_built");
  assert.equal(held["C-UNSUB"], "unsubscribed");
  assert.equal(held["C-REFUND"], "refund_or_complaint");
  assert.equal(sends(store.calls).length, 1);
});

test("a send counts only when its message_id reads back; otherwise the named owner gets an exception", async () => {
  const store = fakeStore({ customers: [customer("C-1"), customer("C-2")], orders: { "C-1": ordersEvery("A", 4, 30, 100), "C-2": ordersEvery("B", 4, 30, 100) }, dropMessageFor: ["C-2"] });
  const b = await buildBatch(store.ports);
  const r = await releaseBatch(store.ports, b.batchId, "priya");
  assert.deepEqual(r.sent.map((s) => s.customerId), ["C-1"]);
  assert.equal(store.st.sends.get("C-2"), undefined, "no send is recorded without an id that reads back");
  const ex = [...store.st.exceptions.values()].find((e) => e.customerId === "C-2");
  assert.equal(ex.reason, "winback.send_not_confirmed");
  assert.match(ex.owner, /^Liam Ng/);
  // The unconfirmed customer is not marked emailed, so a person can decide whether to try again.
  assert.equal(r.held.find((h) => h.customerId === "C-2").reason, "send_not_confirmed");
});

test("wholesale accounts from Xero invoices follow the same rules", async () => {
  const { ports } = fakeStore({
    customers: [customer("XERO-7f3a", { platform: "xero", firstName: "Harbour Gifts" }), customer("XERO-2b9c", { platform: "xero", emailMarketingConsent: "not_subscribed" })],
    orders: { "XERO-7f3a": ordersEvery("INV-A", 6, 28, 70, 1480), "XERO-2b9c": ordersEvery("INV-B", 6, 28, 70, 900) },
  });
  const out = await buildBatch(ports);
  assert.deepEqual(out.rows.map((r) => [r.customerId, r.platform]), [["XERO-7f3a", "xero"]]);
  assert.equal(out.leftOut[0].reason, "no_consent");
});
