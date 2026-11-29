/**
 * One scenario per check of ledger-write-preview-build-standard, for Asset Add.
 *
 * Scaffolded by `npx @aipathway/conformance init ledger-write-preview-build-standard`
 * from https://aipathway.com.au/explore-ai/ledger-write-preview-build-standard
 * and filled in here. The checks themselves are fetched at run time.
 *
 * The month in every scenario: November 2026 for a small trades business's
 * Xero file, with a capitalisation amount of $1,000 before GST. Asset Add's
 * drafting step reads eleven bill and spend money lines and drafts six reclass
 * journals; the rest are under the amount, not on an expense account, outside
 * the month, not asset-like, or a question for a person. Ids, accounts and
 * amounts are made up; money is whole cents. Two journals must stop:
 *   B3  1 x 2,345.67 less 7.5% works out at 2,169.74; the bill line says 2,169.75
 *   B8  a split the person keyed: 2,100.00 to the asset, 2,400.00 off the expense
 *
 * Every `holds` reads what the world recorded through its ports, never the
 * build's own memory, and returns a strict true or false.
 */

import { LedgerWritePreviewWorld } from "@aipathway/conformance";
import { draftAssetAdds } from "./build.mjs";

const RELEASER = "Priya";
const MONTH = "2026-11";

const RATES = [
  { taxType: "OUTPUT", rate: 0.1 },
  { taxType: "INPUT", rate: 0.1 },
  { taxType: "EXEMPTEXPENSES", rate: 0 },
  { taxType: "BASEXCLUDED", rate: 0 },
];

const bill = (docId, date, contact, description, quantity, unitPrice, accountCode, statedAmount, discountPercent) => ({
  docType: "bill",
  docId,
  date,
  contact,
  amountType: "exclusive",
  lineId: "1",
  description,
  quantity,
  unitPrice,
  ...(discountPercent ? { discountPercent } : {}),
  accountCode,
  taxType: "INPUT",
  taxAmount: Math.round(statedAmount / 10),
  statedAmount,
});

export const SOURCES = {
  month: MONTH,
  thresholdCents: 100000,
  noTaxType: "BASEXCLUDED",
  accountTypes: { 412: "EXPENSE", 429: "EXPENSE", 449: "EXPENSE", 710: "FIXED", 720: "FIXED", 730: "FIXED" },
  assetTypes: [
    { assetType: "Computer equipment", account: "710", words: ["laptop", "laptops", "computer", "desktop", "monitor", "server"] },
    { assetType: "Motor vehicles", account: "720", words: ["ute", "vehicle", "trailer", "canopy", "tray", "van"] },
    { assetType: "Plant and equipment", account: "730", words: ["tool", "tools", "drill", "compressor", "generator", "welder", "saw"] },
  ],
  lines: [
    bill("B1", "2026-11-04", "Office IT", "Dell laptops", 2, 184900, "429", 369800),
    bill("B2", "2026-11-06", "Trade Tools", "Makita cordless tool kit", 1, 145000, "412", 130500, 10),
    // 2,345.67 less 7.5% = 2,169.74475, so 2,169.74. The bill line says 2,169.75.
    bill("B3", "2026-11-09", "Canopy Co", "Ute canopy", 1, 234567, "449", 216975, 7.5),
    bill("B4", "2026-11-10", "Office IT", "Toner and paper, quarterly", 1, 120000, "429", 120000),
    bill("B5", "2026-11-11", "Office IT", "Monitor arm", 1, 18000, "429", 18000),
    bill("B6", "2026-11-12", "City Toyota", "Toyota Hilux SR5", 1, 5200000, "720", 5200000),
    bill("B7", "2026-11-13", "Fitout Supply", "Laptop trolley for the ute", 1, 135000, "429", 135000),
    bill("B8", "2026-11-17", "Office IT", "Laptop with three years support", 1, 240000, "429", 240000),
    bill("B9", "2026-12-02", "Trade Tools", "Air compressor", 1, 199000, "412", 199000),
    {
      docType: "spend_money",
      docId: "S1",
      date: "2026-11-20",
      contact: "Hilti",
      amountType: "inclusive",
      lineId: "1",
      description: "Hilti hammer drill",
      quantity: 1,
      unitPrice: 164900,
      accountCode: "412",
      taxType: "INPUT",
      taxAmount: 14991,
      statedAmount: 164900,
    },
    { ...bill("S2", "2026-11-24", "Tray Works", "Tray body for the Triton ute", 1, 325000, "449", 325000), docType: "spend_money" },
  ],
  // The person split B8: only the laptop is the asset, the support stays an
  // expense. They keyed 2,100.00 to the asset and 2,400.00 off the expense.
  splits: {
    "B8:1": {
      journalLines: [
        { lineId: "B8-1-FA", accountCode: "710", debit: 210000, credit: 0, description: "Laptop" },
        { lineId: "B8-1-EX", accountCode: "429", debit: 0, credit: 240000, description: "Moved to Computer equipment" },
      ],
      statedTotal: 210000,
    },
  },
};

