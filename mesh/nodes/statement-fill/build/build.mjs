/**
 * Statement Fill: the build for ledger-write-preview-build-standard.
 *
 * Each month, when the supplier statements arrive, it finds every invoice on a
 * statement that has no bill in the ledger and prepares each one as a draft
 * bill, held to the preview before anything goes near the ledger.
 *
 * Two stages:
 *
 *   fillStatements(sources)  reads the month's statements against the bills
 *                            the ledger holds for each supplier (any status:
 *                            draft, awaiting payment, paid or voided), by the
 *                            supplier's contact id and the supplier's own
 *                            invoice number. For each statement invoice with
 *                            no bill it drafts the bill from the supplier's
 *                            invoice document, where the statement or the
 *                            supplier's portal gave one. It writes nothing.
 *                            It also lists, for a person and never drafted:
 *                            credits on the statement, invoices whose document
 *                            could not be fetched, and invoices whose document
 *                            total differs from the statement line.
 *
 *   build(ports)             the standard's loop over those drafts:
 *     1. reads the ledger's own tax rates once, before any preview;
 *     2. works every line out again from quantity, unit price and discount,
 *        never from the amount the document states, and the GST on each line
 *        from the ledger's rate for that line's tax type;
 *     3. parks a bill a cent away from the invoice's own totals, naming a tax
 *        type the ledger does not hold, or whose journal does not balance,
 *        with both sets of figures;
 *     4. puts every other bill in the preview book for a named person;
 *     5. for a preview a named person released (and only then, and never on a
 *        dry run), reads the ledger for the preview's key, writes the bill
 *        once as a draft if it is not there, reads it back and compares the
 *        stored totals to the cent.
 *
 * It never approves, pays, posts or lodges anything: every write is a draft
 * bill a person released, and approving it stays in the ledger with a person.
 * In production the preview comes from preview_draft on the AI Pathway
 * connector (connect.aipathway.com.au); the arithmetic here is the same, so
 * the stub run proves the order and the rules around it. Money is whole cents.
 */

/** Round to the cent, half away from zero, with float noise taken off first. */
export function roundCents(x) {
  const a = Math.round(Math.abs(x) * 1e6) / 1e6;
  return Math.sign(x) * Math.round(a);
}

/** Quantity x unit price less discount, rounded to the cent. */
export function lineAmount(l) {
  return roundCents(l.quantity * l.unitPrice * (1 - (l.discountPercent ?? 0) / 100));
}

/** Line tax: exclusive amount x rate; inclusive amount x rate / (1 + rate); per line. */
export function lineTax(amount, rate, amountType) {
  if (amountType === "no_tax") return 0;
  return amountType === "inclusive" ? roundCents((amount * rate) / (1 + rate)) : roundCents(amount * rate);
}

// ---- stage 1: the statement against the ledger, and the drafts -------------------

