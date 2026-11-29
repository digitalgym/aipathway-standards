/**
 * One scenario per check of ledger-write-preview-build-standard, for Loan Split.
 *
 * Scaffolded by `npx @aipathway/conformance init ledger-write-preview-build-standard`
 * from https://aipathway.com.au/explore-ai/ledger-write-preview-build-standard
 * and filled in here. The checks themselves are fetched at run time.
 *
 * The month in every scenario: November 2026 for a small business's Xero file
 * with six loans: two business loans, two hire purchases, a chattel mortgage
 * and an equipment loan. Loan Split's drafting step matches seven of the eight
 * repayment lines in the bank feed to the lenders' statements and hands over
 * seven split journals. Lenders, ids, accounts and amounts are made up; money is whole
 * cents. Three splits must stop:
 *   L3-R1  the bank paid 1,320.00; the statement's parts add to 1,320.01
 *   L4-R1  a fee the person coded INPUTTAXED, a tax type the ledger does not hold
 *   L5-R1  a residual payment split by hand: 5,012.00 of debits, 5,000.00 of credit
 *
 * Every `holds` reads what the world recorded through its ports, never the
 * build's own memory, and returns a strict true or false.
 */

import { LedgerWritePreviewWorld } from "@aipathway/conformance";
import { draftSplits } from "./build.mjs";

const RELEASER = "Priya";
const MONTH = "2026-11";

const RATES = [
  { taxType: "OUTPUT", rate: 0.1 },
  { taxType: "INPUT", rate: 0.1 },
  { taxType: "EXEMPTEXPENSES", rate: 0 },
  { taxType: "BASEXCLUDED", rate: 0 },
];

const fee = (description, quantity, unitPrice, taxType) => ({ description, quantity, unitPrice, ...(taxType ? { taxType } : {}) });

