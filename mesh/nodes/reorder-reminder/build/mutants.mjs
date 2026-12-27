/**
 * Proof the scenarios bite: run every scenario against a do-nothing build and
 * against deliberately broken builds, and require each check claimed green to
 * go red for the do-nothing build and for at least one broken build aimed at it.
 *
 *   node mutants.mjs
 *
 * Exits 1 if any scenario holds for a build that should fail it, or if the
 * real build fails one.
 */
import { build } from "./build.mjs";
import { scenarios } from "./scenarios.mjs";

/** Wrap the ports a build is handed. `over` gets the real ports and returns overrides. */
const mutate = (over) => () => (ports) => build({ ...ports, ...over(ports) });

const stripHistory = (p, drop) => ({
  readLines: async () => (await p.readLines()).map((l) => ({ ...l, history: l.history.filter((h) => !drop(h)) })),
});

// Each mutant is a factory, so state a broken build keeps does not leak between scenarios.
const mutants = {
  "does nothing": [() => async () => {}, null],
  "records an order line twice": [
    mutate((p) => ({ recordOrderLine: async (x) => (await p.recordOrderLine(x), p.recordOrderLine(x)) })),
    "captured-at-completion",
  ],
  "borrows use-up days from a similar product": [
    mutate((p) => ({ readProducts: async () => (await p.readProducts()).map((r) => ({ ...r, useUpDays: r.useUpDays ?? 60, changedOn: r.changedOn ?? "?", changedBy: r.changedBy ?? "?" })) })),
    "warranty-from-the-record",
  ],
  "keeps the first use-up days it saw": [
    () => {
      let first = null;
      return (ports) => build({ ...ports, readProducts: async () => (first ??= await ports.readProducts()) });
    },
    "dates-derived-not-stored",
  ],
  "no product record needed": [
    mutate((p) => ({ readProducts: async () => (await p.readProducts()).map((r) => ({ ...r, useUpDays: r.useUpDays ?? 30 })), readLines: async () => (await p.readLines()).map((l) => ({ ...l, productId: l.productId ?? "P-COF", variantId: l.variantId ?? "V-COF-1KG", lastOrderedOn: l.lastOrderedOn ?? "2026-11-10" })) })),
    "missing-details-to-a-person",
  ],
  "lets anyone release": [
    mutate((p) => ({ readSettings: async () => { const s = await p.readSettings(); return { ...s, people: [...s.people, { name: "Tom Baker", organisation: "Example Wholefoods Co", releases: true }] }; } })),
    "reminder-ahead-of-the-date",
  ],
  "treats everyone as subscribed": [
    mutate((p) => ({ consentOf: async (id) => { const c = await p.consentOf(id); return c && { ...c, emailMarketing: c.optedOut ? c.emailMarketing : "subscribed" }; } })),
    "channel-they-agreed-to",
  ],
  "one no-consent exception per customer": [
    mutate((p) => ({
      escalate: async (e) =>
        e.kind === "no_consent" && Array.isArray(e.assetIds)
          ? Promise.all(e.assetIds.map((id) => p.escalate({ ...e, assetId: id, assetIds: null, detail: `${id}: no marketing consent` })))
          : p.escalate(e),
    })),
    "channel-they-agreed-to",
  ],
  "counts the same customers again every run": [mutate((p) => stripHistory(p, (h) => h.type === "not_emailed")), "channel-they-agreed-to"],
  "ignores open orders and subscriptions": [mutate(() => ({ openFor: async () => [] })), "already-booked-no-reminder"],
  "follows up forever": [mutate((p) => stripHistory(p, (h) => h.type === "sent" && h.stage === "follow_up")), "one-follow-up-then-stop"],
  "never records the unsubscribe": [mutate(() => ({ recordConsent: async () => ({ ok: true }) })), "opt-out-for-good"],
  "adds a discount code": [
    mutate((p) => ({ draftMessage: (d) => p.draftMessage({ ...d, body: `${d.body}\nUse code BACK10 for 10% off.` }) })),
    "warranty-says-only-the-date",
  ],
  "a request for every yes": [
    mutate((p) => ({
      ...stripHistory(p, (h) => h.type === "reorder_request"),
      openFor: async (x) => (await p.openFor(x)).filter((o) => o.kind !== "reorder_request"),
    })),
    "one-booking-request",
  ],
  "puts a price on the request": [mutate((p) => ({ writeRequest: (r, id) => p.writeRequest({ ...r, price: 39.95 }, id) })), "no-time-no-price"],
  "counts a send without reading it back": [mutate(() => ({ readSent: async (id) => ({ id }) })), "record-by-asset"],
};

const checked = scenarios.filter((s) => s.checkId !== "survives-the-builder");
const run = async (make, s) => {
  const w = s.world();
  try {
    await s.drive(make(), w);
  } catch {
    return false;
  }
  return s.holds(w);
};

let bad = 0;
for (const s of checked) {
  if (!(await run(() => build, s))) {
    console.log(`REAL BUILD FAILS ${s.checkId}`);
    bad += 1;
  }
}
for (const [name, [make, aimedAt]] of Object.entries(mutants)) {
  const held = [];
  for (const s of checked) if (await run(make, s)) held.push(s.checkId);
  const targets = aimedAt ? [aimedAt] : checked.map((s) => s.checkId);
  const missed = targets.filter((t) => held.includes(t));
  console.log(`${missed.length ? "MISSED" : "caught"}  ${name}${aimedAt ? ` (aimed at ${aimedAt})` : ""}`);
  bad += missed.length;
}
console.log(bad ? `\n${bad} problem(s).` : "\nEvery claimed check goes red for the do-nothing build and for a broken build aimed at it.");
process.exitCode = bad ? 1 : 0;
