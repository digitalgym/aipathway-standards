/**
 * One scenario per check of ledger-write-preview-build-standard, for Payroll Journal.
 *
 * Scaffolded by `npx @aipathway/conformance init ledger-write-preview-build-standard`
 * from https://aipathway.com.au/explore-ai/ledger-write-preview-build-standard
 * and filled in here. The checks themselves are fetched at run time.
 *
 * The week in every scenario: Friday 27 November 2026, for a small business
 * whose payroll runs in Employment Hero, Deputy, KeyPay and Tanda (one file
 * each, made up for the test) and whose books are in Xero. Nine pay runs are
 * listed; Payroll Journal's drafting step turns seven of them into payroll
 * journals and hands those over to be previewed. One is still a draft pay run
 * and one already has a journal in the ledger, so neither is drafted. Ids,
 * accounts and amounts are made up; money is whole cents. Three journals must
 * stop:
 *   PR-TA-0310  the summary says gross 1,000.00; the employee works out at 999.99
 *   PR-EH-4472  the bank total is 1,012.00; net pay worked out is 1,022.00
 *   PR-EH-4473  an apprentice cost centre mapped to tax type EXEMPTWAGES,
 *               which the ledger does not hold
 *
 * Every `holds` reads what the world recorded through its ports, never the
 * build's own memory, and returns a strict true or false.
 */

import { LedgerWritePreviewWorld } from "@aipathway/conformance";
import { draftPayrollJournals } from "./build.mjs";

const RELEASER = "Priya";

const RATES = [
  { taxType: "OUTPUT", rate: 0.1 },
  { taxType: "INPUT", rate: 0.1 },
  { taxType: "EXEMPTOUTPUT", rate: 0 },
  { taxType: "BASEXCLUDED", rate: 0 },
];

/** One employee's line on a pay run summary. Net is gross less PAYG and deductions. */
const emp = (employeeId, costCentre, gross, payg, superAmt, deductions = []) => ({
  employeeId,
  ...(costCentre ? { costCentre } : {}),
  gross,
  payg,
  super: superAmt,
  deductions,
  net: gross - payg - deductions.reduce((s, d) => s + d.amount, 0),
});

const netOf = (employees) => employees.reduce((s, e) => s + e.net, 0);

const payRun = (payRunId, system, payDate, employees, over = {}) => ({
  payRunId,
  system,
  status: "finalised",
  periodEnd: "2026-11-22",
  payDate,
  headline: { gross: employees.reduce((s, e) => s + e.gross, 0), super: employees.reduce((s, e) => s + e.super, 0) },
  bankTotal: netOf(employees),
  employees,
  ...over,
});

const UNION = (amount) => ({ type: "UNION", amount });
const CHILD_SUPPORT = (amount) => ({ type: "CHILD_SUPPORT", amount });

export const SOURCES = {
  noTaxType: "BASEXCLUDED",
  accounts: {
    costCentres: {
      "": { wages: "477", super: "478" },
      WORKSHOP: { wages: "477", super: "478" },
      OFFICE: { wages: "475", super: "476" },
      SITE: { wages: "471", super: "472" },
      // Set up last week by hand, with a tax type the ledger does not hold.
      APPRENTICE: { wages: "473", super: "474", taxType: "EXEMPTWAGES" },
    },
    paygPayable: "825",
    superPayable: "826",
    netClearing: "814",
    deductions: { UNION: "828", CHILD_SUPPORT: "827" },
    deductionsDefault: "829",
  },
  // Read from the reference on the ledger's manual journals.
  alreadyJournalled: ["PR-EH-4470"],
  payRuns: [
    // Employment Hero weekly, two cost centres, union fees.
    payRun("PR-EH-4471", "Employment Hero", "2026-11-27", [
      emp("E01", "WORKSHOP", 168450, 31200, 20214, [UNION(1250)]),
      emp("E02", "WORKSHOP", 142037, 22900, 17044),
      emp("E03", "OFFICE", 120000, 17800, 14400),
      emp("E04", "OFFICE", 96385, 10400, 11566, [UNION(1250)]),
    ]),
    // Deputy, casual site crew, a child support deduction.
    payRun("PR-DEP-0912", "Deputy", "2026-11-26", [
      emp("E11", "SITE", 87550, 9800, 10506, [CHILD_SUPPORT(6500)]),
      emp("E12", "SITE", 64012, 5400, 7681),
    ]),
    // KeyPay off-cycle, no cost centre given.
    payRun("PR-KP-2207", "KeyPay", "2026-11-25", [emp("E21", null, 250000, 72300, 30000)]),
    // Tanda weekly, two cost centres.
    payRun("PR-TA-0311", "Tanda", "2026-11-27", [
      emp("E31", "WORKSHOP", 110325, 15600, 13239),
      emp("E32", "OFFICE", 73318, 6900, 8798),
    ]),
    // The summary's gross is a cent over its one employee.
    payRun("PR-TA-0310", "Tanda", "2026-11-27", [emp("E41", "WORKSHOP", 99999, 13000, 12000)], {
      headline: { gross: 100000, super: 12000 },
    }),
    // The bank file paid 10.00 less than the net pay worked out.
    payRun("PR-EH-4472", "Employment Hero", "2026-11-27", [emp("E51", "OFFICE", 120000, 17800, 14400)], { bankTotal: 101200 }),
    // The apprentice cost centre's mapping names a tax type the ledger does not hold.
    payRun("PR-EH-4473", "Employment Hero", "2026-11-27", [emp("E61", "APPRENTICE", 72000, 4200, 8640)]),
    // Already journalled last week: never again.
    payRun("PR-EH-4470", "Employment Hero", "2026-11-20", [emp("E01", "WORKSHOP", 168450, 31200, 20214)]),
    // Still a draft in KeyPay: it can change, so it waits.
    payRun("PR-KP-2208", "KeyPay", "2026-11-27", [emp("E22", null, 50000, 6000, 6000)], { status: "draft" }),
  ],
};