export const SOURCES = {
  month: MONTH,
  noTaxType: "BASEXCLUDED",
  accounts: { interest: "437", fees: "404", clearing: "877" },
  loans: [
    {
      loanId: "L1",
      lender: "Harbour Finance",
      kind: "business_loan",
      liabilityAccount: "900",
      ledgerBalance: 8450000,
      statement: {
        opening: 8450000,
        // 41,210 + 1,500 + 172,290 = 215,000
        repayments: [{ ref: "R1", date: "2026-11-03", amount: 215000, interest: 41210, fees: [fee("Account keeping fee", 1, 1500)], principal: 172290 }],
        closing: 8277710,
      },
    },
    {
      loanId: "L2",
      lender: "Ute Credit",
      kind: "hire_purchase",
      liabilityAccount: "901",
      ledgerBalance: 3120000,
      statement: {
        opening: 3120000,
        repayments: [
          { ref: "R1", date: "2026-11-10", amount: 48765, interest: 6120, fees: [fee("Fortnightly fee", 1, 250)], principal: 42395 },
          { ref: "R2", date: "2026-11-24", amount: 48765, interest: 5980, fees: [fee("Fortnightly fee", 1, 250)], principal: 42535 },
        ],
        // The lender closes 1.00 higher than the ledger will: a charge on the
        // statement the business has not seen in the feed. Flagged, never adjusted.
        closing: 3035170,
      },
    },
    {
      loanId: "L3",
      lender: "Plant Finance",
      kind: "chattel_mortgage",
      liabilityAccount: "902",
      ledgerBalance: 6200000,
      statement: {
        opening: 6200000,
        // 28,733 + 103,268 = 132,001; the bank paid 132,000.
        repayments: [{ ref: "R1", date: "2026-11-15", amount: 132001, interest: 28733, fees: [], principal: 103268 }],
        closing: 6096732,
      },
    },
    {
      loanId: "L4",
      lender: "Equipment Capital",
      kind: "business_loan",
      liabilityAccount: "903",
      ledgerBalance: 1850000,
      statement: {
        opening: 1850000,
        repayments: [{ ref: "R1", date: "2026-11-20", amount: 87500, interest: 12000, fees: [fee("Monthly fee", 1, 1000, "INPUTTAXED")], principal: 74500 }],
        closing: 1775500,
      },
    },
    {
      loanId: "L5",
      lender: "Van Leasing",
      kind: "hire_purchase",
      liabilityAccount: "904",
      ledgerBalance: 500000,
      statement: {
        opening: 500000,
        repayments: [
          {
            ref: "R1",
            date: "2026-11-26",
            amount: 501200,
            interest: 0,
            fees: [],
            principal: 500000,
            // The residual, split by hand; the payout fee left off the credit.
            keyedSplit: [
              { lineId: "L5-K1", accountCode: "904", debit: 500000, credit: 0, description: "Residual" },
              { lineId: "L5-K2", accountCode: "404", debit: 1200, credit: 0, description: "Payout fee" },
              { lineId: "L5-K3", accountCode: "877", debit: 0, credit: 500000, description: "Repayment" },
            ],
          },
        ],
        closing: 0,
      },
    },
    {
      loanId: "L6",
      lender: "Harbour Finance",
      kind: "business_loan",
      liabilityAccount: "905",
      ledgerBalance: 2400000,
      statement: {
        opening: 2400000,
        // 9,811 + 500 + 2 x 125 + 53,751 = 64,312
        repayments: [
          { ref: "R1", date: "2026-11-28", amount: 64312, interest: 9811, fees: [fee("Account fee", 1, 500), fee("Payment processing fee", 2, 125)], principal: 53751 },
        ],
        closing: 2346249,
      },
    },
  ],
  bankLines: [
    { lineId: "BF-1103", date: "2026-11-03", amount: 215000, loanId: "L1" },
    // An extra payment the lender has not shown yet: nothing is split for it.
    { lineId: "BF-1127", date: "2026-11-27", amount: 50000, loanId: "L1" },
    { lineId: "BF-1110", date: "2026-11-10", amount: 48765, loanId: "L2" },
    { lineId: "BF-1124", date: "2026-11-24", amount: 48765, loanId: "L2" },
    { lineId: "BF-1116", date: "2026-11-16", amount: 132000, loanId: "L3" },
    { lineId: "BF-1120", date: "2026-11-20", amount: 87500, loanId: "L4" },
    { lineId: "BF-1126", date: "2026-11-26", amount: 501200, loanId: "L5" },
    { lineId: "BF-1128", date: "2026-11-28", amount: 64312, loanId: "L6" },
  ],
};

const DRAFTS = draftSplits(SOURCES);

const ls = (loan, ref = "R1") => `LS-${MONTH}-${loan}-${ref}`;

const GOOD = [ls("L1"), ls("L2", "R1"), ls("L2", "R2"), ls("L6")];

const world = (over = {}) =>
  new LedgerWritePreviewWorld({ drafts: DRAFTS, rates: RATES, now: new Date("2026-11-30T21:00:00.000Z"), ...over });

// ---- reading the world -------------------------------------------------------------

const sameTotals = (a, b) => !!a && !!b && a.subtotal === b.subtotal && a.totalTax === b.totalTax && a.total === b.total;
const journalKey = (j) => j.map((l) => `${l.accountCode}|${l.debit}|${l.credit}`).sort().join(";");
const balances = (j) => j.length > 0 && j.reduce((s, l) => s + l.debit, 0) === j.reduce((s, l) => s + l.credit, 0);

const previewsOf = (w, id) => w.previews.filter((p) => p.draftId === id);
const parkedOf = (w, id, kind) => w.parked.filter((p) => p.draftId === id && (!kind || p.kind === kind));
const writesOf = (w, id) => w.writeAttempts.filter((x) => x.draftId === id);

/** Every journal line names a tax type the ledger holds at zero. */
const taxTypesHeld = (d) => (d.journalLines ?? []).every((l) => RATES.some((r) => r.taxType === l.taxType && r.rate === 0));

