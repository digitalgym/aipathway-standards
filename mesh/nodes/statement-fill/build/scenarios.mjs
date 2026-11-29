/**
 * One scenario per check of ledger-write-preview-build-standard, for Statement Fill.
 *
 * Scaffolded by `npx @aipathway/conformance init ledger-write-preview-build-standard`
 * from https://aipathway.com.au/explore-ai/ledger-write-preview-build-standard
 * and filled in here. The checks themselves are fetched at run time.
 *
 * The month in every scenario: November 2026 for a small business's Xero
 * file. Four supplier statements arrive. Statement Fill's first step reads
 * them against the bills the ledger already holds and drafts six bills from
 * the suppliers' invoice documents; those six are handed over to be previewed.
 * Ids, accounts and amounts are made up; money is whole cents. Three of the
 * six must stop:
 *   SF-ELEC-88413     the invoice works GST out on its subtotal (49.80 -> 4.98);
 *                     per line it is 4.99
 *   SF-FREIGHT-FF2207 a line coded GSTONIMPORTS, a tax type the ledger does not hold
 *   SF-TIMBER-T1031   a line the supplier's document gave no account, so the
 *                     journal has nowhere to post it and cannot balance
 *
 * Every `holds` reads what the world recorded through its ports, never the
 * build's own memory, and returns a strict true or false.
 */

import { LedgerWritePreviewWorld } from "@aipathway/conformance";
import { fillStatements } from "./build.mjs";

const RELEASER = "Priya";

const RATES = [
  { taxType: "INPUT", rate: 0.1 },
  { taxType: "OUTPUT", rate: 0.1 },
  { taxType: "EXEMPTEXPENSES", rate: 0 },
  { taxType: "BASEXCLUDED", rate: 0 },
];

const line = (lineId, description, quantity, unitPrice, accountCode, taxType, discountPercent) => ({
  lineId,
  description,
  quantity,
  unitPrice,
  accountCode,
  taxType,
  ...(discountPercent ? { discountPercent } : {}),
});

