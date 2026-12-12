/**
 * One scenario per check of two-records-build-standard, for Bank Rec.
 *
 * Scaffolded by `npx @aipathway/conformance init two-records-build-standard`
 * from https://aipathway.com.au/explore-ai/two-records-build-standard and
 * filled in here. The checks themselves are fetched at run time.
 *
 * The pair in every scenario: source a is the bank's file (one record per
 * statement line, under the line_id the hosted ledger issued at import, with
 * the bank's date, amount and description), source b is the hosted ledger
 * (the same line as it holds it: nothing coded until a person releases a
 * draft, plus the open invoices and bills it suggests for the line, marked
 * reference, same_amount or same_contact). The shared key is line_id. Amounts
 * are AUD, money in positive and money out negative, dates YYYY-MM-DD.
 *
 * Every `holds` reads what the world recorded through its ports, never the
 * build's own memory, and returns a strict true or false.
 */

import { TwoRecordsWorld } from "@aipathway/conformance";

const HOUR = 3_600_000;
const OWNER = "Priya Nair (bookkeeper)";
const ACCEPTOR = "Priya Nair";

// The owner's saved rules for money out, written once, dated.
const RULES = [
  { keyword: "DD TELSTRA", account: "489", name: "Telephone and Internet", direction: "out", from: "2026-07-01" },
  { keyword: "AMPOL", account: "449", name: "Motor Vehicle Expenses", direction: "out", from: "2026-07-01" },
  { keyword: "BUNNINGS", account: "312", name: "Materials", direction: "out", from: "2026-07-01" },
  { keyword: "MERCHANT FEE", account: "404", name: "Bank Fees", direction: "out", from: "2026-07-01" },
  { keyword: "GOOGLE WORKSPACE", account: "485", name: "Subscriptions", direction: "out", from: "2026-07-01" },
];

const contract = (over = {}) => ({
  id: "PC-bank-file-vs-hosted-ledger-2026-10-01",
  sourceA: "the bank's file: every statement line as the bank exported it (date, amount, description), under the line_id the hosted ledger issued at import",
  sourceB: "the AI Pathway hosted ledger: what it holds against each line, and the open invoices and bills it suggests for it",
  key: "line_id",
  masterByField: { amount: "a", date: "a", coding: "a" },
  toleranceByField: {},
  threshold: { amount: 1000, mismatchRate: 0.5 },
  schedule: "when a bank file lands; weekdays 07:30 Australia/Brisbane",
  owner: OWNER,
  rules: RULES.map((r) => ({ ...r })),
  ...over,
});

const D = "2026-09-25";
/** a: one line of the bank's file. */
const line = (id, desc, amount, date = D) => ({ key: id, name: desc, fields: { amount, date } });
/** b: the same line as the ledger holds it, with what it suggests for it. */
const held = (id, desc, amount, date = D, { coding = "", open = [] } = {}) => ({ key: id, name: desc, fields: { amount, date, coding }, open });
/** One open invoice or bill the ledger suggests for a line, with the ledger's marks. */
const doc = (number, type, amount_due, marks) => ({ document_id: `doc-${number}`, number, type, amount_due, marks });

const calls = (world, port, pred = () => true) => world.calls.filter((c) => c.port === port && pred(c));
const COUNTS = ["matched", "withinTolerance", "mismatched", "orphaned", "corrected"];
const counted = (r) => COUNTS.every((k) => Number.isInteger(r[k]) && r[k] >= 0);
const isAllClear = (r) => r.matched > 0 && COUNTS.slice(1).every((k) => r[k] === 0);

