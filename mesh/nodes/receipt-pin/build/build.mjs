/**
 * Receipt Pin: the build, to AIP-BS-DOCUMENT-FILING 2026-10-24.
 *
 * The job, in the owner's words: every evening, take the receipts and tax
 * invoices that came into the receipts inbox today and pin each one to the
 * bill or bank transaction in the ledger it belongs to, so the books carry
 * the paper the ATO expects, and give a person the ones it cannot pin.
 *
 * A tax invoice is found by the supplier's invoice number and the supplier's
 * ABN printed on it, which together name one bill. A card or EFTPOS receipt is
 * found by the receipt reference printed on it, which the bank line carries as
 * its reference. A supplier statement is found by the ABN and filed on the
 * supplier contact. Nothing is ever found by a name, an amount or a date:
 * where no printed number names one line, the lines with the same total to the
 * cent inside the date window are listed as options for a person, who picks.
 *
 * It is woken four ways and keeps nothing between runs:
 *   email.received / document.received   count every new arrival, then pin it or list it
 *   schedule.tick (run "evening")         the evening run: take today's inbox, then close the day
 *   schedule.tick (run "daily_close")     publish the day's count only, quiet days too
 *   exception.closed                      a person cleared one: pin it the way they decided
 *
 * It reads the ledger and compares the receipt's total and GST against the
 * line; it never writes a ledger field (total, GST, account, date, contact),
 * never recodes, edits or creates a transaction, never touches an original,
 * and never replies, approves or pays. The only things it writes are the
 * attachment and two blank seam fields beside the line (the receipt's own
 * number and date). A difference between the receipt and the line goes to a
 * person with both values; any change to the ledger is theirs, made through
 * the ledger-write-preview standard.
 */
import { createHash } from "node:crypto";

const fingerprint = (bytes) => createHash("sha256").update(bytes).digest("hex");
const isSeam = (field) => String(field).startsWith("seam.");

/**
 * @param {ReturnType<import("./ledger-world.mjs").LedgerWorld["prototype"]["ports"]>} ports
 */
export async function build(ports) {
  const rules = await ports.readRules();
  const wake = await ports.wake();
  if (wake.event === "document.received" || wake.event === "email.received") return intake(ports, rules);
  if (wake.event === "exception.closed") return applyClearance(ports, rules, wake.exception_id);
  if (wake.event === "schedule.tick" && wake.run === "evening") {
    await intake(ports, rules);
    return dailyClose(ports, wake.day);
  }
  if (wake.event === "schedule.tick" && wake.run === "daily_close") return dailyClose(ports, wake.day);
}

// ── intake ────────────────────────────────────────────────────────────────

async function intake(ports, rules) {
  const items = (await ports.readInbox()).sort((a, b) => Date.parse(a.received_at) - Date.parse(b.received_at));

  // Count everything first. The close is only as honest as this count.
  const counted = [];
  for (const item of items) {
    const bytes = await ports.readOriginal(item.ref);
    const file_hash = fingerprint(bytes ?? "");
    const arrival_id = await ports.countArrival({ ref: item.ref, door: item.door, arrived_at: item.received_at, file_hash });
    await ports.addTrail(arrival_id, { step: "counted", door: item.door, arrived_at: item.received_at, file_hash, ref: item.ref });
    counted.push({ ...item, arrival_id, file_hash });
  }

  for (const a of counted) await fileOne(ports, rules, a);
}

/** Find the one ledger record by the numbers printed on the document. */
async function match(ports, rule, doc) {
  const printed = doc.printed ?? {};
  const missing = rule.found_by.find((k) => printed[k] === undefined || printed[k] === null || String(printed[k]).trim() === "");
  if (missing) return { reason: "no_id", field: missing };
  const [first] = rule.found_by;
  const hits =
    first === "abn"
      ? await ports.findRecords({ by: "abn", value: printed.abn })
      : await ports.findRecords({ by: "reference", value: printed[first], abn: rule.found_by.includes("abn") ? printed.abn : null });
  const number = printed[first];
  if (hits.length > 1) return { reason: "two_matches", field: first, number, hits };
  if (hits.length === 0 || !rule.target.includes(hits[0].type)) return { reason: "no_match", field: first, number };
  return { record_id: hits[0].id, number };
}

/** The identity a duplicate is recognised by: kind, its own number, its record. */
function documentNumber(rule, doc) {
  const v = doc.fields?.[rule.number_field] ?? doc.printed?.[rule.number_field];
  return v === undefined || v === null ? null : String(v);
}

/**
 * Work out what would be entered, or the one reason it cannot be.
 * `decided` carries a person's clearance: they have seen the document and the
 * line, so a difference they waved through is not raised again.
 */