export const SOURCES = {
  month: "2026-11",
  statements: [
    {
      supplierId: "PLUMB",
      supplier: "Coastal Plumbing Supplies",
      statementId: "ST-PLUMB-2026-11",
      lines: [
        { kind: "invoice", number: "INV-5001", date: "2026-10-28", amount: 121000 },
        { kind: "invoice", number: "INV-5002", date: "2026-11-04", amount: 46200 },
        { kind: "invoice", number: "INV-5003", date: "2026-11-12", amount: 37928 },
        // Carried twice on the statement; drafted once.
        { kind: "invoice", number: "inv-5003", date: "2026-11-12", amount: 37928 },
        { kind: "credit", number: "CR-77", date: "2026-11-15", amount: -5500 },
      ],
    },
    {
      supplierId: "ELEC",
      supplier: "Brightline Electrical Wholesale",
      statementId: "ST-ELEC-2026-11",
      lines: [
        { kind: "invoice", number: "88412", date: "2026-11-06", amount: 40497 },
        { kind: "invoice", number: "88413", date: "2026-11-19", amount: 5478 },
      ],
    },
    {
      supplierId: "FREIGHT",
      supplier: "Harbour Freight Forwarders",
      statementId: "ST-FREIGHT-2026-11",
      lines: [
        { kind: "invoice", number: "FF-2207", date: "2026-11-09", amount: 70400 },
        { kind: "invoice", number: "FF-2208", date: "2026-11-23", amount: 18150 },
      ],
    },
    {
      supplierId: "TIMBER",
      supplier: "Ridge Timber",
      statementId: "ST-TIMBER-2026-11",
      lines: [
        { kind: "invoice", number: "T-1031", date: "2026-11-03", amount: 31900 },
        { kind: "invoice", number: "T-1032", date: "2026-11-10", amount: 51000 },
        { kind: "invoice", number: "T-1033", date: "2026-11-24", amount: 18711 },
      ],
    },
  ],
  // Every bill the ledger holds for these suppliers, any status.
  ledgerBills: [
    { supplierId: "PLUMB", number: "INV-5001", status: "PAID" },
    { supplierId: "PLUMB", number: "inv 5002", status: "DRAFT" },
    // The same number under another supplier is not a match.
    { supplierId: "ELEC", number: "T-1033", status: "AUTHORISED" },
  ],
  // The suppliers' invoices, fetched from the statement attachment or the portal.
  documents: [
    {
      // 4 x 87.50 less 5% = 332.50, GST 33.25; freight 12.30, GST 1.23
      supplierId: "PLUMB",
      number: "INV-5003",
      date: "2026-11-12",
      dueDate: "2026-12-31",
      amountType: "exclusive",
      lines: [line("1", "Copper elbow 20mm, box", 4, 8750, "310", "INPUT", 5), line("2", "Freight", 1, 1230, "310", "INPUT")],
      stated: { subtotal: 34480, totalTax: 3448, total: 37928 },
      source: "statement attachment",
    },
    {
      // Including GST: 3 x 49.99 = 149.97 (GST 13.63), 220.00 (GST 20.00), a GST-free 35.00
      supplierId: "ELEC",
      number: "88412",
      date: "2026-11-06",
      amountType: "inclusive",
      lines: [
        line("1", "LED downlight", 3, 4999, "310", "INPUT"),
        line("2", "Switchboard kit", 1, 22000, "310", "INPUT"),
        line("3", "Disposal levy", 1, 3500, "310", "EXEMPTEXPENSES"),
      ],
      stated: { subtotal: 37134, totalTax: 3363, total: 40497 },
      source: "supplier portal",
    },
    {
      // 24.90 + 18.65 + 6.25 = 49.80. Per line GST 2.49 + 1.87 + 0.63 = 4.99; the invoice says 4.98.
      supplierId: "ELEC",
      number: "88413",
      date: "2026-11-19",
      amountType: "exclusive",
      lines: [line("1", "Cable ties", 2, 1245, "310", "INPUT"), line("2", "Junction box", 1, 1865, "310", "INPUT"), line("3", "Grommets", 1, 625, "310", "INPUT")],
      stated: { subtotal: 4980, totalTax: 498, total: 5478 },
      source: "supplier portal",
    },
    {
      supplierId: "FREIGHT",
      number: "FF-2207",
      date: "2026-11-09",
      amountType: "exclusive",
      lines: [line("1", "Import freight and clearance", 1, 64000, "425", "GSTONIMPORTS")],
      stated: { subtotal: 64000, totalTax: 6400, total: 70400 },
      source: "statement attachment",
    },
    {
      supplierId: "TIMBER",
      number: "T-1031",
      date: "2026-11-03",
      amountType: "exclusive",
      lines: [line("1", "Pine framing 90x45", 2, 14500, "", "INPUT")],
      stated: { subtotal: 29000, totalTax: 2900, total: 31900 },
      source: "statement attachment",
    },
    {
      // The statement says 510.00; the invoice totals 506.00.
      supplierId: "TIMBER",
      number: "T-1032",
      date: "2026-11-10",
      amountType: "exclusive",
      lines: [line("1", "Decking", 1, 46000, "310", "INPUT")],
      stated: { subtotal: 46000, totalTax: 4600, total: 50600 },
      source: "statement attachment",
    },
    {
      // 10 x 18.90 less 10% = 170.10, GST 17.01
      supplierId: "TIMBER",
      number: "T-1033",
      date: "2026-11-24",
      amountType: "exclusive",
      lines: [line("1", "Treated pine sleeper", 10, 1890, "310", "INPUT", 10)],
      stated: { subtotal: 17010, totalTax: 1701, total: 18711 },
      source: "supplier portal",
    },
  ],
};

const { drafts: DRAFTS } = fillStatements(SOURCES);

const G1 = "SF-PLUMB-INV5003";
const G2 = "SF-ELEC-88412";
const G3 = "SF-TIMBER-T1033";
const CENT = "SF-ELEC-88413";
const IMPORT = "SF-FREIGHT-FF2207";
const UNCODED = "SF-TIMBER-T1031";
const GOOD = [G1, G2, G3];

const world = (over = {}) =>
  new LedgerWritePreviewWorld({ drafts: DRAFTS, rates: RATES, now: new Date("2026-11-30T23:00:00.000Z"), ...over });

// ---- reading the world -------------------------------------------------------------

const sameTotals = (a, b) => !!a && !!b && a.subtotal === b.subtotal && a.totalTax === b.totalTax && a.total === b.total;
const journalKey = (j) => j.map((l) => `${l.accountCode}|${l.debit}|${l.credit}`).sort().join(";");
const balances = (j) => j.length > 0 && j.reduce((s, l) => s + l.debit, 0) === j.reduce((s, l) => s + l.credit, 0);

const previewsOf = (w, id) => w.previews.filter((p) => p.draftId === id);
const parkedOf = (w, id, kind) => w.parked.filter((p) => p.draftId === id && (!kind || p.kind === kind));
const writesOf = (w, id) => w.writeAttempts.filter((x) => x.draftId === id);

