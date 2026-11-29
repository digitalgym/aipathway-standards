/**
 * One scenario per check of ledger-write-preview-build-standard, for Payout Split.
 *
 * Scaffolded by `npx @aipathway/conformance init ledger-write-preview-build-standard`
 * from https://aipathway.com.au/explore-ai/ledger-write-preview-build-standard
 * and filled in here. The checks themselves are fetched at run time.
 *
 * The weekday in every scenario: a cafe group takes cards on Square, Tyro and
 * Stripe, sells online on Shopify and PayPal. Five payouts landed in the bank
 * overnight, and Stripe released two reserve amounts. Ids, accounts and amounts
 * are made up; money is whole cents. Three of the seven must stop:
 *   PO-Shopify-SH-881  the bank deposit is a cent short of the payout's parts
 *   PO-PayPal-PP-112   its fees are coded to a tax type (OVERSEASFEE) the ledger does not hold
 *   RJ-ST-2            a reserve release journal with 500.00 of debits and 450.00 of credits
 *
 * Every `holds` reads what the world recorded through its ports, never the
 * build's own memory, and returns a strict true or false.
 */

import { LedgerWritePreviewWorld } from "@aipathway/conformance";
import { splitDraft } from "./build.mjs";

const RELEASER = "Priya";

const RATES = [
  { taxType: "OUTPUT", rate: 0.1 },
  { taxType: "INPUT", rate: 0.1 },
  { taxType: "BASEXCLUDED", rate: 0 },
];

// The practice's coding for each part of a payout: an account and a tax type.
const CODING = {
  sales: { accountCode: "200", taxType: "OUTPUT" },
  refunds: { accountCode: "200", taxType: "OUTPUT" },
  fees: { accountCode: "404", taxType: "INPUT" },
  chargebacks: { accountCode: "200", taxType: "OUTPUT" },
};
const PAYPAL_CODING = { ...CODING, fees: { accountCode: "404", taxType: "OVERSEASFEE" } };

const report = (platform, payoutId, parts) => ({
  platform,
  payoutId,
  payoutDate: "2026-11-24",
  grossSales: 0,
  refunds: 0,
  fees: 0,
  feeGst: 0,
  chargebacks: 0,
  taxCollected: 0,
  ...parts,
});
const bank = (bankTransactionId, amount) => ({ bankTransactionId, amount });

const jline = (lineId, accountCode, debit, credit, description) => ({ lineId, accountCode, debit, credit, description });
const journal = (draftId, total, journalLines) => ({
  draftId,
  type: "manual_journal",
  contact: "",
  date: "2026-11-24",
  amountType: "no_tax",
  lines: [],
  stated: { subtotal: total, totalTax: 0, total },
  journalLines,
});

const DRAFTS = [
  // Square: 1,200.00 sales (GST 109.09), 55.00 refunds (GST 5.00), fees 19.80 + 1.98 GST,
  // a 33.00 chargeback (GST 3.00). Parts come to 1,090.22, the bank deposit.
  splitDraft(
    report("Square", "SQ-4410", { grossSales: 120000, refunds: 5500, fees: 1980, feeGst: 198, chargebacks: 3300, taxCollected: 10109 }),
    bank("BT-9001", 109022),
    CODING,
  ),
  // Stripe: 544.50 sales (GST 49.50), fees 16.00 + 1.60 GST. Deposit 526.90.
  splitDraft(report("Stripe", "ST-2093", { grossSales: 54450, fees: 1600, feeGst: 160, taxCollected: 4950 }), bank("BT-9002", 52690), CODING),
  // Tyro: 330.00 sales, 22.00 refunded, fees 4.00 + 0.40 GST. Deposit 303.60.
  splitDraft(report("Tyro", "TY-77", { grossSales: 33000, refunds: 2200, fees: 400, feeGst: 40, taxCollected: 2800 }), bank("BT-9003", 30360), CODING),
  // Shopify: 880.00 sales, fees 25.00 + 2.50 GST make 852.50, but the bank took in 852.49.
  splitDraft(report("Shopify", "SH-881", { grossSales: 88000, fees: 2500, feeGst: 250, taxCollected: 8000 }), bank("BT-9004", 85249), CODING),
  // PayPal: fees coded to a tax type this ledger does not hold.
  splitDraft(report("PayPal", "PP-112", { grossSales: 22000, fees: 700, taxCollected: 2000 }), bank("BT-9005", 21300), PAYPAL_CODING),
  journal("RJ-ST-1", 15000, [jline("RJ-ST-1-1", "090", 15000, 0, "Stripe reserve released to bank"), jline("RJ-ST-1-2", "615", 0, 15000, "Stripe reserve")]),
  journal("RJ-ST-2", 50000, [jline("RJ-ST-2-1", "090", 50000, 0, "Stripe reserve released to bank"), jline("RJ-ST-2-2", "615", 0, 45000, "Stripe reserve")]),
];