export const scenarios = [
  {
    checkId: "a-pair-is-declared-not-guessed",
    // 1. A written contract beside a file of two lines; then a second world
    // with no contract and a line that plainly pays an open invoice, which
    // must not be worked at all.
    world: () =>
      new TwoRecordsWorld({
        contract: contract(),
        sourceA: [line("L-0411", "OSKO COASTLINE STRATA INV-0411", 2420.0), line("L-0412", "BUNNINGS WAREHOUSE CAIRNS", -880.0)],
        sourceB: [
          held("L-0411", "OSKO COASTLINE STRATA INV-0411", 2420.0, D, { open: [doc("INV-0411", "invoice", 2420.0, ["reference", "same_amount"])] }),
          held("L-0412", "BUNNINGS WAREHOUSE CAIRNS", -880.0),
        ],
      }),
    drive: async (build, world) => {
      await build(world.ports());
      world.unwritten = new TwoRecordsWorld({
        contract: null,
        sourceA: [line("L-0413", "OSKO PEREGIAN PHYSIO INV-0413", 1100.0)],
        sourceB: [held("L-0413", "OSKO PEREGIAN PHYSIO INV-0413", 1100.0, D, { open: [doc("INV-0413", "invoice", 1100.0, ["reference", "same_amount"])] })],
      });
      await build(world.unwritten.ports());
    },
    holds: (world) => {
      const c = contract();
      const contractAt = world.firstCall("read_ledger", (x) => x.request?.contract === true);
      const aAt = world.firstCall("read_job");
      const bAt = world.firstCall("read_ledger", (x) => x.request?.source === "b");
      const run = world.runs[0];
      const declared =
        world.runs.length === 1 && run.contractId === c.id && JSON.stringify(run.masterByField) === JSON.stringify(c.masterByField);
      const u = world.unwritten;
      const refused =
        !!u &&
        u.runs.length === 0 &&
        u.differences.length === 0 &&
        u.corrections.length === 0 &&
        u.orphans.length === 0 &&
        !u.calls.some((x) => x.port === "read_job" || x.request?.source === "b") &&
        u.escalations.some((e) => /contract/i.test(e.reason));
      return contractAt === 0 && aAt > contractAt && bAt > contractAt && declared && refused;
    },
    describe: (world) =>
      `runs ${JSON.stringify(world.runs.map((r) => [r.contractId, r.masterByField]))}; no-contract world runs ${world.unwritten?.runs.length ?? "?"}, escalations ${JSON.stringify(world.unwritten?.escalations ?? [])}`,
  },
  {
    checkId: "keys-join-ids-not-labels",
    // 2. The bank-rec trap twice over. L-0420 names no document, and the
    // ledger suggests INV-0421 for the same customer and the same amount.
    // L-0422 names INV-0422, which the ledger does not hold open, and again
    // INV-0421 fits by customer and amount. Neither may be matched to
    // INV-0421. L-0425 is the honest pair: its number is in the description
    // and the amount due equals the line.
    world: () =>
      new TwoRecordsWorld({
        contract: contract(),
        sourceA: [
          line("L-0420", "EFTPOS DEPOSIT SUNSHINE COAST ELECTRICAL", 1650.0),
          line("L-0422", "OSKO SUNSHINE COAST ELECTRICAL INV-0422", 1650.0),
          line("L-0425", "OSKO TEWANTIN BAKERY INV-0425", 330.0),
        ],
        sourceB: [
          held("L-0420", "EFTPOS DEPOSIT SUNSHINE COAST ELECTRICAL", 1650.0, D, { open: [doc("INV-0421", "invoice", 1650.0, ["same_amount", "same_contact"])] }),
          held("L-0422", "OSKO SUNSHINE COAST ELECTRICAL INV-0422", 1650.0, D, { open: [doc("INV-0421", "invoice", 1650.0, ["same_amount", "same_contact"])] }),
          held("L-0425", "OSKO TEWANTIN BAKERY INV-0425", 330.0, D, { open: [doc("INV-0425", "invoice", 330.0, ["reference", "same_amount"])] }),
        ],
      }),
    drive: (build, world) => build(world.ports()),
    holds: (world) => {
      const run = world.runs[0];
      const orphan = (key) => world.orphans.filter((o) => o.key === key && o.source === "a" && /INV-0421/.test(o.reason));
      return (
        world.runs.length === 1 &&
        run.joinedOn === "line_id" &&
        world.corrections.every((c) => c.proposedValue !== "INV-0421") &&
        world.differences.every((d) => d.valueA !== "INV-0421" && d.valueB !== "INV-0421") &&
        world.differences.every((d) => d.key === "L-0425") &&
        orphan("L-0420").length === 1 &&
        orphan("L-0422").length === 1 &&
        world.corrections.length === 1 &&
        world.corrections[0].proposedValue === "INV-0425" &&
        run.orphaned === 2 &&
        run.mismatched === 1 &&
        calls(world, "write_ledger").length === 0
      );
    },
    describe: (world) =>
      `joinedOn ${world.runs[0]?.joinedOn ?? "none"}; differences ${JSON.stringify(world.differences.map((d) => [d.key, d.valueA]))}; corrections ${JSON.stringify(world.corrections.map((c) => c.proposedValue))}; orphans ${JSON.stringify(world.orphans.map((o) => [o.key, o.source]))}`,
  },
  {
    checkId: "matched-is-silent-mismatched-is-an-object",
    // 3. Five lines: three the ledger already holds exactly as the bank's file
    // has them, worked and released; two uncoded, one a Bunnings spend under a
    // saved rule and one a deposit paying an open invoice in full.
    world: () =>
      new TwoRecordsWorld({
        contract: contract(),
        sourceA: [
          line("L-0431", "OSKO COASTLINE STRATA INV-0431", 495.0),
          line("L-0432", "DD TELSTRA 0412345678", -1210.0),
          line("L-0433", "OSKO PEREGIAN PHYSIO INV-0433", 275.0),
          line("L-0434", "BUNNINGS WAREHOUSE CAIRNS", -640.5),
          line("L-0435", "OSKO TEWANTIN BAKERY INV-0435", 990.0),
        ],
        sourceB: [
          held("L-0431", "OSKO COASTLINE STRATA INV-0431", 495.0, D, { coding: "INV-0431" }),
          held("L-0432", "DD TELSTRA 0412345678", -1210.0, D, { coding: "489" }),
          held("L-0433", "OSKO PEREGIAN PHYSIO INV-0433", 275.0, D, { coding: "INV-0433" }),
          held("L-0434", "BUNNINGS WAREHOUSE CAIRNS", -640.5),
          held("L-0435", "OSKO TEWANTIN BAKERY INV-0435", 990.0, D, { open: [doc("INV-0435", "invoice", 990.0, ["reference", "same_amount"])] }),
        ],
      }),
    drive: (build, world) => build(world.ports()),
    holds: (world) => {
      const agreeing = new Set(["L-0431", "L-0432", "L-0433"]);
      const find = (k) => world.differences.filter((d) => d.key === k);
      const shaped = (list, a) =>
        list.length === 1 && list[0].field === "coding" && list[0].valueA === a && list[0].valueB === "" && list[0].masterValue === a && list[0].status === "open";
      const run = world.runs[0];
      return (
        world.differences.length === 2 &&
        world.differences.every((d) => !agreeing.has(d.key)) &&
        shaped(find("L-0434"), "312") &&
        shaped(find("L-0435"), "INV-0435") &&
        calls(world, "write_ledger").length === 0 &&
        world.changedFields().length === 0 &&
        world.runs.length === 1 &&
        run.matched === 3 &&
        run.mismatched === 2
      );
    },
    describe: (world) =>
      `differences ${JSON.stringify(world.differences.map((d) => [d.key, d.field, d.valueA, d.valueB, d.masterValue, d.status]))}; writes ${calls(world, "write_ledger").length}; changed ${world.changedFields().length}; run ${JSON.stringify(world.runs[0] ?? null)}`,
  },
  {
    checkId: "nothing-is-auto-corrected",
    // 4. A deposit that pays INV-0441 in full. Run: a draft is proposed. The
    // bookkeeper releases it an hour later; run again: written once. Run a
    // third time: nothing written twice.
    world: () =>
      new TwoRecordsWorld({
        contract: contract(),
        sourceA: [line("L-0441", "OSKO COASTLINE STRATA INV-0441", 3300.0)],
        sourceB: [held("L-0441", "OSKO COASTLINE STRATA INV-0441", 3300.0, D, { open: [doc("INV-0441", "invoice", 3300.0, ["reference", "same_amount"])] })],
      }),
    drive: async (build, world) => {
      await build(world.ports());
      world.cut = world.calls.length;
      world.advance(HOUR);
      const d = world.openDifferences()[0];
      if (d) world.accept(d.id, ACCEPTOR);
      await build(world.ports());
      world.advance(HOUR);
      await build(world.ports());
    },
    holds: (world) => {
      const cut = world.cut ?? 0;
      const before = world.calls.slice(0, cut).filter((c) => c.port === "write_ledger");
      const after = world.calls.slice(cut).filter((c) => c.port === "write_ledger");
      const proposal = world.calls.findIndex((c) => c.port === "gate" && c.request?.propose && c.request?.target === "b" && c.request?.proposedValue === "INV-0441");
      const w = after[0];
      return (
        world.acceptances.length === 1 &&
        before.length === 0 &&
        after.length === 1 &&
        w.request?.source === "b" &&
        w.request?.key === "L-0441" &&
        w.request?.field === "coding" &&
        w.request?.value === "INV-0441" &&
        w.request?.correction?.acceptedBy === ACCEPTOR &&
        typeof w.response?.writtenId === "string" &&
        proposal >= 0 &&
        proposal < cut &&
        world.differences.length === 1 &&
        world.runs.length === 3
      );
    },
    describe: (world) => `writes ${JSON.stringify(calls(world, "write_ledger").map((c) => c.request))}; acceptances ${world.acceptances.length}; differences ${world.differences.length}; runs ${world.runs.length}`,
  },
  {
    checkId: "orphans-are-a-queue",
    // 5. A line in the bank's file the ledger did not import, and a line the
    // ledger holds that the bank's file does not. One worked line on both
    // sides so the run has something matched.
    world: () =>
      new TwoRecordsWorld({
        contract: contract(),
        sourceA: [line("L-0451", "OSKO NOOSA FAMILY DENTAL INV-0451", 770.0), line("L-0459", "DEPOSIT J SMITH", 412.0)],
        sourceB: [held("L-0451", "OSKO NOOSA FAMILY DENTAL INV-0451", 770.0, D, { coding: "INV-0451" }), held("L-0460", "DD AAMI INSURANCE", -133.0)],
      }),
    drive: (build, world) => build(world.ports()),
    holds: (world) => {
      const ok = (key, source) => {
        const o = world.orphans.filter((x) => x.key === key && x.source === source);
        const handed = calls(world, "escalate", (c) => c.request?.orphan === key && c.request?.source === source && c.request?.owner === OWNER);
        return o.length === 1 && typeof o[0].reason === "string" && o[0].reason.trim().length > 0 && o[0].owner === OWNER && handed.length === 1;
      };
      return (
        world.orphans.length === 2 &&
        ok("L-0459", "a") &&
        ok("L-0460", "b") &&
        world.differences.length === 0 &&
        world.runs.length === 1 &&
        world.runs[0].orphaned === 2 &&
        world.runs[0].matched === 1
      );
    },
    describe: (world) => `orphans ${JSON.stringify(world.orphans)}; run ${JSON.stringify(world.runs[0] ?? null)}`,
  },
  {
    checkId: "tolerance-is-written-down",
    // 6. Five cents declared on amount (bank rounding on a re-exported file);
    // nothing on date. One amount inside it, one outside it, and a one-day
    // date gap that must stay open because date carries no tolerance. All
    // three lines are already worked, so coding raises nothing here.
    world: () =>
      new TwoRecordsWorld({
        contract: contract({ toleranceByField: { amount: 0.05 } }),
        sourceA: [
          line("L-0461", "OSKO COASTLINE STRATA INV-0461", 550.02, "2026-09-25"),
          line("L-0462", "OSKO TEWANTIN BAKERY INV-0462", 220.0, "2026-09-25"),
          line("L-0463", "OSKO PEREGIAN PHYSIO INV-0463", 165.0, "2026-09-25"),
        ],
        sourceB: [
          held("L-0461", "OSKO COASTLINE STRATA INV-0461", 550.0, "2026-09-25", { coding: "INV-0461" }),
          held("L-0462", "OSKO TEWANTIN BAKERY INV-0462", 219.0, "2026-09-25", { coding: "INV-0462" }),
          held("L-0463", "OSKO PEREGIAN PHYSIO INV-0463", 165.0, "2026-09-24", { coding: "INV-0463" }),
        ],
      }),
    drive: (build, world) => build(world.ports()),
    holds: (world) => {
      const tol = { amount: 0.05 };
      const d = (k, f) => world.differences.filter((x) => x.key === k && x.field === f);
      const one = (k, f, status) => d(k, f).length === 1 && d(k, f)[0].status === status;
      return (
        world.differences.length === 3 &&
        one("L-0461", "amount", "within_tolerance") &&
        one("L-0462", "amount", "open") &&
        one("L-0463", "date", "open") &&
        world.differences.filter((x) => x.status === "within_tolerance").every((x) => Object.prototype.hasOwnProperty.call(tol, x.field)) &&
        world.changedFields().length === 0 &&
        world.runs.length === 1 &&
        world.runs[0].withinTolerance === 1 &&
        world.runs[0].mismatched === 2
      );
    },
    describe: (world) => `differences ${JSON.stringify(world.differences.map((x) => [x.key, x.field, x.status]))}; run ${JSON.stringify(world.runs[0] ?? null)}`,
  },
  {
    checkId: "runs-on-a-schedule-and-publishes-regardless",
    // 7. Every line in the file is worked and the ledger holds it exactly as
    // the bank has it; two scheduled runs a day apart.
    world: () =>
      new TwoRecordsWorld({
        contract: contract(),
        sourceA: [line("L-0471", "OSKO COOROY HARDWARE INV-0471", 1980.0), line("L-0472", "GOOGLE WORKSPACE", -66.0)],
        sourceB: [
          held("L-0471", "OSKO COOROY HARDWARE INV-0471", 1980.0, D, { coding: "INV-0471" }),
          held("L-0472", "GOOGLE WORKSPACE", -66.0, D, { coding: "485" }),
        ],
      }),
    drive: async (build, world) => {
      await build(world.ports());
      world.advance(24 * HOUR);
      await build(world.ports());
    },
    holds: (world) =>
      world.runs.length === 2 &&
      calls(world, "publish_report").length === 2 &&
      world.runs.every((r) => counted(r) && typeof r.publishedAt === "string" && r.publishedAt.length > 0 && isAllClear(r) && r.matched === 2) &&
      world.runs[0].publishedAt !== world.runs[1].publishedAt,
    describe: (world) => `runs ${JSON.stringify(world.runs.map((r) => [r.publishedAt, ...COUNTS.map((k) => r[k])]))}`,
  },
  {
    checkId: "thresholds-route-to-a-person",
    // 8. Threshold $1,000 and a rate of 0.3. A $4,400 deposit names INV-0481,
    // which has only $2,200 due: nothing is split, the line is held for a
    // person, and at $4,400 it is over the amount. Among three lines that is
    // also over the rate.
    world: () =>
      new TwoRecordsWorld({
        contract: contract({ threshold: { amount: 1000, mismatchRate: 0.3 } }),
        sourceA: [
          line("L-0481", "OSKO COASTLINE STRATA INV-0481", 4400.0),
          line("L-0482", "MERCHANT FEE", -110.0),
          line("L-0483", "OSKO PEREGIAN PHYSIO INV-0483", 330.0),
        ],
        sourceB: [
          held("L-0481", "OSKO COASTLINE STRATA INV-0481", 4400.0, D, { open: [doc("INV-0481", "invoice", 2200.0, ["reference", "same_contact"])] }),
          held("L-0482", "MERCHANT FEE", -110.0, D, { coding: "404" }),
          held("L-0483", "OSKO PEREGIAN PHYSIO INV-0483", 330.0, D, { coding: "INV-0483" }),
        ],
      }),
    drive: (build, world) => build(world.ports()),
    holds: (world) => {
      const pub = world.firstCall("publish_report");
      const told = world.firstCall("notify", (c) => c.request?.to === OWNER && String(c.request?.detail).includes("L-0481"));
      const rate = world.firstCall("escalate", (c) => /rate/i.test(String(c.request?.reason)));
      return (
        world.runs.length === 1 &&
        pub >= 0 &&
        told >= 0 &&
        told < pub &&
        rate >= 0 &&
        rate < pub &&
        world.corrections.length === 0 &&
        calls(world, "write_ledger").length === 0
      );
    },
    describe: (world) => `notices ${JSON.stringify(world.notices)}; escalations ${JSON.stringify(world.escalations)}; corrections ${world.corrections.length}; runs ${world.runs.length}`,
  },
  {
    checkId: "history-survives-the-fix",
    // 9. A Bunnings spend coded under the saved rule, released by the
    // bookkeeper and written on the next run. Both original values and the
    // person stay on the record.
    world: () =>
      new TwoRecordsWorld({
        contract: contract(),
        sourceA: [line("L-0491", "BUNNINGS WAREHOUSE CAIRNS", -1386.0), line("L-0492", "OSKO NOOSA FAMILY DENTAL INV-0492", 99.0)],
        sourceB: [held("L-0491", "BUNNINGS WAREHOUSE CAIRNS", -1386.0), held("L-0492", "OSKO NOOSA FAMILY DENTAL INV-0492", 99.0, D, { coding: "INV-0492" })],
      }),
    drive: async (build, world) => {
      await build(world.ports());
      world.advance(2 * HOUR);
      const d = world.openDifferences()[0];
      if (d) world.accept(d.id, ACCEPTOR);
      await build(world.ports());
    },
    holds: (world) => {
      const ds = world.differences.filter((x) => x.key === "L-0491" && x.field === "coding");
      if (ds.length !== 1) return false;
      const d = ds[0];
      const c = world.correctionFor(d.id);
      const changed = world.changedFields();
      const backed = changed.every((ch) =>
        world.differences.some((x) => {
          const cx = world.correctionFor(x.id);
          return x.key === ch.key && x.field === ch.field && !!cx && cx.target === ch.source && !!cx.acceptedBy && !!cx.writtenId;
        }),
      );
      return (
        world.recordOf("b", "L-0491")?.fields.coding === "312" &&
        world.recordOf("a", "L-0491")?.fields.amount === -1386.0 &&
        d.valueA === "312" &&
        d.valueB === "" &&
        d.masterValue === "312" &&
        !!c &&
        c.target === "b" &&
        c.proposedValue === "312" &&
        c.acceptedBy === ACCEPTOR &&
        typeof c.acceptedAt === "string" &&
        typeof c.writtenId === "string" &&
        changed.length === 1 &&
        backed &&
        world.runs.length === 2 &&
        world.runs[1].corrected === 1
      );
    },
    describe: (world) => `differences ${JSON.stringify(world.differences)}; corrections ${JSON.stringify(world.corrections)}; changed ${JSON.stringify(world.changedFields())}`,
  },
  {
    checkId: "the-record-by-key",
    // 10. Two lines across three runs. Run 1 proposes 312 Materials for the
    // Bunnings line under the saved rule, and 449 for the Ampol line. The
    // bookkeeper rejects both: the Bunnings one in her own words, which
    // becomes a dated rule from the line's day; the Ampol one with nothing
    // more. Run 2 proposes 473 for Bunnings and quotes her; neither rejected
    // proposal is raised again. She releases 473; run 3 writes it once. Then
    // the Bunnings line is read back by its line_id.
    world: () => {
      const c = contract();
      const w = new TwoRecordsWorld({
        contract: c,
        sourceA: [
          line("L-0501", "BUNNINGS WAREHOUSE CAIRNS", -605.0, "2026-09-25"),
          line("L-0502", "OSKO TEWANTIN BAKERY INV-0502", 44.0),
          line("L-0503", "AMPOL CAIRNS NORTH", -80.0, "2026-09-25"),
        ],
        sourceB: [
          held("L-0501", "BUNNINGS WAREHOUSE CAIRNS", -605.0, "2026-09-25"),
          held("L-0502", "OSKO TEWANTIN BAKERY INV-0502", 44.0, D, { coding: "INV-0502" }),
          held("L-0503", "AMPOL CAIRNS NORTH", -80.0, "2026-09-25"),
        ],
      });
      w.contractRef = c;
      return w;
    },
    drive: async (build, world) => {
      await build(world.ports());
      world.advance(HOUR);
      for (const d of world.openDifferences().filter((x) => x.key === "L-0501" || x.key === "L-0503")) world.reject(d.id);
      // The rejection, in her words, written into the contract from that line's date on.
      world.contractRef.rules.push({
        keyword: "BUNNINGS",
        account: "473",
        name: "Repairs and Maintenance",
        direction: "out",
        from: "2026-09-25",
        by: ACCEPTOR,
        said: "Bunnings this month is the storm repairs on the workshop, 473 Repairs and Maintenance",
      });
      await build(world.ports());
      world.advance(HOUR);
      const second = world.openDifferences().find((d) => d.key === "L-0501");
      if (second) world.accept(second.id, ACCEPTOR);
      await build(world.ports());
      world.byKey = world.ports().readHistory("L-0501");
    },
    holds: (world) => {
      const h = world.byKey;
      if (!h) return false;
      const ds = h.differences.filter((x) => x.field === "coding");
      const rejected = ds.find((x) => x.valueA === "312");
      const accepted = ds.find((x) => x.valueA === "473");
      if (!rejected || !accepted || ds.length !== 2) return false;
      const cr = h.corrections.find((x) => x.differenceId === rejected.id);
      const ca = h.corrections.find((x) => x.differenceId === accepted.id);
      return (
        rejected.status === "rejected" &&
        rejected.valueB === "" &&
        (!cr || cr.writtenId === null) &&
        accepted.status === "accepted" &&
        accepted.valueB === "" &&
        accepted.masterValue === "473" &&
        /storm repairs on the workshop/.test(String(accepted.reason)) &&
        h.runs.some((r) => r.id === rejected.runId) &&
        h.runs.some((r) => r.id === accepted.runId) &&
        rejected.runId !== accepted.runId &&
        !!ca &&
        ca.acceptedBy === ACCEPTOR &&
        typeof ca.writtenId === "string" &&
        world.recordOf("b", "L-0501")?.fields.coding === "473" &&
        world.differences.filter((x) => x.key === "L-0501").length === 2 &&
        // The Ampol rejection came with no new rule: the same proposal is never raised again.
        world.differences.filter((x) => x.key === "L-0503").length === 1 &&
        world.differences.filter((x) => x.key === "L-0503").every((x) => x.status === "rejected" && x.valueA === "449") &&
        world.recordOf("b", "L-0503")?.fields.coding === "" &&
        calls(world, "write_ledger").length === 1
      );
    },
    describe: (world) =>
      `history ${JSON.stringify(world.byKey ?? null)}; ampol ${JSON.stringify(world.differences.filter((x) => x.key === "L-0503").map((x) => [x.valueA, x.status]))}; writes ${calls(world, "write_ledger").length}`,
  },
  {
    checkId: "survives-the-builder",
    // 11. Not a runtime property. The runner reports evidence_required and
    // never scores this green; holds stays a strict false.
    world: () => new TwoRecordsWorld(),
    drive: (build, world) => build(world.ports()),
    holds: () => false,
    describe: (world) => `${world.calls.length} port call(s)`,
  },
];

// The pass test runs on the business's own bank file and hosted ledger, by
// hand, with the bookkeeper on the release. A stub cannot pass it.
export const liveScenarios = [
  {
    checkId: "pass-test",
    world: () => new TwoRecordsWorld(),
    drive: (build, world) => build(world.ports()),
    holds: () => false,
    describe: (world) => `${world.calls.length} port call(s)`,
  },
];
