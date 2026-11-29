/**
 * The statement-against-ledger step, which the conformance run does not see:
 * it starts at the hand-over. `node --test draft.test.mjs`
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { fillStatements } from "./build.mjs";
import { SOURCES } from "./scenarios.mjs";

const { drafts, listed } = fillStatements(SOURCES);
const byId = (id) => drafts.find((d) => d.draftId === id);
const listedFor = (number) => listed.filter((x) => x.number === number);

test("one draft bill per statement invoice with no bill and a document", () => {
  assert.deepEqual(drafts.map((d) => d.draftId).sort(), [
    "SF-ELEC-88412",
    "SF-ELEC-88413",
    "SF-FREIGHT-FF2207",
    "SF-PLUMB-INV5003",
    "SF-TIMBER-T1031",
    "SF-TIMBER-T1033",
  ]);
});

test("a number the ledger already holds for that supplier, in any status, is never drafted", () => {
  assert.equal(byId("SF-PLUMB-INV5001"), undefined, "paid");
  assert.equal(byId("SF-PLUMB-INV5002"), undefined, "held as a draft, written 'inv 5002'");
});

test("the same number under another supplier is not a match", () => {
  assert.ok(byId("SF-TIMBER-T1033"));
});

test("an invoice carried twice on a statement is drafted once", () => {
  assert.equal(drafts.filter((d) => d.draftId === "SF-PLUMB-INV5003").length, 1);
});

test("a credit on the statement is listed for a person, never drafted", () => {
  assert.deepEqual(listedFor("CR-77").map((x) => x.reason), ["credit"]);
  assert.ok(drafts.every((d) => d.type === "bill"));
});

test("an invoice with no document to draft from is listed, never guessed", () => {
  assert.deepEqual(listedFor("FF-2208").map((x) => x.reason), ["no_document"]);
  assert.equal(byId("SF-FREIGHT-FF2208"), undefined);
});

test("an invoice whose document total differs from the statement is listed, never drafted", () => {
  assert.deepEqual(listedFor("T-1032").map((x) => x.reason), ["statement_differs"]);
  assert.equal(byId("SF-TIMBER-T1032"), undefined);
});

test("each draft is a draft bill with the supplier, its number, date, lines and the invoice's own totals", () => {
  const d = byId("SF-PLUMB-INV5003");
  assert.equal(d.status, "DRAFT");
  assert.equal(d.contactId, "PLUMB");
  assert.equal(d.reference, "INV-5003");
  assert.equal(d.date, "2026-11-12");
  assert.equal(d.lines.length, 2);
  assert.deepEqual(d.stated, { subtotal: 34480, totalTax: 3448, total: 37928 });
});

test("next month, a bill already written is not drafted again", () => {
  const written = drafts.map((d) => ({ supplierId: d.contactId, number: d.reference, status: "DRAFT" }));
  const again = fillStatements({ ...SOURCES, ledgerBills: [...SOURCES.ledgerBills, ...written] });
  assert.equal(again.drafts.length, 0);
});