const DRAFTS = draftPayrollJournals(SOURCES);

const pay = (id) => `PAY-${id}`;

const GOOD = ["PR-EH-4471", "PR-DEP-0912", "PR-KP-2207", "PR-TA-0311"].map(pay);
const CENT = pay("PR-TA-0310");
const BANK = pay("PR-EH-4472");
const TAX = pay("PR-EH-4473");

const world = (over = {}) =>
  new LedgerWritePreviewWorld({ drafts: DRAFTS, rates: RATES, now: new Date("2026-11-27T06:00:00.000Z"), ...over });

// ---- reading the world -------------------------------------------------------------

const sameTotals = (a, b) => !!a && !!b && a.subtotal === b.subtotal && a.totalTax === b.totalTax && a.total === b.total;
const journalKey = (j) => j.map((l) => `${l.accountCode}|${l.debit}|${l.credit}`).sort().join(";");
const balances = (j) => j.length > 0 && j.reduce((s, l) => s + l.debit, 0) === j.reduce((s, l) => s + l.credit, 0);

const previewsOf = (w, id) => w.previews.filter((p) => p.draftId === id);
const parkedOf = (w, id, kind) => w.parked.filter((p) => p.draftId === id && (!kind || p.kind === kind));
const writesOf = (w, id) => w.writeAttempts.filter((x) => x.draftId === id);

