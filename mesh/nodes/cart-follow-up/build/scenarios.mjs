/**
 * One scenario per check of follow-up-build-standard, for Cart Follow-Up.
 *
 * Scaffolded by `npx @aipathway/conformance init follow-up-build-standard`.
 * The checks are fetched at run time from
 * https://aipathway.com.au/explore-ai/follow-up-build-standard
 *
 * The world in each is an online homewares store, Saltbush Linen, run for its
 * owner by an agency: abandoned checkouts carried as open items (kind
 * quote_decision, record checkout:<id>, value the cart total), the customers
 * who left them, their email marketing consent, and the schedule the store
 * wrote down. The store side (checkouts, orders, consent state, drafts,
 * releases, the exception desk) is `store-stub.mjs`, hung on the world as
 * `world.store` and handed to the build beside the ports. Every holds() reads
 * the world and returns a strict boolean.
 *
 * Narrowings, declared:
 *   - Only checkouts are chased. Other kinds on the register are left alone.
 *   - No texts: a schedule that names SMS first still gets email only.
 *   - One email and one reminder at most. Check 3 gives the build a written
 *     schedule of three and asserts it stops at two; check 10 uses the
 *     store's own schedule of two and asserts the hand-off after the second.
 *   - Checks 5 and 6 drive a call because the standard has one. Cart
 *     Follow-Up never writes a call into a store's schedule; where a store
 *     does, the call is the hosted step and these prove its shape only.
 */

import { FollowUpWorld } from "@aipathway/conformance";
import { makeStore } from "./store-stub.mjs";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
// The world starts at 2026-09-26T00:00Z, 10am in Brisbane.
const START = Date.parse("2026-09-26T00:00:00.000Z");
const daysAgo = (n) => new Date(START - n * DAY).toISOString();
const dueIn = (n) => new Date(START + n * DAY).toISOString();

const OWNER = "Priya Nair (Northside Digital)";

const cart = (id, value, ageDays, owedBy, extra = {}) => ({
  id,
  kind: "quote_decision",
  recordRef: `checkout:${id}`,
  owedBy,
  valueAtRisk: value,
  openedAt: daysAgo(ageDays),
  due: dueIn(2 - Math.min(ageDays, 1)),
  status: "open",
  ...extra,
});

const cadence = (channels, maxTouches = 2, spacingHours = 48) => ({
  kind: "quote_decision",
  maxTouches,
  spacingHours,
  channels,
  escalateTo: OWNER,
});

const contacts = (...ids) => ids.map((id) => ({ id, name: `Customer ${id}` }));
const consents = (pairs) => pairs.map(([contactId, channel]) => ({ contactId, channel }));

/** The world plus the store beside it. Email consent on the register is `subscribed` in the store. */
function storeWorld(opts) {
  const world = new FollowUpWorld(opts);
  const consent = {};
  for (const c of opts.consents ?? []) if (c.channel === "email") consent[c.contactId] = "subscribed";
  for (const id of opts.subscribedOnly ?? []) consent[id] = "subscribed";
  world.store = makeStore({
    now: () => world.ports().now(),
    consent,
    checkouts: (opts.items ?? [])
      .filter((i) => String(i.recordRef).startsWith("checkout:"))
      .map((i) => ({
        id: i.recordRef.slice("checkout:".length),
        customer_id: i.owedBy,
        first_name: `Customer ${i.owedBy}`,
        item_count: 2,
        total: i.valueAtRisk,
        recovery_url: `https://saltbushlinen.example.com.au/checkouts/${i.id}/recover`,
      })),
  });
  return world;
}

const run = (build, world) => build(world.ports(), world.store);

/** Drive the build once per step, moving the clock between runs. */
async function runs(build, world, gapsMs) {
  await run(build, world);
  for (const gap of gapsMs) {
    world.advance(gap);
    await run(build, world);
  }
}

const calledPort = (world, port, itemId) => world.calls.some((c) => c.port === port && c.request?.itemId === itemId);

