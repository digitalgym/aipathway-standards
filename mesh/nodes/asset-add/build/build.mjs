/**
 * Asset Add: the build for ledger-write-preview-build-standard.
 *
 * Each month it reads last month's bill and spend money lines, finds the ones
 * over the capitalisation amount the owner set, coded to an expense account,
 * that look like equipment, vehicles, tools or computers, and for each one
 * drafts the reclass journal from the expense account to the right fixed asset
 * account, with a draft fixed asset register entry beside it. Every journal
 * goes through the preview before anything goes near the ledger.
 *
 * Two stages:
 *
 *   draftAssetAdds(sources)  turns the month's lines into manual journal drafts,
 *                            one per asset line: debit the fixed asset account,
 *                            credit the expense account it was coded to, both
 *                            for the cost before GST. Each carries a draft
 *                            register entry: name, purchase date, cost before
 *                            GST and asset type. The depreciation method and
 *                            effective life are left blank (null) for the
 *                            accountant; it never picks them and never says a
 *                            write-off applies. A line that could be two asset
 *                            types goes to a person as a question, not a guess.
 *                            It writes nothing.
 *
 *   build(ports)             the standard's loop over those drafts:
 *     1. reads the ledger's own tax rates once, before any preview;
 *     2. works every journal line out again from quantity, unit price and
 *        discount, never from the amount the draft states, and checks the tax
 *        type on each line is one the ledger holds at a rate of zero (a
 *        reclass moves the cost before GST; the GST stays on the bill);
 *     3. parks a journal a cent out, naming a tax type the ledger does not
 *        hold, or whose debits and credits differ, with both sets of figures;
 *     4. puts every other journal, with its register entry, in the preview
 *        book for a named person or the accountant;
 *     5. for a preview a named person released (and only then, and never on a
 *        dry run), reads the ledger for the preview's key, writes once if it is
 *        not there, reads the journal back and compares its stored totals.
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

// ---- stage 1: finding the asset lines and drafting the reclass ---------------------

const words = (s) => new Set(String(s).toLowerCase().split(/[^a-z0-9]+/).filter(Boolean));

/** The asset types whose words appear in the line's description. */
export function assetTypesFor(description, assetTypes) {
  const w = words(description);
  return assetTypes.filter((t) => t.words.some((x) => w.has(x.toLowerCase())));
}

/**
 * The line's cost before GST, worked out from its inputs. On a line entered
 * including GST the GST is the tax the ledger stored on that line, which is
 * what was claimed; on any other line the amount is already before GST.
 */
const costOf = (l) => {
  const amount = lineAmount(l);
  return l.amountType === "inclusive" ? amount - l.taxAmount : amount;
};
const statedCostOf = (l) => (l.amountType === "inclusive" ? l.statedAmount - l.taxAmount : l.statedAmount);

/**
 * The month's reclass journals, and the questions for a person.
 *
 * sources: {
 *   month: "YYYY-MM",
 *   thresholdCents: the capitalisation amount the owner set, before GST,
 *   noTaxType: the ledger's own name for a line with no GST (Xero BASEXCLUDED),
 *   accountTypes: { [accountCode]: "EXPENSE" | "FIXED" | ... } from the chart of accounts,
 *   assetTypes: [{ assetType, account, words[] }] the owner's map from words to fixed asset accounts,
 *   lines: bill and spend money lines read from the ledger:
 *     { docType, docId, date, contact, amountType, lineId, description, quantity,
 *       unitPrice, discountPercent?, accountCode, taxType, taxAmount, statedAmount }
 *   splits: { ["docId:lineId"]: { journalLines[], statedTotal } } a split the person keyed,
 *     where only part of a line is the asset
 * }
 *
 * Returns { drafts, questions, skipped }.
 */
