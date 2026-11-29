/**
 * The drafting step, which the conformance run does not see: it starts at the
 * hand-over. `node --test draft.test.mjs`
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { draftPayrollJournals } from "./build.mjs";
import { SOURCES } from "./scenarios.mjs";

const drafts = draftPayrollJournals(SOURCES);
const byId = (id) => drafts.find((d) => d.draftId === `PAY-${id}`);
const debits = (d) => d.journalLines.reduce((s, l) => s + l.debit, 0);
const credits = (d) => d.journalLines.reduce((s, l) => s + l.credit, 0);
const rows = (d) => d.journalLines.map((l) => [l.accountCode, l.debit, l.credit]);

test("one journal per finalised pay run not yet journalled", () => {
  assert.deepEqual(
    drafts.map((d) => d.draftId).sort(),
    ["PR-DEP-0912", "PR-EH-4471", "PR-EH-4472", "PR-EH-4473", "PR-KP-2207", "PR-TA-0310", "PR-TA-0311"].map((x) => `PAY-${x}`).sort(),
  );
});

test("a pay run already journalled, by its id, is never drafted again", () => {
  assert.equal(byId("PR-EH-4470"), undefined);
});

test("a draft pay run waits until it is finalised", () => {
  assert.equal(byId("PR-KP-2208"), undefined);
});

test("wages and super by cost centre; PAYG, super, deductions and net wages on the other side", () => {
  assert.deepEqual(rows(byId("PR-EH-4471")), [
    ["477", 310487, 0],
    ["478", 37258, 0],
    ["475", 216385, 0],
    ["476", 25966, 0],
    ["825", 0, 82300],
    ["826", 0, 63224],
    ["828", 0, 2500],
    ["814", 0, 442072],
  ]);
});

test("the net wages line is the pay run's bank total", () => {
  for (const run of SOURCES.payRuns) {
    const d = byId(run.payRunId);
    if (d) assert.equal(d.journalLines.find((l) => l.lineId.endsWith("-NET")).credit, run.bankTotal);
  }
});

test("a pay run whose net pay equals its bank total balances; one that does not, does not", () => {
  for (const id of ["PR-EH-4471", "PR-DEP-0912", "PR-KP-2207", "PR-TA-0311", "PR-TA-0310"]) assert.equal(debits(byId(id)), credits(byId(id)), id);
  assert.notEqual(debits(byId("PR-EH-4472")), credits(byId("PR-EH-4472")));
});

test("a pay run with no cost centre uses the default wages and super accounts", () => {
  assert.deepEqual(rows(byId("PR-KP-2207")), [
    ["477", 250000, 0],
    ["478", 30000, 0],
    ["825", 0, 72300],
    ["826", 0, 30000],
    ["814", 0, 177700],
  ]);
});

test("the stated total is the pay run summary's gross plus super, and the reference is the pay run id", () => {
  assert.equal(byId("PR-TA-0310").stated.total, 112000);
  for (const d of drafts) assert.equal(d.reference, d.draftId.replace(/^PAY-/, ""));
});

test("every line names the ledger's no-tax type unless the cost centre mapping names another", () => {
  for (const d of drafts)
    for (const l of d.journalLines)
      assert.equal(l.taxType, l.lineId.includes("APPRENTICE") ? "EXEMPTWAGES" : "BASEXCLUDED");
});
