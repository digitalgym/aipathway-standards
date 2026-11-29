/**
 * Payroll Journal: the build for ledger-write-preview-build-standard.
 *
 * For a business that runs payroll outside its ledger (Employment Hero,
 * Deputy, KeyPay, Tanda), every Friday it turns each finalised pay run into
 * one payroll journal and puts that journal through the preview before
 * anything goes near the ledger.
 *
 * Two stages:
 *
 *   draftPayrollJournals(sources)   turns the finalised pay run summaries into
 *                                   manual journal drafts, one per pay run:
 *                                   wages expense and super expense by cost
 *                                   centre on the debit side; PAYG withholding
 *                                   payable, super payable, each deduction's
 *                                   payable account and net wages clearing on
 *                                   the credit side. The net wages line is the
 *                                   pay run's bank total, so a journal whose net
 *                                   pay does not equal the bank total cannot
 *                                   balance. A pay run still in draft, or one
 *                                   the ledger already holds a journal for (by
 *                                   its pay run id), is not drafted. It writes
 *                                   nothing.
 *
 *   build(ports)                    the standard's loop over those drafts:
 *     1. reads the ledger's own tax rates once, before any preview;
 *     2. works every journal line out again by summing the pay run's employee
 *        figures, never from the amount the draft states, and checks the tax
 *        type on each line is one the ledger holds at a rate of zero (a payroll
 *        journal carries no GST);
 *     3. parks a journal a cent away from the pay run's own totals, naming a
 *        tax type the ledger does not hold, or whose debits and credits differ
 *        (net pay not equal to the bank total), with both sets of figures;
 *     4. puts every other journal in the preview book for a named person;
 *     5. for a preview a named person released (and only then, and never on a
 *        dry run), reads the ledger for the preview's key, writes once if it
 *        is not there, reads the journal back and compares its stored totals.
 *
 * It never pays wages, pays super, lodges STP or a BAS, or approves anything:
 * every write is a journal a person released. In production the preview comes
 * from preview_draft on the AI Pathway connector (connect.aipathway.com.au);
 * the arithmetic here is the same arithmetic, so the stub run proves the order
 * and the rules around it. Money is whole cents.
 */

const sum = (xs) => xs.reduce((s, x) => s + x, 0);

// ---- stage 1: drafting the week's payroll journals --------------------------------

const debitLine = (lineId, accountCode, description, parts, taxType) => ({
  lineId,
  accountCode,
  description,
  taxType,
  parts,
  debit: sum(parts),
  credit: 0,
});

const creditLine = (lineId, accountCode, description, parts, taxType) => ({
  lineId,
  accountCode,
  description,
  taxType,
  parts,
  debit: 0,
  credit: sum(parts),
});

/**
 * One payroll journal per finalised pay run not yet journalled.
 *
 * sources: {
 *   noTaxType: the ledger's own name for a line with no GST (Xero BASEXCLUDED),
 *   accounts: {
 *     costCentres: { [code]: { wages, super, taxType? } }, with "" as the default
 *     paygPayable, superPayable, netClearing,
 *     deductions: { [type]: account }, deductionsDefault
 *   },
 *   alreadyJournalled: pay run ids the ledger already holds a journal for,
 *                      read from the reference on its manual journals,
 *   payRuns: [{ payRunId, system, status, periodEnd, payDate, bankTotal,
 *               headline: { gross, super },
 *               employees: [{ employeeId, costCentre?, gross, payg, super,
 *                             deductions: [{ type, amount }], net }] }]
 * }
 */
export function draftPayrollJournals(sources) {
  const { noTaxType, accounts } = sources;
  const done = new Set(sources.alreadyJournalled ?? []);
  const drafts = [];

  for (const run of sources.payRuns ?? []) {
    if (run.status !== "finalised") continue; // a draft pay run can still change
    if (done.has(run.payRunId)) continue; // never journalled twice
    const id = run.payRunId;
    const lines = [];

    // Debits: wages and super expense, by cost centre where the pay run gives one.
    const centres = [...new Set(run.employees.map((e) => e.costCentre ?? ""))];
    for (const cc of centres) {
      const map = accounts.costCentres[cc] ?? accounts.costCentres[""];
      const staff = run.employees.filter((e) => (e.costCentre ?? "") === cc);
      const label = cc || "all staff";
      const taxType = map.taxType ?? noTaxType;
      lines.push(debitLine(`${id}-W-${cc || "ALL"}`, map.wages, `Wages, ${label}`, staff.map((e) => e.gross), taxType));
      lines.push(debitLine(`${id}-S-${cc || "ALL"}`, map.super, `Super guarantee expense, ${label}`, staff.map((e) => e.super), taxType));
    }

    // Credits: what is now owed, and the net pay that cleared the bank.
    const payg = run.employees.map((e) => e.payg);
    if (sum(payg) !== 0) lines.push(creditLine(`${id}-PAYG`, accounts.paygPayable, "PAYG withholding payable", payg, noTaxType));
    lines.push(creditLine(`${id}-SUP`, accounts.superPayable, "Super payable", run.employees.map((e) => e.super), noTaxType));
    const types = [...new Set(run.employees.flatMap((e) => (e.deductions ?? []).map((d) => d.type)))];
    for (const t of types) {
      const parts = run.employees.flatMap((e) => (e.deductions ?? []).filter((d) => d.type === t).map((d) => d.amount));
      lines.push(creditLine(`${id}-D-${t}`, accounts.deductions?.[t] ?? accounts.deductionsDefault, `Deduction payable, ${t}`, parts, noTaxType));
    }
    lines.push(creditLine(`${id}-NET`, accounts.netClearing, "Net wages clearing (the pay run's bank total)", [run.bankTotal], noTaxType));

    const stated = run.headline.gross + run.headline.super;
    drafts.push({
      draftId: `PAY-${id}`,
      type: "manual_journal",
      contact: "",
      date: run.payDate,
      reference: id,
      narration: `Payroll journal, pay run ${id} (${run.system}), period ending ${run.periodEnd}, paid ${run.payDate}`,
      amountType: "no_tax",
      lines: [],
      journalLines: lines,
      stated: { subtotal: stated, totalTax: 0, total: stated },
      payRun: { payRunId: id, system: run.system, bankTotal: run.bankTotal },
    });
  }
  return drafts;
}