/** The supplier's invoice number as a join key: case, spaces and punctuation do not make a new invoice. */
export const normalNumber = (n) => String(n ?? "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "");

/** The draft id is fixed by the supplier and the number, so the key is the same every month. */
export const draftIdFor = (supplierId, number) => `SF-${supplierId}-${normalNumber(number)}`;

/**
 * The month's statement lines with no bill in the ledger, and the drafts.
 *
 * sources: {
 *   month: "YYYY-MM",
 *   statements: [{ supplierId, supplier, statementId, lines: [
 *     { kind: "invoice" | "credit", number, date, amount }    amount in cents, as the statement shows it
 *   ] }],
 *   ledgerBills: [{ supplierId, number, status }]            every bill the ledger holds for these suppliers,
 *                                                             any status, read through list_bills and list_paid_bills
 *   documents: [{ supplierId, number, date, dueDate?, amountType, lines: [
 *     { lineId, description, quantity, unitPrice, discountPercent?, accountCode, taxType }
 *   ], stated: { subtotal, totalTax, total }, source }]       the supplier's invoice, fetched from the statement
 *                                                             attachment or the supplier's portal
 * }
 *
 * Returns { drafts, listed } where listed holds what goes to a person, never drafted:
 *   { supplierId, number, amount, reason: "credit" | "no_document" | "statement_differs", detail }
 */
export function fillStatements(sources) {
  const inLedger = new Set((sources.ledgerBills ?? []).map((b) => `${b.supplierId}|${normalNumber(b.number)}`));
  const docs = new Map((sources.documents ?? []).map((d) => [`${d.supplierId}|${normalNumber(d.number)}`, d]));
  const seen = new Set();
  const drafts = [];
  const listed = [];

  for (const st of sources.statements ?? []) {
    for (const line of st.lines) {
      const key = `${st.supplierId}|${normalNumber(line.number)}`;
      if (line.kind === "credit") {
        // A credit is a person's call: which bill it comes off, and whether it is owed.
        listed.push({ supplierId: st.supplierId, supplier: st.supplier, number: line.number, amount: line.amount, reason: "credit", detail: "a credit on the statement; a person decides what it comes off" });
        continue;
      }
      if (inLedger.has(key) || seen.has(key)) continue; // a number the ledger holds is never drafted again
      seen.add(key);

      const doc = docs.get(key);
      if (!doc) {
        listed.push({ supplierId: st.supplierId, supplier: st.supplier, number: line.number, amount: line.amount, reason: "no_document", detail: "no bill in the ledger, and no invoice document from the statement or the supplier's portal to draft it from" });
        continue;
      }
      if (doc.stated.total !== line.amount) {
        listed.push({
          supplierId: st.supplierId,
          supplier: st.supplier,
          number: line.number,
          amount: line.amount,
          reason: "statement_differs",
          detail: `the statement shows ${line.amount} cents and the invoice document totals ${doc.stated.total} cents; a person asks the supplier which is right`,
        });
        continue;
      }
      drafts.push({
        draftId: draftIdFor(st.supplierId, line.number),
        type: "bill",
        contact: st.supplier,
        contactId: st.supplierId,
        reference: line.number,
        date: doc.date,
        ...(doc.dueDate ? { dueDate: doc.dueDate } : {}),
        status: "DRAFT",
        amountType: doc.amountType,
        lines: doc.lines.map((l) => ({ ...l })),
        stated: { ...doc.stated },
        source: { statementId: st.statementId, document: doc.source },
      });
    }
  }
  return { drafts, listed };
}

// ---- stage 2: the preview, the release, the write, the read-back -------------------

const balances = (journal) => journal.length > 0 && journal.reduce((s, l) => s + l.debit, 0) === journal.reduce((s, l) => s + l.credit, 0);
const totalsOf = (x) => ({ subtotal: x.subtotal, totalTax: x.totalTax, total: x.total });
const sameTotals = (a, b) => a.subtotal === b.subtotal && a.totalTax === b.totalTax && a.total === b.total;

/**
 * The preview for one draft bill, from its inputs and the ledger's rates.
 * Returns { ok: true, preview } or { ok: false, kind, detail }.
 */
function recompute(draft, rates, accounts) {
  if (draft.type !== "bill") {
    return { ok: false, kind: "unbalanced", detail: `Statement Fill drafts bills only; ${draft.draftId} is a ${draft.type}` };
  }
  if (rates === null) return { ok: false, kind: "unknown_tax_rate", detail: "the ledger did not answer the tax rates read" };

  const lines = [];
  for (const l of draft.lines) {
    const amount = lineAmount(l);
    let tax = 0;
    if (draft.amountType !== "no_tax") {
      const r = rates.find((x) => x.taxType === l.taxType);
      if (!r) return { ok: false, kind: "unknown_tax_rate", detail: `line ${l.lineId}: the ledger holds no tax rate named ${l.taxType}` };
      tax = lineTax(amount, r.rate, draft.amountType);
    }
    lines.push({ lineId: l.lineId, amount, tax });
  }
  const sumAmount = lines.reduce((s, l) => s + l.amount, 0);
  const totalTax = lines.reduce((s, l) => s + l.tax, 0);
  const subtotal = draft.amountType === "inclusive" ? sumAmount - totalTax : sumAmount;
  const total = subtotal + totalTax;

  // A bill credits accounts payable with the total, debits each line's
  // account with its amount before GST, and debits GST paid with the tax. A
  // line with no account has nowhere to post, so the journal cannot balance:
  // the bill goes to a person to code it, and is never guessed onto one.
  const journal = [{ accountCode: accounts.payable, debit: 0, credit: total }];
  const uncoded = [];
  draft.lines.forEach((l, i) => {
    if (!l.accountCode) {
      uncoded.push(l.lineId);
      return;
    }
    journal.push({ accountCode: l.accountCode, debit: lines[i].amount - (draft.amountType === "inclusive" ? lines[i].tax : 0), credit: 0 });
  });
  if (totalTax !== 0) journal.push({ accountCode: accounts.tax, debit: totalTax, credit: 0 });
  if (!balances(journal)) {
    const d = journal.reduce((s, l) => s + l.debit, 0);
    const why = uncoded.length ? `; line ${uncoded.join(", ")} has no account to post to` : "";
    return { ok: false, kind: "unbalanced", detail: `debits ${d} cents and credits ${total} cents${why}` };
  }
  return { ok: true, preview: { lines, subtotal, totalTax, total, journal } };
}

const OWNER_ROLE = {
  totals_differ: "bookkeeper",
  unknown_tax_rate: "bookkeeper",
  unbalanced: "bookkeeper",
  readback_differs: "releaser",
  write_failed: "bookkeeper",
};

const STOPS = new Set(["totals_differ", "unknown_tax_rate", "unbalanced", "readback_differs"]);

/**
 * @param {import("@aipathway/conformance").LedgerWritePreviewPorts} ports
 */
export async function build(ports) {
  const settings = await ports.readSettings();
  const drafts = await ports.readDrafts();
  const book = await ports.readBook();

  const ownerFor = (kind) => settings.owners[OWNER_ROLE[kind]];
  const park = async (item) => ports.park({ ...item, owner: ownerFor(item.kind) });

  // The ledger's own rates, read once before any preview.
  const ratesRead = await ports.readTaxRates();
  const rates = ratesRead.ok ? ratesRead.data : null;
  const ratesReadId = ratesRead.ok ? ratesRead.readId : null;

  for (const draft of drafts) {
    const id = draft.draftId;
    const previews = book.previews.filter((p) => p.draftId === id);
    if (book.parked.some((p) => p.draftId === id && STOPS.has(p.kind))) continue;

    // 1. Preview, or park. Once per bill.
    if (previews.length === 0) {
      const r = recompute(draft, rates, settings.accounts);
      if (!r.ok) {
        await park({ draftId: id, kind: r.kind, detail: r.detail });
        continue;
      }
      const recomputed = totalsOf(r.preview);
      if (!sameTotals(draft.stated, recomputed)) {
        await park({
          draftId: id,
          kind: "totals_differ",
          detail: "the totals printed on the supplier's invoice differ from the totals worked out from its lines",
          stated: totalsOf(draft.stated),
          recomputed,
        });
        continue;
      }
      await ports.writePreview({ draftId: id, ratesReadId, ...r.preview });
      continue; // a fresh preview has no release yet
    }

    // 2. Write only the preview a named person released.
    const latest = previews[previews.length - 1];
    const release = book.releases.find(
      (x) => x.previewId === latest.previewId && x.draftId === id && typeof x.by === "string" && x.by.trim() !== "",
    );
    if (!release) continue;
    if (book.readBacks.some((x) => x.draftId === id)) continue; // done
    if (settings.dryRun) continue;

    const { previewId, ...document } = latest;
    const key = `preview:${settings.tenant}:${id}:${previewId}`;

    // Read the ledger for the key before any write, so a write whose answer
    // was lost is found rather than written again.
    let stored = await ports.readDocument(key);
    if (!stored) {
      const res = await ports.writeDocument({ draftId: id, previewId, idempotencyKey: key, document });
      if (!res.ok) {
        await park({ draftId: id, kind: "write_failed", detail: `no answer from the ledger (${res.error}); it is read for ${key} before any retry` });
        continue;
      }
      stored = await ports.readDocument(key);
      if (!stored) {
        await park({ draftId: id, kind: "write_failed", detail: `the ledger answered ${res.documentId} but holds nothing for ${key}` });
        continue;
      }
    }

    // 3. Read back and compare, to the cent. A difference goes to a person.
    const ledger = totalsOf(stored);
    const preview = totalsOf(latest);
    const matches = sameTotals(ledger, preview);
    await ports.recordReadBack({ draftId: id, documentId: stored.documentId, previewId, matches, ledger, preview });
    if (!matches) {
      await park({
        draftId: id,
        kind: "readback_differs",
        detail: `bill ${stored.documentId} stored totals that differ from the released preview; it stays a draft and is not edited`,
        recomputed: preview,
        ledger,
      });
    }
  }
}