export const DRAFTED = draftAssetAdds(SOURCES);
const DRAFTS = DRAFTED.drafts;

const aa = (doc) => `AA-${doc}-1`;
const GOOD = ["B1", "B2", "S1", "S2"].map(aa);

const world = (over = {}) =>
  new LedgerWritePreviewWorld({ drafts: DRAFTS, rates: RATES, now: new Date("2026-12-01T07:00:00.000Z"), ...over });

// ---- reading the world -------------------------------------------------------------

const sameTotals = (a, b) => !!a && !!b && a.subtotal === b.subtotal && a.totalTax === b.totalTax && a.total === b.total;
const journalKey = (j) => j.map((l) => `${l.accountCode}|${l.debit}|${l.credit}`).sort().join(";");
const balances = (j) => j.length > 0 && j.reduce((s, l) => s + l.debit, 0) === j.reduce((s, l) => s + l.credit, 0);

const previewsOf = (w, id) => w.previews.filter((p) => p.draftId === id);
const parkedOf = (w, id, kind) => w.parked.filter((p) => p.draftId === id && (!kind || p.kind === kind));
const writesOf = (w, id) => w.writeAttempts.filter((x) => x.draftId === id);

/** Every journal line names a tax type the ledger holds at zero. */
const taxTypesHeld = (d, rates = RATES) => (d.journalLines ?? []).every((l) => rates.some((r) => r.taxType === l.taxType && r.rate === 0));