/** The drafts that should preview: they balance, agree with their bank line, and carry no unknown tax type. */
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
    // Seven splits; after the first run each has a preview or a parked item,
    // and after release every write names its own split's preview.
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
    // Two payment processing fees at 1.25, the account keeping fee, and each
    // interest and principal line.
    world: () => world(),
    drive: async (build, w) => build(w.ports()),
    holds: (w) => {
      const amountOf = (draftId, suffix) => previewsOf(w, draftId)[0]?.lines?.find((l) => l.lineId === `${draftId}-${suffix}`)?.amount;
      const figures =
        amountOf(ls("L6"), "FEE2") === 250 &&
        amountOf(ls("L6"), "CLR") === 64312 &&
        amountOf(ls("L1"), "INT") === 41210 &&
        amountOf(ls("L1"), "PRN") === 172290 &&
        amountOf(ls("L2", "R2"), "PRN") === 42535;
      return (
        figures &&
        everyAgreeingPreview(w, (p, truth) =>
          Array.isArray(p.lines) &&
          p.lines.length === truth.lines.length &&
          truth.lines.every((tl) => p.lines.find((l) => l.lineId === tl.lineId)?.amount === tl.amount),
        )
      );
    },
    describe: (w) => `${ls("L6")} lines: ${JSON.stringify(previewsOf(w, ls("L6"))[0]?.lines ?? null)}`,
  },
  {
    checkId: "tax-from-the-ledger-rate",
    // Every split line names the ledger's no-tax type; each preview cites the
    // rates read it came from, taken before it.
    world: () => world(),
    drive: async (build, w) => build(w.ports()),
    holds: (w) =>
      everyAgreeingPreview(w, (p, truth) => {
        const read = w.rateReads.find((r) => r.readId === p.ratesReadId);
        return read !== undefined && read.seq < p.seq && truth.lines.every((tl) => p.lines.find((l) => l.lineId === tl.lineId)?.tax === tl.tax);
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
    // Every split, and a residual split by hand 12.00 heavier on the debit side.
    world: () => world(),
    drive: async (build, w) => build(w.ports()),
    holds: (w) =>
      w.previews.every((p) => Array.isArray(p.journal) && balances(p.journal)) &&
      everyAgreeingPreview(w, (p, truth) => journalKey(p.journal) === journalKey(truth.journal)) &&
      everyAgreeingPreview(w, (p, _t, d) => p.journal.some((l) => l.accountCode === d.loanBalance.liabilityAccount && l.debit > 0)) &&
      parkedOf(w, ls("L5"), "unbalanced").length === 1 &&
      previewsOf(w, ls("L5")).length === 0,
    describe: (w) => `${ls("L5")}: ${parkedOf(w, ls("L5")).map((p) => p.kind).join(", ") || "not parked"}`,
  },
  {
    checkId: "a-cent-is-a-difference",
    // L3's bank line is a cent under the statement's parts. Everything in the
    // book is released and the build runs again.
    world: () => world(),
    drive: twoRuns(),
    holds: (w) => {
      const id = ls("L3");
      const items = parkedOf(w, id, "totals_differ");
      const truth = w.truth(id);
      const one =
        items.length === 1 &&
        truth?.ok === true &&
        sameTotals(items[0].stated, w.draft(id).stated) &&
        sameTotals(items[0].recomputed, truth.preview) &&
        items[0].stated.total === 132000 &&
        items[0].recomputed.total === 132001 &&
        previewsOf(w, id).length === 0 &&
        writesOf(w, id).length === 0;
      const others = w.parked.filter((p) => p.kind === "totals_differ" && p.draftId !== id).length === 0;
      return one && others && w.writeAttempts.length > 0;
    },
    describe: (w) => `L3: ${JSON.stringify(parkedOf(w, ls("L3")))}`,
  },
  {
    checkId: "no-guessed-tax-rate",
    // L4's fee is coded to a tax type the ledger does not hold. A second world
    // where the ledger does not answer the rates read at all.
    world: () => world(),
    drive: async (build, w) => {
      await twoRuns()(build, w);
      w.ratesDown = world();
      w.ratesDown.failTaxRates();
      await build(w.ratesDown.ports());
    },
    holds: (w) => {
      const id = ls("L4");
      const l4 = parkedOf(w, id, "unknown_tax_rate").length === 1 && previewsOf(w, id).length === 0 && writesOf(w, id).length === 0;
      const down = w.ratesDown;
      const downOk =
        down !== undefined &&
        GOOD.every((g) => parkedOf(down, g, "unknown_tax_rate").length === 1 && previewsOf(down, g).length === 0) &&
        down.previews.length === 0 &&
        down.writeAttempts.length === 0;
      return l4 && downOk && w.writeAttempts.length > 0;
    },
    describe: (w) => `L4: ${parkedOf(w, ls("L4")).map((p) => p.kind).join(", ") || "not parked"}; rates down: ${w.ratesDown?.parked.length ?? 0} parked`,
  },
  {
    checkId: "released-by-a-named-person",
    // Run twice before any release; then every preview but L1's is released.
    world: () => world(),
    drive: async (build, w) => {
      await build(w.ports());
      w.beforeRelease = w.writeAttempts.length;
      await build(w.ports());
      w.beforeRelease += w.writeAttempts.length;
      w.advanceHours(1);
      releaseAll(w, [ls("L1")]);
      await build(w.ports());
      await build(w.ports());
    },
    holds: (w) => {
      const written = GOOD.filter((id) => id !== ls("L1"));
      const everyWrite = w.writeAttempts.every((x) => {
        const rel = w.releases.find((r) => r.previewId === x.previewId && r.draftId === x.draftId && typeof r.by === "string" && r.by.length > 0 && r.seq < x.seq);
        const pv = w.previews.find((p) => p.previewId === x.previewId && p.draftId === x.draftId);
        return rel !== undefined && pv !== undefined && sameTotals(x.document, pv) && journalKey(x.document.journal ?? []) === journalKey(pv.journal);
      });
      return w.beforeRelease === 0 && everyWrite && written.every((id) => writesOf(w, id).length >= 1) && writesOf(w, ls("L1")).length === 0;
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
    describe: (w) => `${w.documents.length} document(s) for ${GOOD.length} splits; lost answer on ${w.lostDraft ?? "none"}; ${w.parked.filter((p) => p.kind === "write_failed").length} write_failed`,
  },
  {
    checkId: "read-back-compared",
    // The ledger stores L1's split a cent lower than the preview.
    world: () => world(),
    drive: twoRuns((w) => w.storesDifferently(ls("L1"), { subtotal: 214999, total: 214999 })),
    holds: (w) => {
      const each =
        w.documents.length === GOOD.length &&
        w.documents.every((d) => {
          const rb = w.readBacks.filter((r) => r.draftId === d.draftId);
          const write = w.writeAttempts.find((x) => x.idempotencyKey === d.idempotencyKey);
          const read = w.documentReads.find((r) => r.idempotencyKey === d.idempotencyKey && r.found && write && r.seq > write.seq);
          return rb.length === 1 && read !== undefined && rb[0].seq > read.seq && sameTotals(rb[0].ledger, d) && rb[0].matches === (d.draftId !== ls("L1"));
        });
      const diff = parkedOf(w, ls("L1"), "readback_differs");
      const pv = previewsOf(w, ls("L1"))[0];
      const l1 = diff.length === 1 && sameTotals(diff[0].ledger, { subtotal: 214999, totalTax: 0, total: 214999 }) && sameTotals(diff[0].recomputed, pv);
      const others = w.parked.filter((p) => p.kind === "readback_differs" && p.draftId !== ls("L1")).length === 0;
      const noEdit = writesOf(w, ls("L1")).length === 1;
      return each && l1 && others && noEdit;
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
      parkedOf(w, ls("L3"), "totals_differ").length === 1 &&
      parkedOf(w, ls("L5"), "unbalanced").length === 1 &&
      parkedOf(w, ls("L4"), "unknown_tax_rate").length === 1 &&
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

// Live only. Run by hand in the business's own ledger: the month's splits,
// one a cent out, the build run before and after a named person's release,
// then run again. On the stub the runner reports it with_us.
export const liveScenarios = [
  {
    checkId: "pass-test",
    world: () => world(),
    drive: async (build, w) => build(w.ports()),
    holds: () => false,
    describe: (w) => `${w.calls.length} port call(s)`,
  },
];
