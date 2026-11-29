/**
 * Loan Split: the build for ledger-write-preview-build-standard.
 *
 * Each month it splits every business loan, hire purchase and chattel
 * mortgage repayment into interest, fees and principal, and puts every split
 * through the preview before anything goes near the ledger.
 *
 * Two stages:
 *
 *   draftSplits(sources)     matches each repayment line in the bank feed to
 *                            the repayment on the lender's statement for the
 *                            same loan, and turns each match into a manual
 *                            journal draft: interest expense, fees and
 *                            principal (against the loan liability account) on
 *                            the debit side, the repayments clearing account
 *                            on the credit side. The bank feed amount is the
 *                            draft's stated total; the lines come from the
 *                            lender's statement. Each draft carries the loan's
 *                            balance: the ledger's balance before the split,
 *                            the principal the month's splits take off, the
 *                            new balance, and the lender's closing balance.
 *                            It writes nothing.
 *
 *   build(ports)             the standard's loop over those drafts:
 *     1. reads the ledger's own tax rates once, before any preview;
 *     2. works every journal line out again from quantity and unit price,
 *        never from the amount the draft states, and checks the tax type on
 *        each line is one the ledger holds at a rate of zero;
 *     3. parks a split a cent away from its bank feed line, naming a tax type
 *        the ledger does not hold, or whose debits and credits differ, with
 *        both sets of figures;
 *     4. puts every other split in the preview book for a named person, with
 *        the loan's new balance beside the lender's closing balance;
 *     5. flags, once per loan per month, a new balance that differs from the
 *        lender's closing balance, and any bank line or statement repayment
 *        left unmatched. A flag goes to a person or the accountant; the build
 *        never posts an adjustment to make the balances agree;
 *     6. for a preview a named person released (and only then, and never on a
 *        dry run), reads the ledger for the preview's key, writes once if it
 *        is not there, reads the journal back and compares its stored totals.
 *
 * It never pays, approves, posts or lodges anything on its own: every write is
 * a journal a person released. In production the preview comes from
 * preview_draft on the AI Pathway connector (connect.aipathway.com.au); the
 * arithmetic here is the same arithmetic, so the stub run proves the order and
 * the rules around it. Money is whole cents.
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

// ---- stage 1: drafting the month's splits ------------------------------------------

const days = (a, b) => Math.abs(Date.parse(a) - Date.parse(b)) / 86_400_000;

/** A bank feed line matches a statement repayment for the same loan within three days. */
const MATCH_DAYS = 3;

const debitLine = (lineId, accountCode, description, quantity, unitPrice, taxType) => {
  const l = { lineId, accountCode, description, quantity, unitPrice, taxType };
  return { ...l, debit: lineAmount(l), credit: 0 };
};

/**
 * Match each loan's bank feed lines to its statement repayments: same loan,
 * within three days, the nearest date first and an equal amount before an
 * unequal one. Returns { matches: [{ repayment, bankLine }], unmatchedBank, unmatchedStatement }.
 */
export function matchRepayments(loan, bankLines) {
  const lines = bankLines.filter((b) => b.loanId === loan.loanId);
  const used = new Set();
  const matches = [];
  const unmatchedStatement = [];
  for (const r of loan.statement.repayments) {
    const candidates = lines
      .filter((b) => !used.has(b.lineId) && days(b.date, r.date) <= MATCH_DAYS)
      .sort((a, b) => days(a.date, r.date) - days(b.date, r.date) || (a.amount === r.amount ? -1 : 0) - (b.amount === r.amount ? -1 : 0));
    if (candidates.length === 0) {
      unmatchedStatement.push(r.ref);
      continue;
    }
    used.add(candidates[0].lineId);
    matches.push({ repayment: r, bankLine: candidates[0] });
  }
  const unmatchedBank = lines.filter((b) => !used.has(b.lineId)).map((b) => b.lineId);
  return { matches, unmatchedBank, unmatchedStatement };
}

/**
 * The month's split journals, from the sources.
 *
 * sources: {
 *   month: "YYYY-MM",
 *   noTaxType: the ledger's own name for a line with no GST (Xero BASEXCLUDED),
 *   accounts: { interest, fees, clearing }   the business's defaults; a loan may override any
 *   loans: [{
 *     loanId, lender, kind: "business_loan" | "hire_purchase" | "chattel_mortgage",
 *     liabilityAccount, interestAccount?, feesAccount?, clearingAccount?,
 *     ledgerBalance: the loan account's balance in the ledger before this month's splits (cents, owed as positive),
 *     statement: { opening, closing, repayments: [{ ref, date, amount, interest, principal,
 *                  fees: [{ description, quantity, unitPrice, taxType? }],
 *                  keyedSplit?: journal lines a person keyed for an odd repayment }] }
 *   }],
 *   bankLines: repayment lines in the bank feed: [{ lineId, date, amount, loanId }]
 * }
 */