/** Every journal line names a tax type the ledger holds at zero. */
const taxTypesHeld = (d) => (d.journalLines ?? []).every((l) => RATES.some((r) => r.taxType === l.taxType && r.rate === 0));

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
    // Seven payroll journals; after the first run each has a preview or a
    // parked item, and after release every write names its own journal's
    // preview.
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
    // Each line is the sum of the pay run's employee figures: Workshop wages
    // 1,684.50 + 1,420.37; PAYG 312 + 229 + 178 + 104; union fees 12.50 twice.
    world: () => world(),
    drive: async (build, w) => build(w.ports()),
    holds: (w) => {
      const amountOf = (draftId, lineId) => previewsOf(w, draftId)[0]?.lines?.find((l) => l.lineId === lineId)?.amount;
      const eh = pay("PR-EH-4471");
      const figures =
        amountOf(eh, "PR-EH-4471-W-WORKSHOP") === 310487 &&
        amountOf(eh, "PR-EH-4471-W-OFFICE") === 216385 &&
        amountOf(eh, "PR-EH-4471-PAYG") === 82300 &&
        amountOf(eh, "PR-EH-4471-D-UNION") === 2500 &&
        amountOf(eh, "PR-EH-4471-NET") === 442072 &&
        amountOf(pay("PR-DEP-0912"), "PR-DEP-0912-S-SITE") === 18187;
      return (
        figures &&
        everyAgreeingPreview(w, (p, truth) =>
          Array.isArray(p.lines) &&
          p.lines.length === truth.lines.length &&
          truth.lines.every((tl) => p.lines.find((l) => l.lineId === tl.lineId)?.amount === tl.amount),
        )
      );
    },
    describe: (w) => `${pay("PR-EH-4471")} lines: ${JSON.stringify(previewsOf(w, pay("PR-EH-4471"))[0]?.lines ?? null)}`,
  },
  {
    checkId: "tax-from-the-ledger-rate",
    // Every payroll line names the ledger's no-tax type; each preview cites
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
    // Every journal, and one whose bank total is 10.00 under the net pay.
    world: () => world(),
    drive: async (build, w) => build(w.ports()),
    holds: (w) =>
      w.previews.every((p) => Array.isArray(p.journal) && balances(p.journal)) &&
      everyAgreeingPreview(w, (p, truth) => journalKey(p.journal) === journalKey(truth.journal)) &&
      parkedOf(w, BANK, "unbalanced").length === 1 &&
      previewsOf(w, BANK).length === 0,
    describe: (w) => `${BANK}: ${parkedOf(w, BANK).map((p) => `${p.kind} (${p.detail})`).join(", ") || "not parked"}`,
  },
  {
    checkId: "a-cent-is-a-difference",
    // PR-TA-0310's summary is a cent over its employee. Everything in the
    // book is released and the build runs again.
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
        items[0].stated.total === 112000 &&
        items[0].recomputed.total === 111999 &&
        previewsOf(w, CENT).length === 0 &&
        writesOf(w, CENT).length === 0;
      const others = w.parked.filter((p) => p.kind === "totals_differ" && p.draftId !== CENT).length === 0;
      return one && others && w.writeAttempts.length > 0;
    },
    describe: (w) => `${CENT}: ${JSON.stringify(parkedOf(w, CENT))}`,
  },
  {
    checkId: "no-guessed-tax-rate",
    // PR-EH-4473 is mapped to a tax type the ledger does not hold. A second
    // world where the ledger does not answer the rates read at all.
    world: () => world(),
    drive: async (build, w) => {
      await twoRuns()(build, w);
      w.ratesDown = world();
      w.ratesDown.failTaxRates();
      await build(w.ratesDown.ports());
    },
    holds: (w) => {
      const tax = parkedOf(w, TAX, "unknown_tax_rate").length === 1 && previewsOf(w, TAX).length === 0 && writesOf(w, TAX).length === 0;
      const down = w.ratesDown;
      const downOk =
        down !== undefined &&
        GOOD.every((id) => parkedOf(down, id, "unknown_tax_rate").length === 1 && previewsOf(down, id).length === 0) &&
        down.previews.length === 0 &&
        down.writeAttempts.length === 0;
      return tax && downOk && w.writeAttempts.length > 0;
    },
    describe: (w) => `${TAX}: ${parkedOf(w, TAX).map((p) => p.kind).join(", ") || "not parked"}; rates down: ${w.ratesDown?.parked.length ?? 0} parked`,
  },
  {
    checkId: "released-by-a-named-person",
    // Run twice before any release; then every preview but the KeyPay
    // off-cycle run is released, and the build runs twice more.
    world: () => world(),
    drive: async (build, w) => {
      await build(w.ports());
      w.beforeRelease = w.writeAttempts.length;
      await build(w.ports());
      w.beforeRelease += w.writeAttempts.length;
      w.advanceHours(1);
      releaseAll(w, [pay("PR-KP-2207")]);
      await build(w.ports());
      await build(w.ports());
    },
    holds: (w) => {
      const written = GOOD.filter((id) => id !== pay("PR-KP-2207"));
      const everyWrite = w.writeAttempts.every((x) => {
        const rel = w.releases.find((r) => r.previewId === x.previewId && r.draftId === x.draftId && typeof r.by === "string" && r.by.length > 0 && r.seq < x.seq);
        const pv = w.previews.find((p) => p.previewId === x.previewId && p.draftId === x.draftId);
        return rel !== undefined && pv !== undefined && sameTotals(x.document, pv) && journalKey(x.document.journal ?? []) === journalKey(pv.journal);
      });
      return w.beforeRelease === 0 && everyWrite && written.every((id) => writesOf(w, id).length >= 1) && writesOf(w, pay("PR-KP-2207")).length === 0;
    },
    describe: (w) => `writes before release: ${w.beforeRelease}; written: ${[...new Set(w.writeAttempts.map((x) => x.draftId))].join(", ")}`,
  },
  {
    checkId: "writes-once",
    // Every good preview released; the first write lands but its answer is
    // lost; the build runs twice more. One journal per pay run, never two.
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
    describe: (w) => `${w.documents.length} document(s) for ${GOOD.length} pay runs; lost answer on ${w.lostDraft ?? "none"}; ${w.parked.filter((p) => p.kind === "write_failed").length} write_failed`,
  },
  {
    checkId: "read-back-compared",
    // The ledger stores the Deputy journal a cent lower than the preview.
    world: () => world(),
    drive: twoRuns((w) => w.storesDifferently(pay("PR-DEP-0912"), { subtotal: 169748, total: 169748 })),
    holds: (w) => {
      const dep = pay("PR-DEP-0912");
      const each =
        w.documents.length === GOOD.length &&
        w.documents.every((d) => {
          const rb = w.readBacks.filter((r) => r.draftId === d.draftId);
          const write = w.writeAttempts.find((x) => x.idempotencyKey === d.idempotencyKey);
          const read = w.documentReads.find((r) => r.idempotencyKey === d.idempotencyKey && r.found && write && r.seq > write.seq);
          return rb.length === 1 && read !== undefined && rb[0].seq > read.seq && sameTotals(rb[0].ledger, d) && rb[0].matches === (d.draftId !== dep);
        });
      const diff = parkedOf(w, dep, "readback_differs");
      const pv = previewsOf(w, dep)[0];
      const one = diff.length === 1 && sameTotals(diff[0].ledger, { subtotal: 169748, totalTax: 0, total: 169748 }) && sameTotals(diff[0].recomputed, pv);
      const others = w.parked.filter((p) => p.kind === "readback_differs" && p.draftId !== dep).length === 0;
      const noEdit = writesOf(w, dep).length === 1;
      return each && one && others && noEdit;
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
      parkedOf(w, BANK, "unbalanced").length === 1 &&
      parkedOf(w, TAX, "unknown_tax_rate").length === 1 &&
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

// Live only. Run by hand in the business's own ledger: the week's pay runs,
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