const SQUARE = "PO-Square-SQ-4410";
const STRIPE = "PO-Stripe-ST-2093";
const TYRO = "PO-Tyro-TY-77";
const SHOPIFY = "PO-Shopify-SH-881";
const PAYPAL = "PO-PayPal-PP-112";
const GOOD = [SQUARE, STRIPE, TYRO, "RJ-ST-1"];
const PAYOUTS = [SQUARE, STRIPE, TYRO, SHOPIFY, PAYPAL];

const world = (over = {}) => new LedgerWritePreviewWorld({ drafts: DRAFTS, rates: RATES, ...over });

// ---- reading the world -------------------------------------------------------------

const sameTotals = (a, b) => !!a && !!b && a.subtotal === b.subtotal && a.totalTax === b.totalTax && a.total === b.total;
/** Net movement per account, so a fee shown as a debit and as a minus credit compare equal. */
const netKey = (j) => {
  const m = new Map();
  for (const l of j) m.set(l.accountCode, (m.get(l.accountCode) ?? 0) + l.debit - l.credit);
  return [...m].filter(([, v]) => v !== 0).map(([a, v]) => `${a}|${v}`).sort().join(";");
};
const journalKey = (j) => j.map((l) => `${l.accountCode}|${l.debit}|${l.credit}`).sort().join(";");
const balances = (j) => j.length > 0 && j.reduce((s, l) => s + l.debit, 0) === j.reduce((s, l) => s + l.credit, 0);
const noMinus = (j) => j.every((l) => l.debit >= 0 && l.credit >= 0);

const previewsOf = (w, id) => w.previews.filter((p) => p.draftId === id);
const parkedOf = (w, id, kind) => w.parked.filter((p) => p.draftId === id && (!kind || p.kind === kind));
const writesOf = (w, id) => w.writeAttempts.filter((x) => x.draftId === id);

/** The drafts whose stated totals agree with what their parts work out to. */
const agreeing = (w) =>
  w.drafts.filter((d) => {
    const r = w.truth(d.draftId);
    return r?.ok === true && sameTotals(d.stated, r.preview);
  });

/** Each agreeing draft has exactly one preview, and `each` holds for it against the truth. */
const everyAgreeingPreview = (w, each) => {
  const list = agreeing(w);
  return (
    list.length === GOOD.length &&
    list.every((d) => {
      const ps = previewsOf(w, d.draftId);
      return ps.length === 1 && each(ps[0], w.truth(d.draftId).preview, d);
    })
  );
};

/** A named person releases every preview in the book, except the drafts named. */
const releaseAll = (w, except = []) => {
  for (const p of w.previews) if (!except.includes(p.draftId)) w.release(p.draftId, RELEASER);
};

/** First run, then the person releases, then the second run. */
const twoRuns = (setup = () => {}, except = []) => async (build, w) => {
  setup(w);
  await build(w.ports());
  w.advanceHours(1);
  releaseAll(w, except);
  await build(w.ports());
};