export function draftSplits(sources) {
  const { month, noTaxType, accounts } = sources;
  const drafts = [];
  for (const loan of sources.loans ?? []) {
    const acc = {
      interest: loan.interestAccount ?? accounts.interest,
      fees: loan.feesAccount ?? accounts.fees,
      clearing: loan.clearingAccount ?? accounts.clearing,
    };
    const { matches, unmatchedBank, unmatchedStatement } = matchRepayments(loan, sources.bankLines ?? []);
    const principal = matches.reduce((s, m) => s + m.repayment.principal, 0);
    const newBalance = loan.ledgerBalance - principal;
    const balance = {
      loanId: loan.loanId,
      lender: loan.lender,
      liabilityAccount: loan.liabilityAccount,
      ledgerBefore: loan.ledgerBalance,
      principal,
      newBalance,
      lenderClosing: loan.statement.closing,
      differs: newBalance !== loan.statement.closing,
      unmatchedBank,
      unmatchedStatement,
    };
    for (const { repayment: r, bankLine } of matches) {
      const id = `LS-${month}-${loan.loanId}-${r.ref}`;
      let journalLines;
      if (r.keyedSplit) {
        journalLines = r.keyedSplit.map((l) => ({ ...l, taxType: l.taxType ?? noTaxType }));
      } else {
        const debits = [
          ...(r.interest ? [debitLine(`${id}-INT`, acc.interest, `Interest, ${loan.lender} ${loan.loanId}`, 1, r.interest, noTaxType)] : []),
          ...(r.fees ?? []).map((f, i) => debitLine(`${id}-FEE${i + 1}`, acc.fees, f.description, f.quantity, f.unitPrice, f.taxType ?? noTaxType)),
          debitLine(`${id}-PRN`, loan.liabilityAccount, `Principal, ${loan.lender} ${loan.loanId}`, 1, r.principal, noTaxType),
        ];
        const sum = debits.reduce((s, l) => s + l.debit, 0);
        journalLines = [
          ...debits,
          { lineId: `${id}-CLR`, accountCode: acc.clearing, description: `Repayment ${bankLine.lineId}`, taxType: noTaxType, debit: 0, credit: sum },
        ];
      }
      drafts.push({
        draftId: id,
        type: "manual_journal",
        contact: loan.lender,
        date: bankLine.date,
        narration: `Loan repayment split, ${loan.lender} ${loan.loanId}, statement ${r.ref}, bank line ${bankLine.lineId}`,
        amountType: "no_tax",
        lines: [],
        journalLines,
        // The bank feed line is what was paid; the lines are what the lender says it was for.
        stated: { subtotal: bankLine.amount, totalTax: 0, total: bankLine.amount },
        source: { loanId: loan.loanId, kind: loan.kind, statementRef: r.ref, bankLineId: bankLine.lineId, month },
        loanBalance: balance,
      });
    }
  }
  return drafts;
}

/** Loans with nothing matched at all: no draft carries them, so they are listed here for a person. */
export function loansWithNoSplit(sources) {
  const withDraft = new Set(draftSplits(sources).map((d) => d.source.loanId));
  return (sources.loans ?? []).filter((l) => !withDraft.has(l.loanId)).map((l) => l.loanId);
}

// ---- stage 2: the preview, the flags, the release, the write, the read-back -------

const balances = (journal) => journal.length > 0 && journal.reduce((s, l) => s + l.debit, 0) === journal.reduce((s, l) => s + l.credit, 0);
const totalsOf = (x) => ({ subtotal: x.subtotal, totalTax: x.totalTax, total: x.total });
const sameTotals = (a, b) => a.subtotal === b.subtotal && a.totalTax === b.totalTax && a.total === b.total;

/**
 * The preview for one split journal, from its inputs and the ledger's rates.
 * Returns { ok: true, preview } or { ok: false, kind, detail }.
 */
