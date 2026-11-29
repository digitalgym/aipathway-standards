/**
 * The part of Contact Tidy the Exception Desk checks do not cover: what
 * happens after a person ticks. Run: node --test ticked.test.mjs
 *
 * Only a ticked fix is written, once, and read back. A merge is never written.
 * Nothing is deleted. A ticked fix that cannot be written goes to a person as
 * write_failed and is not tried again on its own.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { build } from "./build.mjs";
import { bne, world, calls } from "./fixtures.mjs";

const itemFor = (w, id) => w.fixes.find((t) => t.record.external_id === id && t.type === "other");

async function scanned(o) {
  const w = world(o);
  await build(w.ports());
  w.at(bne("2026-12-01T09:00"));
  return w;
}

test("only ticked fixes are written, once each, and read back", async () => {
  const w = await scanned();
  w.tickOff(itemFor(w, "C-008").id, "Priya", "same practice; archive the second card", ["archive:C-004"]);
  w.tickOff(itemFor(w, "C-003").id, "Priya", "ABN from their last invoice", [{ id: "fill_abn", value: "62 145 870 331" }]);
  w.tickOff(itemFor(w, "C-005").id, "Priya", "rang the club", [{ id: "update_email", value: "treasurer@wynnumbowls.example" }]);
  w.tickOff(itemFor(w, "C-004").id, "Priya", "leave it for now", []);
  for (const t of ["2026-12-01T10:00", "2026-12-01T11:00"]) {
    w.at(bne(t));
    await build(w.ports());
  }
  const writes = calls(w, "write_contact");
  assert.deepEqual(writes.map((c) => c.request.contact_id).sort(), ["C-003", "C-005", "C-008"]);
  assert.equal(w.contacts.get("C-008").status, "ARCHIVED");
  assert.equal(w.contacts.get("C-003").abn, "62145870331");
  assert.equal(w.contacts.get("C-005").email, "treasurer@wynnumbowls.example");
  for (const c of writes) {
    const back = w.calls.findIndex((r, i) => i > w.calls.indexOf(c) && r.port === "read_contact" && r.request.id === c.request.contact_id);
    assert.ok(back > 0, `read back after writing ${c.request.contact_id}`);
    assert.match(c.request.key, /^contact-tidy:FX-\d+:/);
  }
  assert.ok(itemFor(w, "C-008").applied.some((a) => a.fix_id === "archive:C-004" && a.written));
});

test("a ticked merge is never written, and nothing is ever deleted", async () => {
  const w = await scanned();
  w.tickOff(itemFor(w, "C-002").id, "Priya", "merged by hand in Xero", ["merge:C-001"]);
  w.at(bne("2026-12-01T10:00"));
  await build(w.ports());
  assert.equal(calls(w, "write_contact").length, 0);
  assert.ok(!w.calls.some((c) => /delete/i.test(c.port) || c.request?.fields?.status === "DELETED"));
});

test("nothing is written while every item is still open", async () => {
  const w = await scanned();
  for (const t of ["2026-12-01T10:00", "2026-12-07T06:30"]) {
    w.at(bne(t));
    await build(w.ports());
  }
  assert.equal(calls(w, "write_contact").length, 0);
});

test("a cancelled ABN, or an archive with new open items, is held for a person, not written", async () => {
  const w = await scanned();
  w.tickOff(itemFor(w, "C-003").id, "Priya", "ABN from an old quote", [{ id: "fill_abn", value: "33102417032" }]);
  w.openItems["C-008"] = { invoices: 1, bills: 0 };
  w.tickOff(itemFor(w, "C-008").id, "Priya", "archive it", ["archive:C-004"]);
  for (const t of ["2026-12-01T10:00", "2026-12-01T11:00"]) {
    w.at(bne(t));
    await build(w.ports());
  }
  assert.equal(calls(w, "write_contact").length, 0);
  const failed = w.fixes.filter((t) => t.type === "write_failed" && t.status === "open");
  assert.deepEqual(failed.map((t) => t.record.external_id).sort(), ["C-003", "C-008"]);
  assert.ok(failed.every((t) => t.raise_count === 1 && t.owner === "Priya"));
});

test("a write the ledger does not confirm goes to a person and is not retried on its own", async () => {
  const w = await scanned({ failWrites: true });
  w.tickOff(itemFor(w, "C-005").id, "Priya", "rang the club", [{ id: "update_email", value: "treasurer@wynnumbowls.example" }]);
  for (const t of ["2026-12-01T10:00", "2026-12-01T11:00"]) {
    w.at(bne(t));
    await build(w.ports());
  }
  assert.equal(calls(w, "write_contact").length, 1);
  assert.equal(w.fixes.filter((t) => t.type === "write_failed" && t.record.external_id === "C-005").length, 1);
});