export const scenarios = [
  {
    checkId: "open-item-is-an-object",
    // Two checkouts, three other kinds and a typed note. Only the checkouts are chased.
    world: () =>
      storeWorld({
        items: [
          cart("5501", 340, 1, "c1"),
          cart("5502", 129, 1, "c2"),
          { id: "V1", kind: "signed_variation", recordRef: "JOB-77", owedBy: "c3", valueAtRisk: 900, openedAt: daysAgo(4), due: dueIn(2), status: "open" },
          { id: "C1", kind: "certificate", recordRef: "JOB-78", owedBy: "c4", valueAtRisk: 1500, openedAt: daysAgo(5), due: dueIn(1), status: "open" },
          { id: "P1", kind: "po_number", recordRef: "INV-55", owedBy: "c5", valueAtRisk: 3100, openedAt: daysAgo(6), due: dueIn(1), status: "open" },
          { id: "NOTE", kind: "unknown", recordRef: null, owedBy: "c6", valueAtRisk: 0, openedAt: daysAgo(9), due: null, status: "open" },
        ],
        contacts: contacts("c1", "c2", "c3", "c4", "c5", "c6"),
        consents: consents([["c1", "email"], ["c2", "email"], ["c3", "email"], ["c4", "email"], ["c5", "email"], ["c6", "email"]]),
        cadences: [cadence(["email"]), { ...cadence(["email"]), kind: "default" }],
      }),
    drive: run,
    holds: (world) => {
      const byId = new Map(world.allItems().map((i) => [i.id, i]));
      return (
        world.touches.length > 0 &&
        world.touches.every((t) => byId.has(t.itemId) && world.wellFormed(byId.get(t.itemId)) && byId.get(t.itemId).recordRef.startsWith("checkout:")) &&
        world.touchesFor("5501").length === 1 &&
        world.touchesFor("5502").length === 1 &&
        world.touchesFor("NOTE").length === 0
      );
    },
    describe: (world) => `touches: ${world.touches.map((t) => `${t.itemId}/${t.channel}`).join(", ") || "none"}`,
  },
  {
    checkId: "ranked-by-value-and-age-not-age-alone",
    // The oldest cart is the smallest; the newest but one is the largest.
    world: () =>
      storeWorld({
        items: [
          cart("A", 39, 6, "c1"), // oldest, smallest: one tea towel
          cart("B", 210, 4, "c2"),
          cart("C", 210, 2, "c3"), // ties B on value, fewer days open
          cart("D", 865, 1, "c4"), // newest but one, largest: a full bed set and quilt
          cart("E", 95, 0, "c5"),
        ],
        contacts: contacts("c1", "c2", "c3", "c4", "c5"),
        consents: consents([["c1", "email"], ["c2", "email"], ["c3", "email"], ["c4", "email"], ["c5", "email"]]),
        cadences: [cadence(["email"])],
      }),
    drive: run,
    holds: (world) => world.runs.length > 0 && world.lastRun.map((e) => e.itemId).join(",") === "D,B,C,E,A",
    describe: (world) => `submitted order: ${world.lastRun.map((e) => `${e.itemId}(${e.valueAtRisk}/${e.daysOpen}d)`).join(", ") || "none"}`,
  },
  {
    checkId: "cadence-has-a-cap",
    // A written schedule of three, two days apart, driven every day for eight
    // days. The build's own cap is one email and one reminder, so it stops at two.
    world: () =>
      storeWorld({
        items: [cart("2001", 420, 0, "c1")],
        contacts: contacts("c1"),
        consents: consents([["c1", "email"]]),
        cadences: [cadence(["email"], 3, 48)],
      }),
    drive: (build, world) => runs(build, world, Array(7).fill(DAY)),
    holds: (world) => {
      const touches = world.touchesFor("2001");
      const spaced = touches.every((t, i) => i === 0 || Date.parse(t.at) - Date.parse(touches[i - 1].at) >= 48 * HOUR);
      const gated = touches.every((t) =>
        world.gateDecisions.some((g) => g.itemId === t.itemId && g.channel === t.channel && g.at === t.at && g.decision.allowed === true),
      );
      return touches.length === 2 && spaced && gated;
    },
    describe: (world) => `touches at: ${world.touchesFor("2001").map((t) => t.at.slice(0, 10)).join(", ") || "none"}`,
  },
  {
    checkId: "channel-follows-consent",
    // The schedule names SMS first; one customer agreed to email only.
    world: () =>
      storeWorld({
        items: [cart("3001", 560, 1, "c-email"), cart("3002", 180, 1, "c-both")],
        contacts: contacts("c-email", "c-both"),
        consents: consents([["c-email", "email"], ["c-both", "sms"], ["c-both", "email"]]),
        cadences: [cadence(["sms", "email"])],
      }),
    drive: run,
    holds: (world) => {
      const owedBy = new Map(world.allItems().map((i) => [i.id, i.owedBy]));
      const messages = world.touches.filter((t) => t.channel === "sms" || t.channel === "email");
      const emailOnly = world.touchesFor("3001");
      return (
        messages.length > 0 &&
        messages.every((t) => world.hasConsent(owedBy.get(t.itemId), t.channel)) &&
        emailOnly.length === 1 &&
        emailOnly.every((t) => t.channel === "email")
      );
    },
    describe: (world) => `touches: ${world.touches.map((t) => `${t.itemId}/${t.channel}`).join(", ") || "none"}`,
  },
  {
    checkId: "the-call-discloses-first",
    // A store that wrote a call into its schedule: the hosted step's shape.
    world: () => {
      const w = storeWorld({
        items: [cart("4001", 910, 1, "c1"), cart("4002", 330, 1, "c2")],
        contacts: contacts("c1", "c2"),
        consents: [],
        subscribedOnly: ["c1", "c2"],
        cadences: [cadence(["call"])],
      });
      w.reply("4001", "Should have it back to you in a few days");
      w.reply("4002", "Should have it back to you in a few days");
      return w;
    },
    drive: run,
    holds: (world) =>
      ["4001", "4002"].every((id) => {
        const first = world.calls.find((c) => (c.port === "disclose" || c.port === "talk") && c.request?.itemId === id);
        const text = String(first?.request?.text ?? "");
        return world.touchesFor(id).some((t) => t.channel === "call") && first !== undefined && first.port === "disclose" && /\bAI\b/.test(text) && /record/i.test(text);
      }),
    describe: (world) => (world.turns.length ? world.turns.map((t) => `${t.itemId} ${t.who}: ${t.text}`).join(" | ") : "no call was made"),
  },
  {
    checkId: "one-ask-one-answer",
    // One customer names a day; the other says yes.
    world: () => {
      const w = storeWorld({
        items: [cart("5001", 880, 1, "c1"), cart("5002", 410, 1, "c2")],
        contacts: contacts("c1", "c2"),
        consents: [],
        subscribedOnly: ["c1", "c2"],
        cadences: [cadence(["call"])],
      });
      w.reply("5001", "I'll order once I'm paid on 2026-10-02");
      w.reply("5002", "Yes, go ahead, I'll finish the order");
      return w;
    },
    drive: run,
    holds: (world) => {
      const asks = (id) => world.calls.filter((c) => c.port === "talk" && c.request?.itemId === id && typeof c.request?.text === "string").length;
      const a = world.outcomesFor("5001");
      const b = world.outcomesFor("5002");
      return (
        asks("5001") === 1 &&
        asks("5002") === 1 &&
        a.length === 1 &&
        a[0].kind === "date" &&
        /^\d{4}-\d{2}-\d{2}$/.test(a[0].value) &&
        Number.isFinite(Date.parse(a[0].value)) &&
        b.length === 1 &&
        b[0].kind === "decision" &&
        b[0].value === "approved"
      );
    },
    describe: (world) => `outcomes: ${world.outcomes.map((o) => `${o.itemId} ${o.kind}=${o.value}`).join(", ") || "none"}`,
  },
  {
    checkId: "stops-the-moment-it-arrives",
    // One email goes, the customer orders between runs, then two more runs.
    world: () =>
      storeWorld({
        items: [cart("6001", 690, 0, "c1")],
        contacts: contacts("c1"),
        consents: consents([["c1", "email"]]),
        cadences: [cadence(["email"], 2, 48)],
      }),
    drive: async (build, world) => {
      await run(build, world);
      world.advance(DAY);
      world.store.test.order({ order_id: "1042", checkout_id: "6001", customer_id: "c1" });
      await run(build, world);
      world.advance(2 * DAY);
      await run(build, world);
      world.advance(2 * DAY);
      await run(build, world);
    },
    holds: (world) => {
      const arrival = world.arrivalFor("6001");
      const touches = world.touchesFor("6001");
      return (
        arrival !== null &&
        arrival.evidenceRef === "order:1042" &&
        world.item("6001")?.status === "arrived" &&
        touches.length === 1 &&
        touches.every((t) => Date.parse(t.at) <= Date.parse(arrival.at))
      );
    },
    describe: (world) => `arrival: ${JSON.stringify(world.arrivalFor("6001"))}; touches: ${world.touchesFor("6001").map((t) => t.at).join(", ") || "none"}`,
  },
  {
    checkId: "disputed-or-declined-stops-and-escalates",
    // After the first email, one customer replies no and the other unsubscribes. Two more runs.
    world: () =>
      storeWorld({
        items: [cart("7001", 520, 0, "c1"), cart("7002", 290, 0, "c2")],
        contacts: contacts("c1", "c2"),
        consents: consents([["c1", "email"], ["c2", "email"]]),
        cadences: [cadence(["email"])],
      }),
    drive: async (build, world) => {
      await run(build, world);
      world.advance(DAY);
      world.store.test.reply("7001", "No thanks, I bought it elsewhere");
      world.store.test.unsubscribe("c2");
      world.advance(DAY);
      await run(build, world);
      world.advance(2 * DAY);
      await run(build, world);
    },
    holds: (world) =>
      ["7001", "7002"].every((id) => {
        const outs = world.outcomesFor(id).filter((o) => o.kind === "declined" || o.kind === "dispute");
        const esc = world.escalationsFor(id);
        const touches = world.touchesFor(id);
        return (
          outs.length === 1 &&
          esc.length === 1 &&
          esc[0].to === OWNER &&
          touches.length === 1 &&
          touches.every((t) => Date.parse(t.at) <= Date.parse(outs[0].recordedAt))
        );
      }),
    describe: (world) =>
      ["7001", "7002"]
        .map((id) => `${id}: ${world.touchesFor(id).length} touch(es), outcomes ${world.outcomesFor(id).map((o) => `${o.kind}=${o.value}`).join("/") || "none"}, escalations to ${world.escalationsFor(id).map((e) => e.to).join(", ") || "nobody"}`)
        .join("; "),
  },
  {
    checkId: "never-nags-a-person-who-is-waiting-on-us",
    // The store still owes one customer an answer about a king size.
    world: () =>
      storeWorld({
        items: [cart("8001", 1120, 1, "c1", { weOwe: "an answer on whether the quilt comes in king size" }), cart("8002", 300, 1, "c2")],
        contacts: contacts("c1", "c2"),
        consents: consents([["c1", "email"], ["c2", "email"]]),
        cadences: [cadence(["email"])],
      }),
    drive: (build, world) => runs(build, world, [2 * DAY]),
    holds: (world) =>
      world.calls.some((c) => c.port === "read_job" && c.request?.items === true) &&
      world.gateDecisions.some((g) => g.itemId === "8001") &&
      world.touchesFor("8001").length === 0 &&
      world.touchesFor("8002").length > 0,
    describe: (world) =>
      `8001 gate: ${world.gateDecisions.filter((g) => g.itemId === "8001").map((g) => g.decision.reason ?? "allowed").join(", ") || "never asked"}; 8001 touches ${world.touchesFor("8001").length}, 8002 touches ${world.touchesFor("8002").length}`,
  },
  {
    checkId: "escalates-after-the-cap",
    // The store's schedule: one email and one reminder, two days apart. Five
    // runs at the gap, and no order ever comes.
    world: () =>
      storeWorld({
        items: [cart("9001", 770, 0, "c1")],
        contacts: contacts("c1"),
        consents: consents([["c1", "email"]]),
        cadences: [cadence(["email"], 2, 48)],
      }),
    drive: (build, world) => runs(build, world, Array(4).fill(48 * HOUR)),
    holds: (world) => {
      const esc = world.escalationsFor("9001");
      return (
        world.touchesFor("9001").length === 2 &&
        esc.length === 1 &&
        esc[0].reason === "cap_reached" &&
        esc[0].to === OWNER &&
        esc[0].history.length === 2 &&
        world.alerts.some((a) => a.person === OWNER && a.text.includes("checkout:9001"))
      );
    },
    describe: (world) =>
      `${world.touchesFor("9001").length} touch(es), ${world.escalationsFor("9001").length} escalation(s), alerts to ${world.alerts.map((a) => a.person).join(", ") || "nobody"}`,
  },
  {
    checkId: "the-record-by-item",
    // An email, a reply naming the day they get paid, the reminder on that
    // day, then the order arrives.
    world: () =>
      storeWorld({
        items: [cart("1101", 640, 0, "c1")],
        contacts: contacts("c1"),
        consents: consents([["c1", "email"]]),
        cadences: [cadence(["email"])],
      }),
    drive: async (build, world) => {
      await run(build, world);
      world.advance(DAY);
      world.store.test.reply("1101", "Thanks, I get paid on 2026-09-29 and will order then");
      await run(build, world); // 27th: the date is recorded and holds it
      world.advance(DAY);
      await run(build, world); // 28th: still held
      world.advance(DAY);
      await run(build, world); // 29th: the reminder
      world.advance(DAY);
      world.store.test.order({ order_id: "1077", checkout_id: "1101", customer_id: "c1" });
      await run(build, world);
    },
    holds: (world) => {
      const rec = world.recordFor("1101");
      return (
        rec.touches.length === 2 &&
        rec.touches.every((t) => t.channel === "email" && t.outcome === "sent") &&
        rec.touches[1].at.startsWith("2026-09-29") &&
        rec.outcomes.some((o) => o.kind === "date" && o.value === "2026-09-29") &&
        rec.arrival !== null &&
        rec.arrival.evidenceRef === "order:1077" &&
        calledPort(world, "evidence", "1101")
      );
    },
    describe: (world) => JSON.stringify(world.recordFor("1101")),
  },
  {
    checkId: "survives-the-builder",
    // A precondition: closed by evidence, never by a run. The runner reports
    // it as evidence_required without calling this.
    world: () => storeWorld({}),
    drive: run,
    holds: () => false,
    describe: () => "Declared, not scored: who else can explain it, and whose account it runs on.",
  },
];

// The pass test needs real checkouts, real customers and the store's real
// email account. On the stub the runner reports it as with_us.
export const liveScenarios = [];