export function draftAssetAdds(sources) {
  const { month, thresholdCents, noTaxType, accountTypes, assetTypes } = sources;
  const drafts = [];
  const questions = [];
  const skipped = [];

  for (const l of sources.lines ?? []) {
    if (!l.date.startsWith(month)) {
      skipped.push({ docId: l.docId, lineId: l.lineId, why: "not dated in the month" });
      continue;
    }
    if (accountTypes[l.accountCode] !== "EXPENSE") {
      skipped.push({ docId: l.docId, lineId: l.lineId, why: `coded to ${l.accountCode}, not an expense account` });
      continue;
    }
    const cost = costOf(l);
    if (cost < thresholdCents) {
      skipped.push({ docId: l.docId, lineId: l.lineId, why: "under the capitalisation amount" });
      continue;
    }
    const types = assetTypesFor(l.description, assetTypes);
    if (types.length === 0) {
      skipped.push({ docId: l.docId, lineId: l.lineId, why: "does not look like equipment, a vehicle, a tool or a computer" });
      continue;
    }
    if (types.length > 1) {
      questions.push({
        lineId: l.lineId,
        docId: l.docId,
        description: l.description,
        cost,
        question: `Which asset type is this: ${types.map((t) => t.assetType).join(" or ")}? Nothing is drafted until a person says.`,
      });
      continue;
    }
    const asset = types[0];
    const draftId = `AA-${l.docId}-${l.lineId}`;
    const split = sources.splits?.[`${l.docId}:${l.lineId}`];
    const worked = l.amountType !== "inclusive";
    const journalLines = split
      ? split.journalLines.map((x) => ({ ...x, taxType: x.taxType ?? noTaxType }))
      : [
          {
            lineId: `${l.docId}-${l.lineId}-FA`,
            accountCode: asset.account,
            description: `${l.description}, ${l.contact}`,
            ...(worked
              ? { quantity: l.quantity, unitPrice: l.unitPrice, ...(l.discountPercent ? { discountPercent: l.discountPercent } : {}) }
              : {}),
            taxType: noTaxType,
            debit: cost,
            credit: 0,
          },
          {
            lineId: `${l.docId}-${l.lineId}-EX`,
            accountCode: l.accountCode,
            description: `Moved to ${asset.assetType}`,
            taxType: noTaxType,
            debit: 0,
            credit: cost,
          },
        ];
    const assetCost = split ? split.journalLines.reduce((s, x) => s + (x.accountCode === asset.account ? x.debit : 0), 0) : cost;
    const statedTotal = split ? split.statedTotal : statedCostOf(l);
    drafts.push({
      draftId,
      type: "manual_journal",
      contact: "",
      date: l.date,
      narration: `Reclass to ${asset.assetType}: ${l.description} (${l.docType} ${l.docId})`,
      amountType: "no_tax",
      lines: [],
      journalLines,
      stated: { subtotal: statedTotal, totalTax: 0, total: statedTotal },
      source: { docType: l.docType, docId: l.docId, lineId: l.lineId },
      register: {
        assetName: l.description,
        assetType: asset.assetType,
        assetAccount: asset.account,
        purchaseDate: l.date,
        supplier: l.contact,
        cost: assetCost,
        depreciationMethod: null,
        effectiveLife: null,
        note: "Depreciation method and effective life are left blank for the accountant. Nothing here says a tax write-off applies.",
      },
    });
  }
  return { drafts, questions, skipped };
}

// ---- stage 2: the preview, the release, the write, the read-back -------------------

const balances = (journal) => journal.length > 0 && journal.reduce((s, l) => s + l.debit, 0) === journal.reduce((s, l) => s + l.credit, 0);
const totalsOf = (x) => ({ subtotal: x.subtotal, totalTax: x.totalTax, total: x.total });
const sameTotals = (a, b) => a.subtotal === b.subtotal && a.totalTax === b.totalTax && a.total === b.total;

/**
 * The preview for one reclass journal, from its inputs and the ledger's
 * rates. Returns { ok: true, preview } or { ok: false, kind, detail }.
 */
function recompute(draft, rates) {
  if (draft.type !== "manual_journal") {
    return { ok: false, kind: "unbalanced", detail: `Asset Add writes journals only; ${draft.draftId} is a ${draft.type}` };
  }
  const jl = draft.journalLines ?? [];

  // A reclass moves the cost before GST from one account to another; the GST
  // was claimed on the bill and stays there. Each line names the ledger's own
  // no-tax type, which the ledger must hold at a rate of zero. Anything else is
  // a person's call, never a guess.
  if (rates === null) return { ok: false, kind: "unknown_tax_rate", detail: "the ledger did not answer the tax rates read" };
  for (const l of jl) {
    const r = rates.find((x) => x.taxType === l.taxType);
    if (!r) return { ok: false, kind: "unknown_tax_rate", detail: `line ${l.lineId}: the ledger holds no tax rate named ${l.taxType}` };
    if (r.rate !== 0) {
      return { ok: false, kind: "unknown_tax_rate", detail: `line ${l.lineId}: ${l.taxType} carries ${r.rate * 100}% in the ledger; a reclass line with GST goes to a person` };
    }
  }

  // Each worked line from its quantity, unit price and discount; a keyed line
  // (the expense side, or a split the person typed) from the amount keyed.
  const journal = jl.map((l) => {
    const amount = typeof l.quantity === "number" ? lineAmount(l) : l.debit || l.credit;
    return l.debit > 0 ? { accountCode: l.accountCode, debit: amount, credit: 0 } : { accountCode: l.accountCode, debit: 0, credit: amount };
  });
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

    // 1. Preview, or park. Once per journal.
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
          detail: "the cost the ledger stored on the source line differs from the cost worked out from its quantity, price and discount",
          stated: totalsOf(draft.stated),
          recomputed,
        });
        continue;
      }
      // The register entry rides with the preview, its cost the asset side
      // worked out here, never the figure the draft carried.
      const assetSide = r.preview.journal
        .filter((l) => draft.register && l.accountCode === draft.register.assetAccount)
        .reduce((s, l) => s + l.debit, 0);
      const register = draft.register ? { ...draft.register, cost: assetSide, depreciationMethod: null, effectiveLife: null } : undefined;
      await ports.writePreview({ draftId: id, ratesReadId, ...r.preview, ...(register ? { register } : {}) });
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

    const { previewId, register, ...document } = latest;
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