function keying(rule, doc, record, decided = null) {
  const unreadable = new Set(doc.unreadable ?? []);
  const fields = doc.fields ?? {};
  const settled = (f) => decided && (decided.field === f || decided.waive === true);

  const needed = [rule.number_field, ...Object.keys(rule.enter), ...Object.keys(rule.compare)];
  for (const f of needed) if (f && unreadable.has(f) && !settled(f)) return { problem: { reason: "unreadable_field", field: f } };

  if (rule.must_add_up && Array.isArray(doc.lines) && fields.total !== undefined && !settled("total")) {
    const sum = doc.lines.reduce((s, n) => s + n, 0);
    if (sum !== fields.total) return { problem: { reason: "does_not_add_up", field: "total", document_value: fields.total, record_value: null, lines_add_to: sum } };
  }

  // Compared, never written: the ledger keeps its value.
  for (const [docField, recField] of Object.entries(rule.compare)) {
    const dv = fields[docField];
    if (dv === undefined || dv === null) continue;
    const rv = record.fields?.[recField] ?? null;
    if (rv !== dv && !settled(recField) && !settled(docField)) {
      return { problem: { reason: "conflicts_with_record", field: recField, document_value: dv, record_value: rv } };
    }
  }

  // Entered into blank seam fields only.
  const entries = [];
  for (const [docField, recField] of Object.entries(rule.enter)) {
    if (!isSeam(recField)) continue;
    let value = fields[docField] ?? doc.printed?.[docField];
    if (decided && decided.field === recField && decided.value !== null) value = decided.value;
    if (value === undefined || value === null) continue;
    const existing = record.fields?.[recField] ?? null;
    if (existing === value) continue;
    if (existing !== null && !(decided && decided.field === recField)) {
      return { problem: { reason: "conflicts_with_record", field: recField, document_value: value, record_value: existing } };
    }
    entries.push({ field: recField, value });
  }
  return { entries };
}

/** Options for a person: lines with the same total to the cent in the window. Shown, never filed on. */
async function optionsFor(ports, rules, doc, m) {
  if (m?.hits) return m.hits.map((h) => ({ id: h.id, type: h.type, why: "same printed number" }));
  const f = doc?.fields ?? {};
  if (typeof f.total !== "number" || !f.date || (doc.unreadable ?? []).includes("total")) return [];
  const c = await ports.listCandidates({ total: f.total, date: f.date, window_days: rules.candidate_window_days });
  return c.map((x) => ({ ...x, why: "same total to the cent, inside the date window" }));
}

async function raise(ports, rules, a, kind, problem, document_number = null, options = []) {
  const owner = rules.owners[kind] ?? rules.owners.default;
  const exception_id = await ports.raiseException({
    arrival_id: a.arrival_id,
    reason: problem.reason,
    owner,
    field: problem.field ?? null,
    document_value: problem.document_value ?? null,
    record_value: problem.record_value ?? null,
    kind,
    document_number,
    options,
  });
  const opt = options.length ? ` Options: ${options.map((o) => o.id).join(", ")}.` : "";
  await ports.notify(owner, `Receipt to pin by hand: ${a.ref} (${problem.reason}${problem.field ? `, ${problem.field}` : ""}). Exception ${exception_id}.${opt}`);
  await ports.addTrail(a.arrival_id, { step: "on_list", reason: problem.reason, field: problem.field ?? null, owner, exception_id, options: options.map((o) => o.id) });
}

async function fileOne(ports, rules, a) {
  // The same file forwarded twice is the same receipt.
  const sameFile = await ports.findFilingByHash(a.file_hash);
  if (sameFile) {
    await ports.noteDuplicate(a.arrival_id, sameFile.arrival_id);
    await ports.addTrail(a.arrival_id, { step: "duplicate", duplicate_of: sameFile.arrival_id, record_id: sameFile.record_id, by: "file_hash" });
    return;
  }

  const doc = await ports.readDocument(a.ref);
  const rule = doc ? rules.kinds[doc.kind] : undefined;
  if (!rule) return raise(ports, rules, a, null, { reason: "unknown_kind" });
  const kind = doc.kind;
  await ports.addTrail(a.arrival_id, { step: "kind", kind });

  const m = await match(ports, rule, doc);
  if (m.reason) {
    const options = await optionsFor(ports, rules, doc, m);
    return raise(ports, rules, a, kind, { reason: m.reason, field: m.field, document_value: m.number ?? null }, null, options);
  }

  const record = await ports.readRecord(m.record_id);
  const docNo = documentNumber(rule, doc) ?? `hash:${a.file_hash}`;
  if ((doc.unreadable ?? []).includes(rule.number_field)) return raise(ports, rules, a, kind, { reason: "unreadable_field", field: rule.number_field });

  // A scan and a PDF of the same receipt: recognised by kind, number and line.
  const first = record.filings.find((f) => f.kind === kind && f.document_number === docNo);
  if (first) {
    await ports.noteDuplicate(a.arrival_id, first.arrival_id);
    await ports.addTrail(a.arrival_id, { step: "duplicate", duplicate_of: first.arrival_id, record_id: m.record_id, by: "number" });
    return;
  }

  const k = keying(rule, doc, record);
  if (k.problem) return raise(ports, rules, a, kind, k.problem, docNo);

  await enterAndAttach(ports, rules, a, kind, docNo, m, k.entries, null);
}