// ---- stage 2: the preview, the release, the write, the read-back -------------------

const balances = (journal) => journal.length > 0 && sum(journal.map((l) => l.debit)) === sum(journal.map((l) => l.credit));
const totalsOf = (x) => ({ subtotal: x.subtotal, totalTax: x.totalTax, total: x.total });
const sameTotals = (a, b) => a.subtotal === b.subtotal && a.totalTax === b.totalTax && a.total === b.total;

/**
 * The preview for one payroll journal, from its inputs and the ledger's
 * rates. Returns { ok: true, preview } or { ok: false, kind, detail }.
 */
function recompute(draft, rates) {
  if (draft.type !== "manual_journal") {
    return { ok: false, kind: "unbalanced", detail: `Payroll Journal writes journals only; ${draft.draftId} is a ${draft.type}` };
  }
  const jl = draft.journalLines ?? [];

  // A payroll journal carries no GST. Each line names the ledger's own no-tax
  // type, which the ledger must hold at a rate of zero. Anything else is a
  // person's call, never a guess.
  if (rates === null) return { ok: false, kind: "unknown_tax_rate", detail: "the ledger did not answer the tax rates read" };
  for (const l of jl) {
    const r = rates.find((x) => x.taxType === l.taxType);
    if (!r) return { ok: false, kind: "unknown_tax_rate", detail: `line ${l.lineId}: the ledger holds no tax rate named ${l.taxType}` };
    if (r.rate !== 0) {
      return { ok: false, kind: "unknown_tax_rate", detail: `line ${l.lineId}: ${l.taxType} carries ${r.rate * 100}% in the ledger; a payroll line with GST goes to a person` };
    }
  }

  // Each line summed again from the pay run's employee figures; the net wages
  // line is the bank total, as handed over.
  const journal = jl.map((l) => {
    const amount = Array.isArray(l.parts) ? sum(l.parts) : l.debit || l.credit;
    return l.debit > 0 ? { accountCode: l.accountCode, debit: amount, credit: 0 } : { accountCode: l.accountCode, debit: 0, credit: amount };
  });
  const debits = sum(journal.map((l) => l.debit));
  const credits = sum(journal.map((l) => l.credit));
  if (!balances(journal)) {
    const bank = draft.payRun?.bankTotal;
    return {
      ok: false,
      kind: "unbalanced",
      detail:
        `debits ${debits} cents and credits ${credits} cents` +
        (typeof bank === "number" ? `; the net wages line is the pay run's bank total of ${bank} cents, so net pay worked out from the employees is ${debits - (credits - bank)} cents` : ""),
    };
  }

  return {
    ok: true,
    preview: {
      lines: jl.map((l, i) => ({ lineId: l.lineId, amount: journal[i].debit || journal[i].credit, tax: 0 })),
      subtotal: debits,
      totalTax: 0,
      total: debits,
      journal,
    },
  };
}

const OWNER_ROLE = {
  totals_differ: "bookkeeper",
  unknown_tax_rate: "bookkeeper",
  unbalanced: "bookkeeper",
  readback_differs: "releaser",
  write_failed: "bookkeeper",
};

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

  const STOPS = new Set(["totals_differ", "unknown_tax_rate", "unbalanced", "readback_differs"]);

  for (const draft of drafts) {
    const id = draft.draftId;
    const previews = book.previews.filter((p) => p.draftId === id);
    if (book.parked.some((p) => p.draftId === id && STOPS.has(p.kind))) continue;

    // 1. Preview, or park. Once per pay run.
    if (previews.length === 0) {
      const r = recompute(draft, rates);
      if (!r.ok) {
        await park({ draftId: id, kind: r.kind, detail: r.detail });
        continue;
      }
      const recomputed = totalsOf(r.preview);
      if (!sameTotals(draft.stated, recomputed)) {
        await park({
          draftId: id,
          kind: "totals_differ",
          detail: "the pay run summary's gross plus super differs from the total worked out from its employees",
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
        detail: `journal ${stored.documentId} stored totals that differ from the released preview`,
        recomputed: preview,
        ledger,
      });
    }
  }
}