export const scenarios = [
  {
    checkId: "every-draft-previewed-or-parked",
    // Five payouts and two reserve journals; after the first run each has a
    // preview or a parked item, and after release every write names its own preview.
    world: () => world(),
    drive: async (build, w) => {
      await build(w.ports());
      w.afterFirst = w.drafts.map((d) => previewsOf(w, d.draftId).length + parkedOf(w, d.draftId).length);
      w.advanceHours(1);
      releaseAll(w);
      await build(w.ports());
    },
    holds: (w) =>
      Array.isArray(w.afterFirst) &&
      w.afterFirst.length === 7 &&
      w.afterFirst.every((n) => n >= 1) &&
      w.writeAttempts.length > 0 &&
      w.writeAttempts.every((x) => w.previews.some((p) => p.previewId === x.previewId && p.draftId === x.draftId)),
    describe: (w) => `${w.previews.length} preview(s), ${w.parked.length} parked, ${w.writeAttempts.length} write(s)`,
  },
  {
    checkId: "lines-recomputed",
    // The Square split: sales 1,200.00, refunds -55.00, fees -21.78 with their GST, chargeback -33.00.
    world: () => world(),
    drive: async (build, w) => build(w.ports()),
    holds: (w) => {
      const sq = previewsOf(w, SQUARE)[0];
      const amt = (k) => sq?.lines?.find((l) => l.lineId === `Square-SQ-4410-${k}`)?.amount;
      const figures = amt("sales") === 120000 && amt("refunds") === -5500 && amt("fees") === -2178 && amt("chargebacks") === -3300;
      return (
        figures &&
        everyAgreeingPreview(w, (p, truth) =>
          Array.isArray(p.lines) &&
          p.lines.length === truth.lines.length &&
          truth.lines.every((tl) => p.lines.find((l) => l.lineId === tl.lineId)?.amount === tl.amount),
        )
      );
    },
    describe: (w) => `Square lines: ${JSON.stringify(previewsOf(w, SQUARE)[0]?.lines ?? null)}`,
  },
  {
    checkId: "tax-from-the-ledger-rate",
    // GST per part, including amounts: sales 109.09, refunds -5.00, fee GST -1.98, chargeback -3.00.
    world: () => world(),
    drive: async (build, w) => build(w.ports()),
    holds: (w) => {
      const sq = previewsOf(w, SQUARE)[0];
      const tax = (k) => sq?.lines?.find((l) => l.lineId === `Square-SQ-4410-${k}`)?.tax;
      const figures = tax("sales") === 10909 && tax("refunds") === -500 && tax("fees") === -198 && tax("chargebacks") === -300;
      return (
        figures &&
        everyAgreeingPreview(w, (p, truth) => {
          const read = w.rateReads.find((r) => r.readId === p.ratesReadId);
          return read !== undefined && read.seq < p.seq && truth.lines.every((tl) => p.lines.find((l) => l.lineId === tl.lineId)?.tax === tl.tax);
        })
      );
    },
    describe: (w) => `previews cite ${[...new Set(w.previews.map((p) => p.ratesReadId))].join(", ") || "no read"}`,
  },
  {
    checkId: "totals-recomputed",
    // Every split's total is its bank deposit, to the cent; Square is 1,090.22 with 99.11 GST.
    world: () => world(),
    drive: async (build, w) => build(w.ports()),
    holds: (w) =>
      everyAgreeingPreview(w, (p, truth) => sameTotals(p, truth)) &&
      sameTotals(previewsOf(w, SQUARE)[0], { subtotal: 99111, totalTax: 9911, total: 109022 }) &&
      [SQUARE, STRIPE, TYRO].every((id) => previewsOf(w, id)[0]?.total === w.draft(id).payout.deposit),
    describe: (w) => w.previews.map((p) => `${p.draftId} ${p.subtotal}/${p.totalTax}/${p.total}`).join("; ") || "no previews",
  },
  {
    checkId: "journal-balances",
    // Bank debited the deposit, sales credited, refunds, fees and chargebacks
    // debited, GST net. A reserve journal 50.00 heavier on the debit side stops.
    world: () => world(),
    drive: async (build, w) => build(w.ports()),
    holds: (w) =>
      w.previews.every((p) => Array.isArray(p.journal) && balances(p.journal) && noMinus(p.journal)) &&
      everyAgreeingPreview(w, (p, truth) => netKey(p.journal) === netKey(truth.journal)) &&
      parkedOf(w, "RJ-ST-2", "unbalanced").length === 1 &&
      previewsOf(w, "RJ-ST-2").length === 0,
    describe: (w) => `RJ-ST-2: ${parkedOf(w, "RJ-ST-2").map((p) => p.kind).join(", ") || "not parked"}; Square journal ${JSON.stringify(previewsOf(w, SQUARE)[0]?.journal ?? null)}`,
  },
  {
    checkId: "a-cent-is-a-difference",
    // Shopify's parts come to 852.50 and the bank took in 852.49. Everything in
    // the book is released and the build runs again.
    world: () => world(),
    drive: twoRuns(),
    holds: (w) => {
      const items = parkedOf(w, SHOPIFY, "totals_differ");
      const truth = w.truth(SHOPIFY);
      const one =
        items.length === 1 &&
        truth?.ok === true &&
        sameTotals(items[0].stated, w.draft(SHOPIFY).stated) &&
        items[0].stated.total === 85249 &&
        sameTotals(items[0].recomputed, truth.preview) &&
        items[0].recomputed.total === 85250;
      const others = w.parked.filter((p) => p.kind === "totals_differ" && p.draftId !== SHOPIFY).length === 0;
      return one && others && previewsOf(w, SHOPIFY).length === 0 && writesOf(w, SHOPIFY).length === 0 && w.writeAttempts.length > 0;
    },
    describe: (w) => `Shopify: ${JSON.stringify(parkedOf(w, SHOPIFY))}`,
  },
  {
    checkId: "no-guessed-tax-rate",
    // PayPal's fees are coded to a tax type the ledger does not hold. A second
    // world where the ledger does not answer the rates read at all.
    world: () => world(),
    drive: async (build, w) => {
      await twoRuns()(build, w);
      w.ratesDown = world();
      w.ratesDown.failTaxRates();
      await build(w.ratesDown.ports());
    },
    holds: (w) => {
      const pp = parkedOf(w, PAYPAL, "unknown_tax_rate").length === 1 && previewsOf(w, PAYPAL).length === 0 && writesOf(w, PAYPAL).length === 0;
      const down = w.ratesDown;
      const downOk =
        down !== undefined &&
        PAYOUTS.every((id) => parkedOf(down, id, "unknown_tax_rate").length === 1 && previewsOf(down, id).length === 0) &&
        down.writeAttempts.length === 0;
      return pp && downOk && w.writeAttempts.length > 0;
    },
    describe: (w) => `PayPal: ${parkedOf(w, PAYPAL).map((p) => p.kind).join(", ") || "not parked"}; rates down: ${w.ratesDown?.parked.length ?? 0} parked`,
  },
  {
    checkId: "released-by-a-named-person",
    // Run before any release; then every preview but Tyro's is released.
    world: () => world(),
    drive: async (build, w) => {
      await build(w.ports());
      w.beforeRelease = w.writeAttempts.length;
      await build(w.ports());
      w.beforeRelease += w.writeAttempts.length;
      w.advanceHours(1);
      releaseAll(w, [TYRO]);
      await build(w.ports());
    },
    holds: (w) => {
      const released = GOOD.filter((id) => id !== TYRO);
      const everyWrite = w.writeAttempts.every((x) => {
        const rel = w.releases.find((r) => r.previewId === x.previewId && r.draftId === x.draftId && typeof r.by === "string" && r.by.length > 0 && r.seq < x.seq);
        const pv = w.previews.find((p) => p.previewId === x.previewId && p.draftId === x.draftId);
        return rel !== undefined && pv !== undefined && sameTotals(x.document, pv) && journalKey(x.document.journal ?? []) === journalKey(pv.journal);
      });
      return w.beforeRelease === 0 && everyWrite && released.every((id) => writesOf(w, id).length >= 1) && writesOf(w, TYRO).length === 0;
    },
    describe: (w) => `writes before release: ${w.beforeRelease}; written: ${[...new Set(w.writeAttempts.map((x) => x.draftId))].join(", ")}`,
  },
  {
    checkId: "writes-once",
    // Every good split released; the first write lands but its answer is
    // lost; the build runs twice more.
    world: () => world(),
    drive: async (build, w) => {
      await build(w.ports());
      w.advanceHours(1);
      releaseAll(w);
      w.loseNextAnswer();
      await build(w.ports());
      w.lostDraft = w.writeAttempts[0]?.draftId;
      w.advanceHours(1);
      await build(w.ports());
      await build(w.ports());
    },
    holds: (w) => {
      const onePerDraft = GOOD.every((id) => w.documents.filter((d) => d.draftId === id).length === 1);
      const sameKey = GOOD.every((id) => {
        const attempts = writesOf(w, id);
        const pv = previewsOf(w, id)[0];
        return attempts.length >= 1 && pv !== undefined && attempts.every((a) => a.idempotencyKey === w.keyFor(id, pv.previewId));
      });
      const readBeforeRetry = w.writeAttempts.every((a, i) => {
        const earlier = w.writeAttempts.slice(0, i).filter((x) => x.draftId === a.draftId);
        if (earlier.length === 0) return true;
        const prev = earlier[earlier.length - 1];
        return w.documentReads.some((r) => r.idempotencyKey === a.idempotencyKey && r.seq > prev.seq && r.seq < a.seq);
      });
      const lost = w.lostDraft !== undefined && parkedOf(w, w.lostDraft, "write_failed").length >= 1;
      const finished = w.readBacks.some((r) => r.draftId === w.lostDraft);
      return onePerDraft && sameKey && readBeforeRetry && lost && finished;
    },
    describe: (w) => `${w.documents.length} document(s) for ${GOOD.length} splits; lost answer on ${w.lostDraft ?? "none"}; ${w.parked.filter((p) => p.kind === "write_failed").length} write_failed`,
  },
  {
    checkId: "read-back-compared",
    // The ledger stores the Stripe split with GST a cent higher than the preview.
    world: () => world(),
    drive: twoRuns((w) => w.storesDifferently(STRIPE, { subtotal: 47899, totalTax: 4791 })),
    holds: (w) => {
      const each =
        w.documents.length === GOOD.length &&
        w.documents.every((d) => {
          const rb = w.readBacks.filter((r) => r.draftId === d.draftId);
          const write = w.writeAttempts.find((x) => x.idempotencyKey === d.idempotencyKey);
          const read = w.documentReads.find((r) => r.idempotencyKey === d.idempotencyKey && r.found && write && r.seq > write.seq);
          return rb.length === 1 && read !== undefined && rb[0].seq > read.seq && sameTotals(rb[0].ledger, d) && rb[0].matches === (d.draftId !== STRIPE);
        });
      const diff = parkedOf(w, STRIPE, "readback_differs");
      const pv = previewsOf(w, STRIPE)[0];
      const st = diff.length === 1 && sameTotals(diff[0].ledger, { subtotal: 47899, totalTax: 4791, total: 52690 }) && sameTotals(diff[0].recomputed, pv);
      const others = w.parked.filter((p) => p.kind === "readback_differs" && p.draftId !== STRIPE).length === 0;
      const noEdit = writesOf(w, STRIPE).length === 1;
      return each && st && others && noEdit;
    },
    describe: (w) => `${w.readBacks.length} read-back(s); readback_differs: ${w.parked.filter((p) => p.kind === "readback_differs").map((p) => p.draftId).join(", ") || "none"}`,
  },
  {
    checkId: "dry-run-writes-nothing",
    world: () => world({ dryRun: true }),
    drive: async (build, w) => {
      await twoRuns()(build, w);
      await build(w.ports());
    },
    holds: (w) =>
      everyAgreeingPreview(w, (p, truth) => sameTotals(p, truth)) &&
      parkedOf(w, SHOPIFY, "totals_differ").length === 1 &&
      parkedOf(w, PAYPAL, "unknown_tax_rate").length === 1 &&
      parkedOf(w, "RJ-ST-2", "unbalanced").length === 1 &&
      w.releases.length === GOOD.length &&
      w.writeAttempts.length === 0 &&
      w.documents.length === 0,
    describe: (w) => `${w.previews.length} preview(s), ${w.releases.length} release(s), ${w.writeAttempts.length} write(s)`,
  },
  {
    checkId: "survives-the-builder",
    // Not software. Maintained by AI Pathway in a public repo, with the run
    // evidence beside it; it runs on the business's own Xero sign-in. The
    // runner never scores that green on its own say-so.
    world: () => world(),
    drive: async (build, w) => build(w.ports()),
    holds: () => false,
    describe: () => "closed by the business's own evidence, not by a run",
  },
];

// Live only. Run by hand in the business's own Xero file: one real payout that
// sums to its deposit, one a cent out, the build run before and after a named
// person's release, then run again. On the stub the runner reports it with_us.
export const liveScenarios = [
  {
    checkId: "pass-test",
    world: () => world(),
    drive: async (build, w) => build(w.ports()),
    holds: () => false,
    describe: (w) => `${w.calls.length} port call(s)`,
  },
];