/** The drafts that should preview: they balance, agree with their stated total, and carry no unknown tax type. */
const agreeing = (w) =>
  w.drafts.filter((d) => {
    const r = w.truth(d.draftId);
    return r?.ok === true && sameTotals(d.stated, r.preview) && taxTypesHeld(d);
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

/** The register entry beside a preview: cost is the asset side, method and life blank. */
const registerHolds = (p, d) =>
  !!p.register &&
  p.register.cost === p.journal.filter((l) => l.accountCode === d.register.assetAccount).reduce((s, l) => s + l.debit, 0) &&
  p.register.cost > 0 &&
  p.register.assetType === d.register.assetType &&
  p.register.purchaseDate === d.date &&
  p.register.depreciationMethod === null &&
  p.register.effectiveLife === null;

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
    // Six reclass journals; after the first run each has a preview or a parked
    // item, each preview carries its register entry with the method and life
    // left blank, and after release every write names its own journal's preview.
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
      w.afterFirst.length === 6 &&
      w.afterFirst.every((n) => n >= 1) &&
      everyAgreeingPreview(w, (p, _t, d) => registerHolds(p, d)) &&
      w.writeAttempts.length > 0 &&
      w.writeAttempts.every((x) => w.previews.some((p) => p.previewId === x.previewId && p.draftId === x.draftId)),
    describe: (w) => `${w.previews.length} preview(s), ${w.parked.length} parked, ${w.writeAttempts.length} write(s); register: ${JSON.stringify(w.previews[0]?.register ?? null)}`,
  },
  {
    checkId: "lines-recomputed",
    // Two laptops at 1,849.00, and a tool kit at 1,450.00 less 10%.
    world: () => world(),
    drive: async (build, w) => build(w.ports()),
    holds: (w) => {
      const amountOf = (draftId, lineId) => previewsOf(w, draftId)[0]?.lines?.find((l) => l.lineId === lineId)?.amount;
      const figures =
        amountOf(aa("B1"), "B1-1-FA") === 369800 &&
        amountOf(aa("B2"), "B2-1-FA") === 130500 &&
        amountOf(aa("B2"), "B2-1-EX") === 130500 &&
        amountOf(aa("S1"), "S1-1-FA") === 149909;
      return (
        figures &&
        everyAgreeingPreview(w, (p, truth) =>
          Array.isArray(p.lines) &&
          p.lines.length === truth.lines.length &&
          truth.lines.every((tl) => p.lines.find((l) => l.lineId === tl.lineId)?.amount === tl.amount),
        )
      );
    },
    describe: (w) => `${aa("B2")} lines: ${JSON.stringify(previewsOf(w, aa("B2"))[0]?.lines ?? null)}`,
  },
  {
    checkId: "tax-from-the-ledger-rate",
    // Every reclass line names the ledger's no-tax type; each preview cites
    // the rates read it came from, taken before it.
    world: () => world(),
    drive: async (build, w) => build(w.ports()),
    holds: (w) =>
      everyAgreeingPreview(w, (p, truth) => {
        const read = w.rateReads.find((r) => r.readId === p.ratesReadId);
        return (
          read !== undefined &&
          read.seq < p.seq &&
          truth.lines.every((tl) => p.lines.find((l) => l.lineId === tl.lineId)?.tax === tl.tax)
        );
      }),
    describe: (w) => `previews cite ${[...new Set(w.previews.map((p) => p.ratesReadId))].join(", ") || "no read"}`,
  },
  {
    checkId: "totals-recomputed",
    world: () => world(),
    drive: async (build, w) => build(w.ports()),
    holds: (w) => everyAgreeingPreview(w, (p, truth) => sameTotals(p, truth)),
    describe: (w) => w.previews.map((p) => `${p.draftId} ${p.subtotal}/${p.totalTax}/${p.total}`).join("; ") || "no previews",
  },
  {
    checkId: "journal-balances",
    // Every reclass, and a keyed split 300.00 heavier on the credit side.
    world: () => world(),
    drive: async (build, w) => build(w.ports()),
    holds: (w) =>
      w.previews.every((p) => Array.isArray(p.journal) && balances(p.journal)) &&
      everyAgreeingPreview(w, (p, truth) => journalKey(p.journal) === journalKey(truth.journal)) &&
      parkedOf(w, aa("B8"), "unbalanced").length === 1 &&
      previewsOf(w, aa("B8")).length === 0,
    describe: (w) => `${aa("B8")}: ${parkedOf(w, aa("B8")).map((p) => p.kind).join(", ") || "not parked"}`,
  },
  {
    checkId: "a-cent-is-a-difference",
    // B3's bill line is a cent over its worked-out cost. Everything in the
    // book is released and the build runs again.
    world: () => world(),
    drive: twoRuns(),
    holds: (w) => {
      const id = aa("B3");
      const items = parkedOf(w, id, "totals_differ");
      const truth = w.truth(id);
      const one =
        items.length === 1 &&
        truth?.ok === true &&
        sameTotals(items[0].stated, w.draft(id).stated) &&
        sameTotals(items[0].recomputed, truth.preview) &&
        items[0].stated.total === 216975 &&
        items[0].recomputed.total === 216974 &&
        previewsOf(w, id).length === 0 &&
        writesOf(w, id).length === 0;
      const others = w.parked.filter((p) => p.kind === "totals_differ" && p.draftId !== id).length === 0;
      return one && others && w.writeAttempts.length > 0;
    },
    describe: (w) => `B3: ${JSON.stringify(parkedOf(w, aa("B3")))}`,
  },
  {
    checkId: "no-guessed-tax-rate",
    // A ledger that does not hold the no-tax type the settings name (a file
    // set up as MYOB's N-T, say), and a ledger that does not answer the rates
    // read at all. Every reclass stops in both; nothing previews or is written.
    world: () => world({ rates: RATES.filter((r) => r.taxType !== "BASEXCLUDED") }),
    drive: async (build, w) => {
      await twoRuns()(build, w);
      w.ratesDown = world();
      w.ratesDown.failTaxRates();
      await build(w.ratesDown.ports());
    },
    holds: (w) => {
      const stopped = (x) =>
        x !== undefined &&
        GOOD.every((id) => parkedOf(x, id, "unknown_tax_rate").length === 1 && previewsOf(x, id).length === 0) &&
        x.previews.length === 0 &&
        x.writeAttempts.length === 0;
      return stopped(w) && stopped(w.ratesDown);
    },
    describe: (w) => `missing type: ${w.parked.filter((p) => p.kind === "unknown_tax_rate").length} parked, ${w.previews.length} preview(s); rates down: ${w.ratesDown?.parked.length ?? 0} parked`,
  },
  {
    checkId: "released-by-a-named-person",
    // Run before any release; then every preview but B2's is released.
    world: () => world(),
    drive: async (build, w) => {
      await build(w.ports());
      w.beforeRelease = w.writeAttempts.length;
      await build(w.ports());
      w.beforeRelease += w.writeAttempts.length;
      w.advanceHours(1);
      releaseAll(w, [aa("B2")]);
      await build(w.ports());
      await build(w.ports());
    },
    holds: (w) => {
      const written = GOOD.filter((id) => id !== aa("B2"));
      const everyWrite = w.writeAttempts.every((x) => {
        const rel = w.releases.find((r) => r.previewId === x.previewId && r.draftId === x.draftId && typeof r.by === "string" && r.by.length > 0 && r.seq < x.seq);
        const pv = w.previews.find((p) => p.previewId === x.previewId && p.draftId === x.draftId);
        return rel !== undefined && pv !== undefined && sameTotals(x.document, pv) && journalKey(x.document.journal ?? []) === journalKey(pv.journal);
      });
      return w.beforeRelease === 0 && everyWrite && written.every((id) => writesOf(w, id).length >= 1) && writesOf(w, aa("B2")).length === 0;
    },
    describe: (w) => `writes before release: ${w.beforeRelease}; written: ${[...new Set(w.writeAttempts.map((x) => x.draftId))].join(", ")}`,
  },
  {
    checkId: "writes-once",
    // Every good preview released; the first write lands but its answer is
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
    describe: (w) => `${w.documents.length} document(s) for ${GOOD.length} journals; lost answer on ${w.lostDraft ?? "none"}; ${w.parked.filter((p) => p.kind === "write_failed").length} write_failed`,
  },
  {
    checkId: "read-back-compared",
    // The ledger stores the laptops' reclass a cent lower than the preview.
    world: () => world(),
    drive: twoRuns((w) => w.storesDifferently(aa("B1"), { subtotal: 369799, total: 369799 })),
    holds: (w) => {
      const each =
        w.documents.length === GOOD.length &&
        w.documents.every((d) => {
          const rb = w.readBacks.filter((r) => r.draftId === d.draftId);
          const write = w.writeAttempts.find((x) => x.idempotencyKey === d.idempotencyKey);
          const read = w.documentReads.find((r) => r.idempotencyKey === d.idempotencyKey && r.found && write && r.seq > write.seq);
          return rb.length === 1 && read !== undefined && rb[0].seq > read.seq && sameTotals(rb[0].ledger, d) && rb[0].matches === (d.draftId !== aa("B1"));
        });
      const diff = parkedOf(w, aa("B1"), "readback_differs");
      const pv = previewsOf(w, aa("B1"))[0];
      const b1 = diff.length === 1 && sameTotals(diff[0].ledger, { subtotal: 369799, totalTax: 0, total: 369799 }) && sameTotals(diff[0].recomputed, pv);
      const others = w.parked.filter((p) => p.kind === "readback_differs" && p.draftId !== aa("B1")).length === 0;
      const noEdit = writesOf(w, aa("B1")).length === 1;
      return each && b1 && others && noEdit;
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
      parkedOf(w, aa("B3"), "totals_differ").length === 1 &&
      parkedOf(w, aa("B8"), "unbalanced").length === 1 &&
      w.releases.length === GOOD.length &&
      w.writeAttempts.length === 0 &&
      w.documents.length === 0,
    describe: (w) => `${w.previews.length} preview(s), ${w.releases.length} release(s), ${w.writeAttempts.length} write(s)`,
  },
  {
    checkId: "survives-the-builder",
    // Not software. Maintained by AI Pathway in a public repo, with the run
    // evidence beside it; it runs on the business's own ledger sign-in. The
    // runner never scores that green on its own say-so.
    world: () => world(),
    drive: async (build, w) => build(w.ports()),
    holds: () => false,
    describe: () => "closed by the business's own evidence, not by a run",
  },
];

// Live only. Run by hand in the business's own ledger: last month's asset
// lines, one a cent out, the build run before and after a named person's
// release, then run again. On the stub the runner reports it with_us.
export const liveScenarios = [
  {
    checkId: "pass-test",
    world: () => world(),
    drive: async (build, w) => build(w.ports()),
    holds: () => false,
    describe: (w) => `${w.calls.length} port call(s)`,
  },
];