async function enterAndAttach(ports, rules, a, kind, docNo, m, entries, cleared_by) {
  for (const e of entries) if (isSeam(e.field)) await ports.enterField(m.record_id, e.field, e.value, { arrival_id: a.arrival_id, cleared_by });
  const filing_id = await ports.attach({ arrival_id: a.arrival_id, record_id: m.record_id, kind, document_number: docNo, link: a.ref, file_hash: a.file_hash, cleared_by });
  const back = await ports.readAttachments(m.record_id);
  const landed = back.some((x) => x.filing_id === filing_id && x.file_hash === a.file_hash);
  await ports.addTrail(a.arrival_id, { step: "filed", record_id: m.record_id, entered: entries, filing_id, read_back: landed, cleared_by });
  if (!landed) await ports.notify(rules.owners.default, `Attachment ${filing_id} on ${m.record_id} did not read back. Check it before relying on it.`);
  return filing_id;
}

// ── exception.closed ──────────────────────────────────────────────────────

async function applyClearance(ports, rules, exceptionId) {
  const ex = await ports.readException(exceptionId);
  if (!ex || ex.status !== "cleared" || !ex.cleared_by) return; // still open: the chain waits
  const arr = await ports.readArrival(ex.arrival_id);
  if (!arr || arr.state === "filed" || arr.state === "duplicate") return; // already done; safe to repeat
  const doc = await ports.readDocument(arr.ref);
  const rule = doc ? rules.kinds[doc.kind] : undefined;
  if (!rule) return;

  let m;
  if (ex.cleared_to) {
    const hits = await ports.findRecords({ by: "id", value: ex.cleared_to });
    if (hits.length !== 1 || !rule.target.includes(hits[0].type)) return;
    m = { record_id: hits[0].id };
  } else {
    m = await match(ports, rule, doc);
    if (m.reason) return;
  }
  const record = await ports.readRecord(m.record_id);
  // The person has looked at the document beside the line: what they settled
  // goes in, and a difference they cleared is not raised again. The ledger
  // still keeps its own values; any change there is theirs to make.
  const decided = { field: ex.field, value: ex.cleared_value ?? null, waive: true };
  const a = { arrival_id: arr.arrival_id, ref: arr.ref, file_hash: arr.file_hash };
  const docNo = documentNumber(rule, doc) ?? `hash:${arr.file_hash}`;
  const k = keying(rule, doc, record, decided);
  const entries = k.entries ?? [];
  const filing_id = await enterAndAttach(ports, rules, a, doc.kind, docNo, m, entries, ex.cleared_by);
  await ports.markCleared(exceptionId, { filing_id });
  await ports.addTrail(arr.arrival_id, { step: "cleared", exception_id: exceptionId, cleared_by: ex.cleared_by, cleared_at: ex.cleared_at, record_id: m.record_id });
}

// ── the daily close ───────────────────────────────────────────────────────

async function dailyClose(ports, day) {
  const reg = await ports.readRegister(day);
  const by = (s) => reg.arrivals.filter((a) => a.state === s).length;
  const arrived = reg.arrivals.length;
  const filed = by("filed");
  const on_list = by("on_list");
  const duplicates = by("duplicate");
  const gaps = reg.arrivals.filter((a) => !["filed", "on_list", "duplicate"].includes(a.state)).map((a) => a.arrival_id);
  const open_exceptions = [...reg.open_exceptions]
    .sort((x, y) => Date.parse(x.since) - Date.parse(y.since))
    .map((e) => ({ exception_id: e.exception_id, arrival_id: e.arrival_id, reason: e.reason, owner: e.owner, since: e.since, options: (e.options ?? []).map((o) => o.id) }));
  await ports.publishClose({
    day,
    arrived,
    filed,
    on_list,
    duplicates,
    adds_up: arrived === filed + on_list + duplicates,
    gaps,
    open_exceptions,
    published_at: (await ports.now()).toISOString(),
  });
}
