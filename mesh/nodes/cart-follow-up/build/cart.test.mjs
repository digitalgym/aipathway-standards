/**
 * The store's own rules, beyond the standard's checks: node --test cart.test.mjs
 *
 * Each test drives the real build against the standard's FollowUpWorld and the
 * store stub, and judges what the store recorded: drafts, releases, sends,
 * message ids and exceptions.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { FollowUpWorld } from "@aipathway/conformance";
import { build, cartEmail, breaksTheRules, batchFor } from "./build.mjs";
import { makeStore } from "./store-stub.mjs";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const START = Date.parse("2026-09-26T00:00:00.000Z");
const JESS = { name: "Jess Moreau", org: "Saltbush Linen" };
const PRIYA = { name: "Priya Nair", org: "Northside Digital" };

function setup({ items, consent = {}, cadence = { maxTouches: 2, spacingHours: 48, channels: ["email"] }, builtInEmailOn = false } = {}) {
  items ??= [{ id: "A1", owedBy: "c1", value: 300 }];
  const world = new FollowUpWorld({
    items: items.map((i) => ({
      id: i.id,
      kind: "quote_decision",
      recordRef: `checkout:${i.id}`,
      owedBy: i.owedBy,
      valueAtRisk: i.value,
      openedAt: new Date(START - HOUR).toISOString(),
      due: new Date(START + DAY).toISOString(),
      status: "open",
    })),
    contacts: items.map((i) => ({ id: i.owedBy, name: i.owedBy })),
    consents: items.filter((i) => (consent[i.owedBy] ?? "subscribed") === "subscribed").map((i) => ({ contactId: i.owedBy, channel: "email" })),
    cadences: [{ kind: "quote_decision", escalateTo: "Priya Nair (Northside Digital)", ...cadence }],
  });
  const store = makeStore({
    now: () => world.ports().now(),
    builtInEmailOn,
    consent: Object.fromEntries(items.map((i) => [i.owedBy, consent[i.owedBy] ?? "subscribed"])),
    checkouts: items.map((i) => ({ id: i.id, customer_id: i.owedBy, first_name: "Sam", item_count: 1, recovery_url: `https://saltbushlinen.example.com.au/checkouts/${i.id}/recover` })),
  });
  const run = () => build(world.ports(), store);
  return { world, store, run, batch: () => batchFor(world.ports().now()) };
}

test("the store's own abandoned checkout email is on: nothing is drafted, one exception is raised and reads back", async () => {
  const { world, store, run } = setup({ builtInEmailOn: true });
  await run();
  world.advance(DAY);
  await run();
  assert.equal(world.touches.length, 0);
  assert.equal(store.test.drafts.length, 0);
  const ex = store.test.exceptions.filter((e) => e.kind === "cart.store_email_also_on");
  assert.equal(ex.length, 1, "raised once, and the open exception holds the next run");
  assert.equal(ex[0].exception_owner, "Priya Nair (Northside Digital)");
  // The owner turns the store's email off and closes the exception: the chase resumes.
  store.test.setBuiltInEmail(false);
  store.test.closeException(ex[0].exception_id);
  await run();
  assert.equal(world.touches.length, 1);
});

test("nothing is sent until a named person on the settings list releases the batch; the release records name and organisation", async () => {
  const { world, store, run, batch } = setup();
  await run();
  assert.equal(store.test.drafts.length, 1);
  assert.equal(store.test.sent.length, 0, "a draft is not a send");
  store.test.release(batch(), PRIYA);
  world.advance(HOUR);
  await run();
  assert.equal(store.test.sent.length, 1);
  const d = store.test.drafts[0];
  assert.equal(d.status, "sent");
  assert.deepEqual(d.released_by, PRIYA, "the agency person who released it, by name and organisation");
  assert.equal(d.message_id, store.test.sent[0].message_id);
  assert.equal(store.test.sent[0].body, d.body, "exactly the words in the batch");
});

test("a release by someone not on the settings list sends nothing and is raised", async () => {
  const { world, store, run, batch } = setup();
  await run();
  store.test.release(batch(), { name: "Random Contractor", org: "Somewhere Else" });
  world.advance(HOUR);
  await run();
  assert.equal(store.test.sent.length, 0);
  assert.equal(store.test.exceptions.filter((e) => e.kind === "cart.release_not_named").length, 1);
});

test("a send with no message_id back is not a send: it is raised against the checkout", async () => {
  const { world, store, run, batch } = setup();
  await run();
  store.test.failSends(true);
  store.test.release(batch(), JESS);
  world.advance(HOUR);
  await run();
  assert.equal(store.test.sent.length, 0);
  assert.equal(store.test.drafts[0].status, "waiting");
  const ex = store.test.exceptions.filter((e) => e.kind === "cart.send_failed");
  assert.equal(ex.length, 1);
  assert.equal(ex[0].record_ref, "checkout:A1");
});

test("an order from the same customer by another route stops the chase and cancels a released draft", async () => {
  const { world, store, run, batch } = setup();
  await run();
  store.test.order({ order_id: "2001", checkout_id: "some-other-checkout", customer_id: "c1" });
  store.test.release(batch(), JESS);
  world.advance(HOUR);
  await run();
  assert.equal(store.test.sent.length, 0, "nothing goes after the order");
  assert.equal(store.test.drafts[0].status, "cancelled");
  assert.equal(world.arrivalFor("A1")?.evidenceRef, "order:2001");
  world.advance(3 * DAY);
  await run();
  assert.equal(world.touchesFor("A1").length, 1);
});

test("an unsubscribe between the draft and the release: the draft is not sent, the chase ends and goes to a person", async () => {
  const { world, store, run, batch } = setup();
  await run();
  store.test.unsubscribe("c1");
  store.test.release(batch(), JESS);
  world.advance(HOUR);
  await run();
  assert.equal(store.test.sent.length, 0);
  assert.equal(store.test.drafts[0].status, "cancelled");
  assert.equal(world.outcomesFor("A1")[0]?.value, "unsubscribed");
  assert.equal(world.escalationsFor("A1").length, 1);
  world.advance(3 * DAY);
  await run();
  assert.equal(world.touchesFor("A1").length, 1);
});

test("no email marketing consent: never contacted, not even once", async () => {
  const { world, store, run } = setup({ consent: { c1: "not_subscribed" } });
  for (let i = 0; i < 4; i++) {
    await run();
    world.advance(2 * DAY);
  }
  assert.equal(world.touches.length, 0);
  assert.equal(store.test.drafts.length, 0);
});

test("one email and one reminder, even when the written schedule allows five", async () => {
  const { world, run } = setup({ cadence: { maxTouches: 5, spacingHours: 48, channels: ["email"] } });
  for (let i = 0; i < 6; i++) {
    await run();
    world.advance(2 * DAY);
  }
  assert.equal(world.touchesFor("A1").length, 2);
  assert.equal(world.escalationsFor("A1").length, 1);
});

test("a question from the customer holds the checkout with a person until they answer", async () => {
  const { world, store, run } = setup();
  await run();
  world.advance(DAY);
  store.test.reply("A1", "Does the quilt cover come in king size?");
  world.advance(DAY);
  await run();
  world.advance(2 * DAY);
  await run();
  assert.equal(world.touchesFor("A1").length, 1);
  assert.equal(store.test.exceptions.filter((e) => e.kind === "cart.customer_replied").length, 1);
});

test("every email names the store, its address and an unsubscribe link, and offers nothing", () => {
  const settings = makeStore().settings();
  const checkout = { first_name: "Sam", item_count: 3, recovery_url: "https://saltbushlinen.example.com.au/checkouts/x/recover" };
  for (const n of [1, 2]) {
    const body = cartEmail(checkout, settings, n);
    assert.equal(breaksTheRules(body, settings), null, body);
    assert.ok(!/—/.test(body), "no em dashes");
  }
  assert.match(breaksTheRules("Use code SAVE10 for 10% off", settings), /discount/);
  assert.match(breaksTheRules("Free shipping if you finish today", settings), /discount/);
  assert.match(breaksTheRules(`Hi from ${settings.store_name} ${settings.postal_address}`, settings), /unsubscribe/);
});