function recompute(draft, rates) {
  if (draft.type !== "manual_journal") {
    return { ok: false, kind: "unbalanced", detail: `Loan Split writes journals only; ${draft.draftId} is a ${draft.type}` };
  }
  const jl = draft.journalLines ?? [];

  // Every line names a tax type the ledger holds at a rate of zero. A line the
  // ledger does not hold, or holds with GST on it, goes to a person or the
  // accountant; the build never decides the GST treatment of a lender's charge.
  if (rates === null) return { ok: false, kind: "unknown_tax_rate", detail: "the ledger did not answer the tax rates read" };
  for (const l of jl) {
    const r = rates.find((x) => x.taxType === l.taxType);
    if (!r) return { ok: false, kind: "unknown_tax_rate", detail: `line ${l.lineId}: the ledger holds no tax rate named ${l.taxType}` };
    if (r.rate !== 0) {
      return { ok: false, kind: "unknown_tax_rate", detail: `line ${l.lineId}: ${l.taxType} carries ${r.rate * 100}% in the ledger; a split line with GST goes to a person` };
    }
  }

  // Each worked line from its quantity and unit price; a keyed line (the
  // clearing line, or a split a person typed) from the amount keyed.
  const journal = jl.map((l) => {
    const amount = typeof l.quantity === "number" ? lineAmount(l) : l.debit || l.credit;
    return l.debit > 0 ? { accountCode: l.accountCode, debit: amount, credit: 0 } : { accountCode: l.accountCode, debit: 0, credit: amount };
  });
  // The clearing line takes the sum of the worked debits, so a changed debit
  // cannot hide behind a keyed credit.
  const worked = jl.every((l) => l.credit > 0 || typeof l.quantity === "number");
  if (worked) {
    const sum = journal.reduce((s, l) => s + l.debit, 0);
    const clearing = journal.filter((l) => l.credit > 0);
    if (clearing.length === 1) clearing[0].credit = sum;
  }
  const debits = journal.reduce((s, l) => s + l.debit, 0);
  const credits = journal.reduce((s, l) => s + l.credit, 0);
  if (!balances(journal)) return { ok: false, kind: "unbalanced", detail: `debits ${debits} cents and credits ${credits} cents` };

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
  balance_differs: "bookkeeper",
  repayment_unmatched: "bookkeeper",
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

  // The loan flags: once per loan per month, never an adjustment.
  const flagged = new Set(book.parked.map((p) => `${p.draftId}|${p.kind}`));
  const loans = new Map();
  for (const d of drafts) if (d.loanBalance && !loans.has(d.loanBalance.loanId)) loans.set(d.loanBalance.loanId, { b: d.loanBalance, month: d.source?.month });
  for (const { b, month } of loans.values()) {
    const loanRef = `LOAN-${month}-${b.loanId}`;
    if (b.newBalance !== b.lenderClosing && !flagged.has(`${loanRef}|balance_differs`)) {
      await park({
        draftId: loanRef,
        kind: "balance_differs",
        detail: `${b.lender} ${b.loanId}: account ${b.liabilityAccount} will hold ${b.newBalance} cents after this month's splits; the lender's statement closes at ${b.lenderClosing} cents. No adjustment is posted; a person or the accountant decides`,
        ledgerBalance: b.newBalance,
        lenderBalance: b.lenderClosing,
      });
    }
    if ((b.unmatchedBank.length > 0 || b.unmatchedStatement.length > 0) && !flagged.has(`${loanRef}|repayment_unmatched`)) {
      await park({
        draftId: loanRef,
        kind: "repayment_unmatched",
        detail: `${b.lender} ${b.loanId}: bank lines with no statement repayment [${b.unmatchedBank.join(", ")}]; statement repayments with no bank line [${b.unmatchedStatement.join(", ")}]. Nothing is split for them`,
      });
    }
  }

  const STOPS = new Set(["totals_differ", "unknown_tax_rate", "unbalanced", "readback_differs"]);

  for (const draft of drafts) {
    const id = draft.draftId;
    const previews = book.previews.filter((p) => p.draftId === id);
    if (book.parked.some((p) => p.draftId === id && STOPS.has(p.kind))) continue;

    // 1. Preview, or park. Once per split.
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
          detail: "the bank feed line differs from the interest, fees and principal on the lender's statement",
          stated: totalsOf(draft.stated),
          recomputed,
        });
        continue;
      }
      const b = draft.loanBalance;
      await ports.writePreview({
        draftId: id,
        ratesReadId,
        ...r.preview,
        ...(b ? { loanBalance: { loanId: b.loanId, ledgerBefore: b.ledgerBefore, principal: b.principal, newBalance: b.newBalance, lenderClosing: b.lenderClosing, differs: b.differs } } : {}),
      });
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

    const { previewId, loanBalance, ...document } = latest;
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
