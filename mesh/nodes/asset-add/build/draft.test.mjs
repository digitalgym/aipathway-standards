/**
 * The drafting step, which the conformance run does not see: it starts at the
 * hand-over. `node --test draft.test.mjs`
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { draftAssetAdds } from "./build.mjs";
import { SOURCES } from "./scenarios.mjs";

const { drafts, questions, skipped } = draftAssetAdds(SOURCES);
const byId = (id) => drafts.find((d) => d.draftId === id);
const skippedWhy = (docId) => skipped.find((s) => s.docId === docId)?.why;

test("one reclass per asset line over the amount, on an expense account, in the month", () => {
  assert.deepEqual(drafts.map((d) => d.draftId).sort(), ["AA-B1-1", "AA-B2-1", "AA-B3-1", "AA-B8-1", "AA-S1-1", "AA-S2-1"]);
});

test("lines that are not asset adds are left alone, with the reason", () => {
  assert.match(skippedWhy("B4"), /does not look like/);
  assert.match(skippedWhy("B5"), /under the capitalisation amount/);
  assert.match(skippedWhy("B6"), /not an expense account/);
  assert.match(skippedWhy("B9"), /not dated in the month/);
});

test("a line that could be two asset types is a question for a person, not a guess", () => {
  assert.equal(questions.length, 1);
  assert.equal(questions[0].docId, "B7");
  assert.match(questions[0].question, /Computer equipment or Motor vehicles/);
  assert.equal(byId("AA-B7-1"), undefined);
});

test("the reclass debits the fixed asset account and credits the expense account it was coded to", () => {
  assert.deepEqual(
    byId("AA-B2-1").journalLines.map((l) => [l.accountCode, l.debit, l.credit]),
    [["730", 130500, 0], ["412", 0, 130500]],
  );
  assert.deepEqual(
    byId("AA-S2-1").journalLines.map((l) => [l.accountCode, l.debit, l.credit]),
    [["720", 325000, 0], ["449", 0, 325000]],
  );
});

test("a line entered including GST moves its cost before GST, using the GST the ledger stored on it", () => {
  const d = byId("AA-S1-1");
  assert.equal(d.stated.total, 164900 - 14991);
  assert.equal(d.register.cost, 149909);
});

test("the register entry has name, date, cost before GST and type, and leaves method and life blank", () => {
  const r = byId("AA-B1-1").register;
  assert.equal(r.assetName, "Dell laptops");
  assert.equal(r.purchaseDate, "2026-11-04");
  assert.equal(r.cost, 369800);
  assert.equal(r.assetType, "Computer equipment");
  assert.equal(r.depreciationMethod, null);
  assert.equal(r.effectiveLife, null);
  assert.match(r.note, /left blank for the accountant/);
});

test("a split the person keyed is used as keyed, and only the asset side goes on the register", () => {
  const d = byId("AA-B8-1");
  assert.equal(d.journalLines.length, 2);
  assert.equal(d.register.cost, 210000);
});

test("every reclass line names the ledger's no-tax type", () => {
  for (const d of drafts) for (const l of d.journalLines) assert.equal(l.taxType, "BASEXCLUDED");
});
