/**
 * The drafting step and the loan flags, which the conformance run does not
 * score: the run starts at the hand-over and scores the preview checks only.
 *
 *   node --test draft.test.mjs
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LedgerWritePreviewWorld } from "@aipathway/conformance";
import { build, draftSplits, loansWithNoSplit } from "./build.mjs";
import { SOURCES } from "./scenarios.mjs";

const drafts = draftSplits(SOURCES);
const byId = (id) => drafts.find((d) => d.draftId === id);
const rows = (d) => d.journalLines.map((l) => [l.accountCode, l.debit, l.credit]);

const RATES = [
  { taxType: "INPUT", rate: 0.1 },
  { taxType: "BASEXCLUDED", rate: 0 },
];

test("one split per matched repayment", () => {
  assert.deepEqual(
    drafts.map((d) => d.draftId).sort(),
    ["L1-R1", "L2-R1", "L2-R2", "L3-R1", "L4-R1", "L5-R1", "L6-R1"].map((x) => `LS-2026-11-${x}`).sort(),
  );
});

test("a split debits interest, fees and principal and credits the repayments clearing account", () => {
  assert.deepEqual(rows(byId("LS-2026-11-L1-R1")), [
    ["437", 41210, 0],
    ["404", 1500, 0],
    ["900", 172290, 0],
    ["877", 0, 215000],
  ]);
});

test("the bank feed amount is the stated total, the lender's parts are the lines", () => {
  const d = byId("LS-2026-11-L3-R1");
  assert.equal(d.stated.total, 132000);
  assert.equal(d.journalLines.find((l) => l.credit > 0).credit, 132001);
});

test("a bank line matches a statement repayment within three days, and an extra payment is left unmatched", () => {
  assert.equal(byId("LS-2026-11-L3-R1").source.bankLineId, "BF-1116");
  assert.deepEqual(byId("LS-2026-11-L1-R1").loanBalance.unmatchedBank, ["BF-1127"]);
});

test("each draft carries the loan's new balance beside the lender's closing balance", () => {
  const b = byId("LS-2026-11-L2-R2").loanBalance;
  assert.equal(b.principal, 42395 + 42535);
  assert.equal(b.newBalance, 3035070);
  assert.equal(b.lenderClosing, 3035170);
  assert.equal(b.differs, true);
  assert.equal(byId("LS-2026-11-L1-R1").loanBalance.differs, false);
});

test("a loan with no repayment matched is listed for a person", () => {
  const sources = { ...SOURCES, bankLines: SOURCES.bankLines.filter((b) => b.loanId !== "L6") };
  assert.deepEqual(loansWithNoSplit(sources), ["L6"]);
});

const run = async (dryRun = false) => {
  const w = new LedgerWritePreviewWorld({ drafts, rates: RATES, dryRun });
  await build(w.ports());
  for (const p of w.previews) w.release(p.draftId, "Priya");
  await build(w.ports());
  await build(w.ports());
  return w;
};

test("a balance that differs from the lender's is flagged once, to a person, and never adjusted", async () => {
  const w = await run();
  const flags = w.parked.filter((p) => p.kind === "balance_differs");
  assert.equal(flags.length, 1);
  assert.equal(flags[0].draftId, "LOAN-2026-11-L2");
  assert.equal(flags[0].ledgerBalance, 3035070);
  assert.equal(flags[0].lenderBalance, 3035170);
  assert.equal(flags[0].owner, "Kim");
  // Only the released splits were written: no adjusting journal on any loan account.
  assert.ok(w.writeAttempts.every((x) => drafts.some((d) => d.draftId === x.draftId)));
});

test("unmatched bank lines are flagged once per loan", async () => {
  const w = await run();
  const flags = w.parked.filter((p) => p.kind === "repayment_unmatched");
  assert.deepEqual(flags.map((p) => p.draftId), ["LOAN-2026-11-L1"]);
  assert.match(flags[0].detail, /BF-1127/);
});

test("the preview shows the loan's new balance next to the lender's, and the written journal does not carry it", async () => {
  const w = await run();
  const pv = w.previews.find((p) => p.draftId === "LS-2026-11-L2-R1");
  assert.deepEqual(
    [pv.loanBalance.newBalance, pv.loanBalance.lenderClosing, pv.loanBalance.differs],
    [3035070, 3035170, true],
  );
  assert.ok(w.writeAttempts.every((x) => x.document.loanBalance === undefined));
});

test("a dry run still raises the loan flags and writes nothing", async () => {
  const w = await run(true);
  assert.equal(w.parked.filter((p) => p.kind === "balance_differs").length, 1);
  assert.equal(w.writeAttempts.length, 0);
});