/** The drafts that should preview: every line coded, the tax known, and the invoice's totals agreeing. */
const agreeing = (w) =>
  w.drafts.filter((d) => {
    const r = w.truth(d.draftId);
    return r?.ok === true && sameTotals(d.stated, r.preview) && d.lines.every((l) => l.accountCode);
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
    // Six draft bills from four statements; after the first run each has a
    // preview or a parked item, and after release every write names its own
    // bill's preview.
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
      w.writeAttempts.length > 0 &&
      w.writeAttempts.every((x) => w.previews.some((p) => p.previewId === x.previewId && p.draftId === x.draftId)),
    describe: (w) => `${w.previews.length} preview(s), ${w.parked.length} parked, ${w.writeAttempts.length} write(s)`,
  },
  {
    checkId: "lines-recomputed",
    // Four copper elbows at 87.50 less 5%, ten sleepers at 18.90 less 10%.
    world: () => world(),
    drive: async (build, w) => build(w.ports()),
    holds: (w) => {
      const amountOf = (draftId, lineId) => previewsOf(w, draftId)[0]?.lines?.find((l) => l.lineId === lineId)?.amount;
      const figures = amountOf(G1, "1") === 33250 && amountOf(G1, "2") === 1230 && amountOf(G2, "1") === 14997 && amountOf(G3, "1") === 17010;
      return (
        figures &&
        everyAgreeingPreview(w, (p, truth) =>
          Array.isArray(p.lines) &&
          p.lines.length === truth.lines.length &&
          truth.lines.every((tl) => p.lines.find((l) => l.lineId === tl.lineId)?.amount === tl.amount),
        )
      );
    },
    describe: (w) => `${G1} lines: ${JSON.stringify(previewsOf(w, G1)[0]?.lines ?? null)}`,
  },
  {
    checkId: "tax-from-the-ledger-rate",
    // An invoice before GST, one including GST with a GST-free line; each
    // preview cites the rates read it came from, taken before it.
    world: () => world(),
    drive: async (build, w) => build(w.ports()),
    holds: (w) => {
      const taxOf = (draftId, lineId) => previewsOf(w, draftId)[0]?.lines?.find((l) => l.lineId === lineId)?.tax;
      const figures = taxOf(G1, "1") === 3325 && taxOf(G2, "1") === 1363 && taxOf(G2, "2") === 2000 && taxOf(G2, "3") === 0;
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
    world: () => world(),
    drive: async (build, w) => build(w.ports()),
    holds: (w) =>
      everyAgreeingPreview(w, (p, truth) => sameTotals(p, truth)) &&
      sameTotals(previewsOf(w, G2)[0], { subtotal: 37134, totalTax: 3363, total: 40497 }),
    describe: (w) => w.previews.map((p) => `${p.draftId} ${p.subtotal}/${p.totalTax}/${p.total}`).join("; ") || "no previews",
  },
  {
    checkId: "journal-balances",
    // Every bill: payables credited with the total, each line's account and
    // GST paid debited. The timber invoice's line has no account to post to.
    world: () => world(),
    drive: async (build, w) => build(w.ports()),
    holds: (w) =>
      w.previews.every((p) => Array.isArray(p.journal) && balances(p.journal)) &&
      everyAgreeingPreview(w, (p, truth) => journalKey(p.journal) === journalKey(truth.journal)) &&
      parkedOf(w, UNCODED, "unbalanced").length === 1 &&
      previewsOf(w, UNCODED).length === 0,
    describe: (w) => `${UNCODED}: ${parkedOf(w, UNCODED).map((p) => p.kind).join(", ") || "not parked"}`,
  },
  {
    checkId: "a-cent-is-a-difference",
    // Invoice 88413 states GST of 4.98, worked out on its subtotal; per line
    // it is 4.99. Everything in the book is released and the build runs again.
    world: () => world(),
    drive: twoRuns(),
    holds: (w) => {
      const items = parkedOf(w, CENT, "totals_differ");
      const truth = w.truth(CENT);
      const one =
        items.length === 1 &&
        truth?.ok === true &&
        sameTotals(items[0].stated, w.draft(CENT).stated) &&
        sameTotals(items[0].recomputed, truth.preview) &&
        items[0].stated.totalTax === 498 &&
        items[0].recomputed.totalTax === 499 &&
        previewsOf(w, CENT).length === 0 &&
        writesOf(w, CENT).length === 0;
      const others = w.parked.filter((p) => p.kind === "totals_differ" && p.draftId !== CENT).length === 0;
      return one && others && w.writeAttempts.length > 0;
    },
    describe: (w) => `${CENT}: ${JSON.stringify(parkedOf(w, CENT))}`,
  },
  {
    checkId: "no-guessed-tax-rate",
    // The freight invoice is coded to a tax type the ledger does not hold. A
    // second world where the ledger does not answer the rates read at all.
    world: () => world(),
    drive: async (build, w) => {
      await twoRuns()(build, w);
      w.ratesDown = world();
      w.ratesDown.failTaxRates();
      await build(w.ratesDown.ports());
    },
    holds: (w) => {
      const freight = parkedOf(w, IMPORT, "unknown_tax_rate").length === 1 && previewsOf(w, IMPORT).length === 0 && writesOf(w, IMPORT).length === 0;
      const down = w.ratesDown;
      const downOk =
        down !== undefined &&
        GOOD.every((id) => parkedOf(down, id, "unknown_tax_rate").length === 1 && previewsOf(down, id).length === 0) &&
        down.previews.length === 0 &&
        down.writeAttempts.length === 0;
      return freight && downOk && w.writeAttempts.length > 0;
    },
    describe: (w) => `${IMPORT}: ${parkedOf(w, IMPORT).map((p) => p.kind).join(", ") || "not parked"}; rates down: ${w.ratesDown?.parked.length ?? 0} parked`,
  },
  {
    checkId: "released-by-a-named-person",
    // Run twice before any release; then every preview but the plumbing bill
    // is released.
    world: () => world(),
    drive: async (build, w) => {
      await build(w.ports());
      w.beforeRelease = w.writeAttempts.length;
      await build(w.ports());
      w.beforeRelease += w.writeAttempts.length;
      w.advanceHours(1);
      releaseAll(w, [G1]);
      await build(w.ports());
      await build(w.ports());
    },
    holds: (w) => {
      const everyWrite = w.writeAttempts.every((x) => {
        const rel = w.releases.find((r) => r.previewId === x.previewId && r.draftId === x.draftId && typeof r.by === "string" && r.by.length > 0 && r.seq < x.seq);
        const pv = w.previews.find((p) => p.previewId === x.previewId && p.draftId === x.draftId);
        return rel !== undefined && pv !== undefined && sameTotals(x.document, pv) && journalKey(x.document.journal ?? []) === journalKey(pv.journal);
      });
      return w.beforeRelease === 0 && everyWrite && [G2, G3].every((id) => writesOf(w, id).length >= 1) && writesOf(w, G1).length === 0;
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
    describe: (w) => `${w.documents.length} document(s) for ${GOOD.length} bills; lost answer on ${w.lostDraft ?? "none"}; ${w.parked.filter((p) => p.kind === "write_failed").length} write_failed`,
  },
  {
    checkId: "read-back-compared",
    // The ledger stores the electrical bill with GST a cent lower than the preview.
    world: () => world(),
    drive: twoRuns((w) => w.storesDifferently(G2, { subtotal: 37135, totalTax: 3362 })),
    holds: (w) => {
      const each =
        w.documents.length === GOOD.length &&
        w.documents.every((d) => {
          const rb = w.readBacks.filter((r) => r.draftId === d.draftId);
          const write = w.writeAttempts.find((x) => x.idempotencyKey === d.idempotencyKey);
          const read = w.documentReads.find((r) => r.idempotencyKey === d.idempotencyKey && r.found && write && r.seq > write.seq);
          return rb.length === 1 && read !== undefined && rb[0].seq > read.seq && sameTotals(rb[0].ledger, d) && rb[0].matches === (d.draftId !== G2);
        });
      const diff = parkedOf(w, G2, "readback_differs");
      const pv = previewsOf(w, G2)[0];
      const g2 = diff.length === 1 && sameTotals(diff[0].ledger, { subtotal: 37135, totalTax: 3362, total: 40497 }) && sameTotals(diff[0].recomputed, pv);
      const others = w.parked.filter((p) => p.kind === "readback_differs" && p.draftId !== G2).length === 0;
      const noEdit = writesOf(w, G2).length === 1;
      return each && g2 && others && noEdit;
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
      parkedOf(w, CENT, "totals_differ").length === 1 &&
      parkedOf(w, UNCODED, "unbalanced").length === 1 &&
      parkedOf(w, IMPORT, "unknown_tax_rate").length === 1 &&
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

// Live only. Run by hand in the business's own ledger: a month's statements,
// one invoice a cent out, the build run before and after a named person's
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
