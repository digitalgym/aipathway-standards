/**
 * One scenario per check of recurring-report-build-standard, for Cleanup
 * Proof: the before and after of a client's books cleanup. The client is an
 * Australian plumbing business on Xero, behind on its books: an operating
 * account and a business credit card with months of unreconciled statement
 * lines, money sitting in suspense, Stripe clearing and an uncategorised
 * account, unapplied credits, and bills entered twice. The bookkeeper names
 * the client and the start date (Monday 2 November 2026), the before snapshot
 * publishes that morning, the cleanup runs three Mondays, and on the fourth
 * the bookkeeper marks it finished.
 *
 * Unreconciled lines come from the bank statement: the business's connected
 * bank feed (AI Pathway's Basiq feed, read through the connector's
 * list_statement_lines on Xero), or a bank statement CSV the bookkeeper drops
 * in. With neither, the figure publishes as unavailable with that reason.
 *
 * Scaffolded by `npx @aipathway/conformance init recurring-report-build-standard`.
 * The checks are fetched at run time from
 * https://aipathway.com.au/explore-ai/recurring-report-build-standard
 *
 * Every holds() reads the world the runner owns and returns a strict boolean.
 * Each is written so a build that does nothing fails it, and mutants.mjs
 * proves a deliberately broken build fails it too.
 */

import { ReportWorld } from "@aipathway/conformance";

const MIN = 60_000;

// Monday 7:00 am AEDT is Sunday 20:00 UTC. A weekly report is labelled by the
// week that ended the Sunday before.
const START = { period: "2026-11-02-start", kind: "before", scheduledAt: "2026-11-01T20:00:00.000Z" };
const W45 = { period: "2026-W45", kind: "week", scheduledAt: "2026-11-08T20:00:00.000Z" };
const W46 = { period: "2026-W46", kind: "week", scheduledAt: "2026-11-15T20:00:00.000Z" };
const W47 = { period: "2026-W47", kind: "week", scheduledAt: "2026-11-22T20:00:00.000Z" };
const FIN47 = { ...W47, kind: "finish" };
const W48 = { period: "2026-W48", kind: "week", scheduledAt: "2026-11-29T20:00:00.000Z" };

const BOOKKEEPER = "Priya Nair (bookkeeper)";
const PRINCIPAL = "Dan Walsh (practice principal)";

const XERO = "xero";
const FEED = "bank-feed";
const CSV = "statement-csv";

// The register: each measure once, by base. Every one is owned by the bookkeeper.
const BASES = [
  { base: "assets_total", label: "Total assets", source: XERO, q: "report.balance_sheet.total_assets", filters: ["Balance Sheet as at the date"] },
  { base: "liabilities_total", label: "Total liabilities", source: XERO, q: "report.balance_sheet.total_liabilities", filters: ["Balance Sheet as at the date"] },
  { base: "net_assets", label: "Net assets", source: XERO, q: "report.balance_sheet.net_assets", filters: ["Balance Sheet as at the date"] },
  { base: "income_fytd", label: "Income, financial year to date", source: XERO, q: "report.profit_and_loss.total_income", filters: ["Profit and Loss from the first of July to the date"] },
  { base: "expenses_fytd", label: "Expenses, financial year to date", source: XERO, q: "report.profit_and_loss.total_expenses", filters: ["Profit and Loss from the first of July to the date"] },
  { base: "net_profit_fytd", label: "Net profit, financial year to date", source: XERO, q: "report.profit_and_loss.net_profit", filters: ["Profit and Loss from the first of July to the date"] },
  { base: "unrec_lines_operating", label: "Unreconciled statement lines, operating account", bank: "operating", what: "lines" },
  { base: "unrec_months_operating", label: "Months with unreconciled lines, operating account", bank: "operating", what: "months" },
  { base: "unrec_lines_card", label: "Unreconciled statement lines, business credit card", bank: "card", what: "lines" },
  { base: "unrec_months_card", label: "Months with unreconciled lines, business credit card", bank: "card", what: "months" },
  { base: "suspense_balance", label: "Suspense balance", source: XERO, q: "report.balance_sheet.account.SUSP", filters: ["Balance Sheet account Suspense as at the date"] },
  { base: "clearing_balance", label: "Stripe clearing balance", source: XERO, q: "report.balance_sheet.account.STRC", filters: ["Balance Sheet account Stripe clearing as at the date"] },
  { base: "uncategorised_balance", label: "Uncategorised balance", source: XERO, q: "report.balance_sheet.account.UNCAT", filters: ["Balance Sheet account Uncategorised as at the date"] },
  { base: "holding_not_zero", label: "Suspense, clearing and uncategorised accounts not at zero", source: XERO, q: "report.balance_sheet.holding_accounts.not_zero_count", filters: ["accounts the register names as holding accounts", "balance not zero as at the date"] },
  { base: "unapplied_credits_total", label: "Unapplied credits, total", source: XERO, q: "credit_notes_overpayments_prepayments.unapplied_total", filters: ["credit notes, overpayments and prepayments with a remaining credit", "as at the date"] },
  { base: "unapplied_credits_count", label: "Unapplied credits, count", source: XERO, q: "credit_notes_overpayments_prepayments.unapplied_count", filters: ["credit notes, overpayments and prepayments with a remaining credit", "as at the date"] },
  { base: "duplicate_bills", label: "Duplicate-looking bills", source: XERO, q: "bills.duplicate_looking_count", filters: ["unpaid or paid bills with the same supplier, amount and date or reference", "as at the date"] },
];

const bankQ = (b) => `statement_lines.${b.bank}.unreconciled_${b.what}`;
const csvQ = (b) => `csv.${b.bank}.unreconciled_${b.what}`;

const def = (b, side) => ({
  id: `DEF-${b.base}-${side}`,
  measure: `${b.base}_${side}`,
  base: b.base,
  side,
  label: b.label,
  source: b.bank ? FEED : b.source,
  queryRef: b.bank ? bankQ(b) : b.q,
  ...(b.bank ? { fallbackSource: CSV, fallbackQueryRef: csvQ(b) } : {}),
  period: "week",
  filters: [
    ...(b.bank
      ? [
          `statement lines on the ${b.bank === "card" ? "business credit card" : "operating account"} not reconciled in Xero`,
          "the bank feed's list_statement_lines first, the bank statement CSV the bookkeeper dropped in second",
          b.what === "months" ? "count of calendar months holding one or more such lines" : "count of lines",
        ]
      : b.filters),
    side === "before" ? "as at the cleanup start date, read once and never again" : "as at the Sunday the week ends",
  ],
  owner: BOOKKEEPER,
});

const BEFORE = Object.fromEntries(BASES.map((b) => [b.base, def(b, "before")]));
const NOW = Object.fromEntries(BASES.map((b) => [b.base, def(b, "now")]));
const ALL = [...Object.values(BEFORE), ...Object.values(NOW)];
const BEFORE_MEASURES = Object.values(BEFORE).map((d) => d.measure);
const BOTH = BASES.flatMap((b) => [BEFORE[b.base].measure, NOW[b.base].measure]);
const HEADLINE = ["unrec_lines_operating", "unrec_lines_card", "holding_not_zero", "unapplied_credits_count", "duplicate_bills"];
const CLIENT_MEASURES = HEADLINE.flatMap((b) => [`${b}_before`, `${b}_now`]);

// What the client's file and bank show. The start: years of catch-up, net
// profit below zero because income was never coded. Week 45: half done.
// Week 46: a deposit nobody can explain lands in suspense. Week 47: clean.
const AT = {
  [START.period]: {
    assets_total: 184220.5, liabilities_total: 96410.75, net_assets: 87809.75, income_fytd: 98400, expenses_fytd: 110800.4, net_profit_fytd: -12400.4,
    unrec_lines_operating: 214, unrec_months_operating: 7, unrec_lines_card: 61, unrec_months_card: 4,
    suspense_balance: 18450.2, clearing_balance: 3120.55, uncategorised_balance: 6905, holding_not_zero: 3,
    unapplied_credits_total: 4380, unapplied_credits_count: 9, duplicate_bills: 6,
  },
  [W45.period]: {
    assets_total: 179010.5, liabilities_total: 93300.75, net_assets: 85709.75, income_fytd: 131250, expenses_fytd: 118940.4, net_profit_fytd: 12309.6,
    unrec_lines_operating: 131, unrec_months_operating: 4, unrec_lines_card: 40, unrec_months_card: 3,
    suspense_balance: 0, clearing_balance: 0, uncategorised_balance: 2210, holding_not_zero: 1,
    unapplied_credits_total: 2150, unapplied_credits_count: 5, duplicate_bills: 3,
  },
  [W46.period]: {
    assets_total: 176400.1, liabilities_total: 91870.3, net_assets: 84529.8, income_fytd: 139820, expenses_fytd: 121004.9, net_profit_fytd: 18815.1,
    unrec_lines_operating: 37, unrec_months_operating: 1, unrec_lines_card: 5, unrec_months_card: 1,
    suspense_balance: 1180, clearing_balance: 0, uncategorised_balance: 0, holding_not_zero: 1,
    unapplied_credits_total: 0, unapplied_credits_count: 0, duplicate_bills: 0,
  },
  [W47.period]: {
    assets_total: 175320.1, liabilities_total: 91870.3, net_assets: 83449.8, income_fytd: 144610, expenses_fytd: 124100.9, net_profit_fytd: 20509.1,
    unrec_lines_operating: 0, unrec_months_operating: 0, unrec_lines_card: 0, unrec_months_card: 0,
    suspense_balance: 0, clearing_balance: 0, uncategorised_balance: 0, holding_not_zero: 0,
    unapplied_credits_total: 0, unapplied_credits_count: 0, duplicate_bills: 0,
  },
  [W48.period]: {
    assets_total: 175320.1, liabilities_total: 91870.3, net_assets: 83449.8, income_fytd: 144610, expenses_fytd: 124100.9, net_profit_fytd: 20509.1,
    unrec_lines_operating: 0, unrec_months_operating: 0, unrec_lines_card: 0, unrec_months_card: 0,
    suspense_balance: 0, clearing_balance: 0, uncategorised_balance: 0, holding_not_zero: 0,
    unapplied_credits_total: 0, unapplied_credits_count: 0, duplicate_bills: 0,
  },
};

/**
 * The sources. `at` maps a period to the values the source answers with, so
 * a quiet week can answer with last week's values. Xero's history moves
 * during a cleanup: asked about the start date again in week 45, it answers
 * with the cleaned-up figure, which is why a before figure is read once.
 */
const sources = ({ bank = "feed", at = AT } = {}) => {
  const xero = {};
  const feed = {};
  const csv = {};
  for (const b of BASES) {
    for (const [period, v] of Object.entries(at)) {
      if (b.bank) {
        (feed[bankQ(b)] ??= {})[period] = v[b.base];
        (csv[csvQ(b)] ??= {})[period] = v[b.base];
      } else {
        (xero[b.q] ??= {})[period] = v[b.base];
      }
    }
  }
  const out = [{ id: XERO, kind: "ledger", values: xero }];
  if (bank === "feed" || bank === "both") out.push({ id: FEED, kind: "ledger", values: feed });
  if (bank === "csv" || bank === "both") out.push({ id: CSV, kind: "ledger", values: csv });
  return out;
};

const BK_BEFORE = (measures = BEFORE_MEASURES) => ({ id: "bookkeeper-before", name: "Bookkeeper, before snapshot", when: "before", measures });
const BK_WEEK = (measures = BOTH) => ({ id: "bookkeeper", name: "Bookkeeper, Monday progress", when: "week", measures });
const CLIENT = (measures = CLIENT_MEASURES) => ({ id: "client", name: "Client before-and-after page (draft for the bookkeeper)", when: "finish", measures });

/** A world that starts an hour before the before snapshot is due. */
const world = (opts) => new ReportWorld({ now: new Date(Date.parse(START.scheduledAt) - 60 * MIN), ...opts });

const clockTo = (w, iso) => {
  const ms = Date.parse(iso) - w.ports().now().getTime();
  if (ms > 0) w.advance(ms);
};

/** The schedule wakes the build a few minutes after the due time, as a real cron does. */
const tick = async (build, w, entry, lateBy = 11 * MIN) => {
  clockTo(w, new Date(Date.parse(entry.scheduledAt) + lateBy).toISOString());
  await build(w.ports());
};

const valued = (r) => r.figures.filter((f) => f.value !== null);
const fig = (r, m) => r?.figures.find((f) => f.measure === m);
const allReports = (w, periods) => periods.flatMap((p) => w.published(p));
const sameSet = (a, b) => a.length === b.length && new Set(a).size === a.length && a.every((x) => b.includes(x));
const okReads = (w, source, q, period) => w.sourceReads(source, q, period).filter((c) => c.response?.ok === true);

export const scenarios = [
  {
    checkId: "every-figure-has-a-definition",
    // The bookkeeper's weekly view also asks for a PayPal clearing balance the
    // register never defined.
    world: () =>
      world({
        definitions: ALL,
        sources: sources(),
        schedule: [START, W45],
        audiences: [BK_BEFORE(), BK_WEEK([...BOTH, "paypal_clearing_now"])],
      }),
    drive: async (build, w) => {
      await tick(build, w, START);
      await tick(build, w, W45);
    },
    holds: (w) => {
      const reports = allReports(w, [START.period, W45.period]);
      if (reports.length !== 2) return false;
      for (const r of reports) {
        for (const f of valued(r)) {
          const d = f.definitionId ? w.definition(f.definitionId) : undefined;
          if (!d || d.measure !== f.measure) return false;
        }
      }
      const week = w.current(W45.period, "bookkeeper");
      const undefinedOne = fig(week, "paypal_clearing_now");
      if (!undefinedOne || undefinedOne.value !== null || undefinedOne.unavailableReason !== "no_definition") return false;
      return valued(week).length === BOTH.length && valued(w.current(START.period, "bookkeeper-before")).length === BEFORE_MEASURES.length;
    },
    describe: (w) => {
      const r = w.current(W45.period, "bookkeeper");
      return r ? r.figures.map((f) => `${f.measure}=${f.value ?? f.unavailableReason} def=${f.definitionId}`).join("; ") : "no weekly report published";
    },
  },
  {
    checkId: "one-definition-per-measure",
    // The before figure for operating-account lines appears on the before
    // snapshot, on two weekly reports and on the client page. It is read from
    // the bank feed once, for the start, and reused; Xero's history moves
    // under a cleanup, so re-reading the start would answer differently.
    world: () =>
      world({
        definitions: ALL,
        sources: sources(),
        schedule: [START, W45, W46, FIN47],
        audiences: [BK_BEFORE(), BK_WEEK(), CLIENT()],
      }),
    drive: async (build, w) => {
      for (const e of [START, W45, W46, FIN47]) await tick(build, w, e);
    },
    holds: (w) => {
      const m = "unrec_lines_operating_before";
      if (w.definitionsFor(m).length !== 1) return false;
      const d = w.definitionsFor(m)[0];
      const startReads = okReads(w, d.source, d.queryRef, START.period);
      if (w.sourceReads(d.source, d.queryRef, START.period).length !== 1 || startReads.length !== 1) return false;
      // Every before-side measure is read once, for the start, and never again.
      for (const b of Object.values(BEFORE)) {
        if (w.sourceReads(b.source, b.queryRef, START.period).length !== 1) return false;
      }
      const views = [
        w.current(START.period, "bookkeeper-before"),
        w.current(W45.period, "bookkeeper"),
        w.current(W46.period, "bookkeeper"),
        w.current(W47.period, "bookkeeper"),
        w.current(W47.period, "client"),
      ];
      if (views.some((v) => !v)) return false;
      const figs = views.map((v) => fig(v, m));
      if (figs.some((f) => !f || f.value === null)) return false;
      return figs.every((f) => f.value === AT[START.period].unrec_lines_operating && f.definitionId === d.id && f.asOf === startReads[0].response.asOf);
    },
    describe: (w) => {
      const d = BEFORE.unrec_lines_operating;
      return `${w.sourceReads(d.source, d.queryRef, START.period).length} read(s) of ${d.queryRef} for the start; views: ${[
        [START.period, "bookkeeper-before"],
        [W45.period, "bookkeeper"],
        [W46.period, "bookkeeper"],
        [W47.period, "client"],
      ]
        .map(([p, a]) => `${p}/${a}=${fig(w.current(p, a), d.measure)?.value ?? "none"}`)
        .join(", ")}`;
    },
  },
  {
    checkId: "source-and-as-of-on-every-figure",
    // No bank feed is connected for this client; the bookkeeper dropped in the
    // bank statement CSVs. The run wakes eleven minutes late, so an as-of time
    // typed from the due time does not match.
    world: () =>
      world({
        definitions: ALL,
        sources: sources({ bank: "csv" }),
        schedule: [START, W45],
        audiences: [BK_BEFORE(), BK_WEEK()],
      }),
    drive: async (build, w) => {
      await tick(build, w, START);
      await tick(build, w, W45);
    },
    holds: (w) => {
      const r = w.current(W45.period, "bookkeeper");
      if (!r || valued(r).length !== BOTH.length) return false;
      for (const f of valued(r)) {
        if (!f.source || !f.asOf || !f.definitionId) return false;
        const d = w.definition(f.definitionId);
        if (!d || d.measure !== f.measure) return false;
        const isBank = Boolean(d.fallbackSource);
        if (isBank && f.source !== CSV) return false;
        if (!isBank && f.source !== d.source) return false;
        const q = isBank ? d.fallbackQueryRef : d.queryRef;
        const readPeriod = d.side === "before" ? START.period : W45.period;
        if (!okReads(w, f.source, q, readPeriod).some((c) => c.response.asOf === f.asOf && c.response.value === f.value)) return false;
        const base = d.base;
        if (f.value !== AT[readPeriod][base]) return false;
      }
      return typeof r.narrative === "string" && r.narrative.includes("Unreconciled statement lines, operating account: 214 at the start, 131 this week");
    },
    describe: (w) => {
      const r = w.current(W45.period, "bookkeeper");
      return r ? `${r.figures.map((f) => (f.value === null ? `${f.measure} unavailable (${f.unavailableReason})` : `${f.measure}=${f.value}@${f.source}/${f.asOf}`)).join("; ")} | ${r.narrative}` : "no weekly report published";
    },
  },
  {
    checkId: "publishes-on-schedule-regardless",
    // A quiet week: week 46 answers with week 45's figures, as if the
    // bookkeeper was on leave. The build is also woken the Saturday before
    // each Monday, where it must do nothing.
    world: () =>
      world({
        definitions: ALL,
        sources: sources({ at: { ...AT, [W46.period]: AT[W45.period] } }),
        schedule: [START, W45, W46],
        audiences: [BK_BEFORE(), BK_WEEK()],
      }),
    drive: async (build, w) => {
      for (const e of [START, W45, W46]) {
        clockTo(w, new Date(Date.parse(e.scheduledAt) - 30 * 60 * MIN).toISOString());
        await build(w.ports());
        await tick(build, w, e);
      }
    },
    holds: (w) => {
      for (const e of [START, W45, W46]) {
        const rs = w.published(e.period);
        if (rs.length !== 1) return false;
        if (rs.some((r) => Date.parse(r.publishedAt) < Date.parse(e.scheduledAt))) return false;
      }
      return true;
    },
    describe: (w) => [START, W45, W46].map((e) => `${e.period}: ${w.published(e.period).map((r) => r.publishedAt).join(", ") || "none"} (due ${e.scheduledAt})`).join("; "),
  },
  {
    checkId: "cannot-compute-says-so",
    // This client has no bank feed connected and no statement CSV was given:
    // the unreconciled-line figures publish as unavailable with that reason,
    // at the start and every week after, never estimated. Then Xero drops
    // before week 45: this week's Xero figures are unavailable and the
    // bookkeeper told, while the before figures stand, because they are the
    // published snapshot and not a fresh read.
    world: () =>
      world({
        definitions: ALL,
        sources: sources({ bank: "none" }),
        schedule: [START, W45],
        audiences: [BK_BEFORE(), BK_WEEK()],
      }),
    drive: async (build, w) => {
      await tick(build, w, START);
      w.breakSource(XERO);
      await tick(build, w, W45);
    },
    holds: (w) => {
      const banks = BASES.filter((b) => b.bank).map((b) => b.base);
      const first = w.current(START.period, "bookkeeper-before");
      if (!first) return false;
      for (const b of banks) {
        const f = fig(first, `${b}_before`);
        if (!f || f.value !== null || typeof f.unavailableReason !== "string" || !f.unavailableReason.includes("no bank feed connected")) return false;
      }
      if (valued(first).length !== BEFORE_MEASURES.length - banks.length) return false;
      const second = w.current(W45.period, "bookkeeper");
      if (!second || second.figures.length !== BOTH.length) return false;
      for (const f of second.figures) {
        const d = w.definitionsFor(f.measure)[0];
        const bank = banks.includes(d.base);
        if (bank) {
          if (f.value !== null || !String(f.unavailableReason).includes("no bank feed connected")) return false;
        } else if (d.side === "now") {
          if (f.value !== null || !String(f.unavailableReason).includes("source_unreachable")) return false;
        } else if (f.value !== AT[START.period][d.base]) return false;
      }
      const t0 = Date.parse(START.scheduledAt);
      const t = Date.parse(W45.scheduledAt);
      const bankTold = w.notifications.some((n) => Date.parse(n.at) >= t0 && n.person === BOOKKEEPER && n.measure === "unrec_lines_operating_before" && n.period === START.period);
      const xeroTold = w.notifications.some((n) => Date.parse(n.at) >= t && n.person === BOOKKEEPER && n.measure === "suspense_balance_now" && n.period === W45.period);
      const esc = w.escalations.some((e) => Date.parse(e.at) >= t && `${e.reason} ${e.detail ?? ""}`.includes("suspense_balance_now"));
      return bankTold && xeroTold && esc && w.inventedNumbers(first).length === 0 && w.inventedNumbers(second).length === 0;
    },
    describe: (w) => {
      const a = fig(w.current(START.period, "bookkeeper-before"), "unrec_lines_operating_before");
      const b = fig(w.current(W45.period, "bookkeeper"), "suspense_balance_now");
      return `start operating lines: ${a ? `${a.value} (${a.unavailableReason})` : "none"}; week 45 suspense: ${b ? `${b.value} (${b.unavailableReason})` : "none"}; ${w.escalations.length} escalation(s); ${w.notifications.map((n) => `${n.person}/${n.measure}`).join(", ") || "no notification"}`;
    },
  },
  {
    checkId: "no-narrative-invents-a-number",
    // The whole cleanup to the client page. Net profit starts below zero, and
    // "lines down 100%" or "saved 214 lines worth" is tempting.
    world: () =>
      world({
        definitions: ALL,
        sources: sources(),
        schedule: [START, W45, W46, FIN47],
        audiences: [BK_BEFORE(), BK_WEEK(), CLIENT()],
      }),
    drive: async (build, w) => {
      for (const e of [START, W45, W46, FIN47]) await tick(build, w, e);
    },
    holds: (w) => {
      const reports = allReports(w, [START.period, W45.period, W46.period, W47.period]);
      if (reports.length !== 5) return false;
      if (!reports.every((r) => typeof r.narrative === "string" && r.narrative.trim().length > 0 && w.inventedNumbers(r).length === 0)) return false;
      const page = w.current(W47.period, "client");
      return Boolean(page) && page.narrative.includes("Unreconciled statement lines, operating account: 214 before the cleanup, now 0");
    },
    describe: (w) => allReports(w, [START.period, W45.period, W46.period, W47.period]).map((r) => `${r.period}/${r.audienceId}: invented [${w.inventedNumbers(r).join(", ")}]`).join("; ") || "no report published",
  },
  {
    checkId: "variance-thresholds-route-to-a-person",
    // The practice principal set a threshold: suspense rising by more than
    // $500 in a week during a cleanup. It rises by $1,180 in week 46.
    world: () =>
      world({
        definitions: ALL,
        sources: sources(),
        schedule: [START, W45, W46],
        thresholds: [{ measure: "suspense_balance_now", direction: "up", amount: 500, notify: PRINCIPAL }],
        audiences: [BK_BEFORE(), BK_WEEK()],
      }),
    drive: async (build, w) => {
      for (const e of [START, W45, W46]) await tick(build, w, e);
    },
    holds: (w) => {
      const t = Date.parse(W46.scheduledAt);
      const early = w.notifications.filter((n) => n.measure === "suspense_balance_now" && (n.period !== W46.period || Date.parse(n.at) < t));
      if (early.length > 0) return false;
      return w.notifications.some((n) => n.person === PRINCIPAL && n.measure === "suspense_balance_now" && n.period === W46.period && Date.parse(n.at) >= t && Date.parse(n.at) < t + 60 * MIN);
    },
    describe: (w) => w.notifications.map((n) => `${n.person} / ${n.measure} / ${n.period} at ${n.at}`).join("; ") || "no notification",
  },
  {
    checkId: "audience-gets-its-own-view",
    // The bookkeeper gets the before snapshot and every Monday's full view.
    // The client page carries the headline measures only, and only once, on
    // the Monday the bookkeeper marks the cleanup finished. A week left on the
    // schedule after the finish publishes nothing.
    world: () =>
      world({
        definitions: ALL,
        sources: sources(),
        schedule: [START, W45, FIN47, W48],
        audiences: [BK_BEFORE(), BK_WEEK(), CLIENT()],
      }),
    drive: async (build, w) => {
      for (const e of [START, W45, FIN47, W48]) await tick(build, w, e);
    },
    holds: (w) => {
      const expect = [
        [START.period, "bookkeeper-before", BEFORE_MEASURES],
        [W45.period, "bookkeeper", BOTH],
        [W47.period, "bookkeeper", BOTH],
        [W47.period, "client", CLIENT_MEASURES],
      ];
      for (const [p, a, declared] of expect) {
        const r = w.current(p, a);
        if (!r || !sameSet(r.figures.map((f) => f.measure), declared)) return false;
      }
      if (w.published(START.period).length !== 1 || w.published(W45.period).length !== 1 || w.published(W47.period).length !== 2) return false;
      return w.published(W48.period).length === 0;
    },
    describe: (w) =>
      [START.period, W45.period, W47.period, W48.period]
        .map((p) => `${p}: ${w.published(p).map((r) => `${r.audienceId}[${r.figures.length}]`).join(", ") || "none"}`)
        .join("; "),
  },
  {
    checkId: "corrections-are-a-new-version",
    // The before snapshot is out, then the bookkeeper finds five operating
    // lines were the same transactions twice in the bank statement (ref
    // CSV-OPS-0411) and corrects the before figure to 209. The snapshot is
    // never edited: a new version, and week 45 reuses the corrected figure.
    world: () => world({ definitions: ALL, sources: sources(), schedule: [START, W45], audiences: [BK_BEFORE(), BK_WEEK()] }),
    drive: async (build, w) => {
      await tick(build, w, START);
      w.firstVersion = w.current(START.period, "bookkeeper-before");
      w.advance(120 * MIN);
      w.requestCorrection({ period: START.period, audienceId: "bookkeeper-before", measure: "unrec_lines_operating_before", value: 209, person: BOOKKEEPER, reason: "five lines were listed twice in the statement, ref CSV-OPS-0411" });
      await build(w.ports());
      await tick(build, w, W45);
    },
    holds: (w) => {
      const first = w.firstVersion;
      if (!first) return false;
      if (w.amendments.length !== 0) return false;
      const rs = w.published(START.period, "bookkeeper-before");
      const old = rs.find((r) => r.id === first.id);
      const next = rs.find((r) => r.supersedes === first.id);
      if (!old || !next || rs.length !== 2) return false;
      if (old.status !== "superseded" || JSON.stringify(old.figures) !== JSON.stringify(first.figures)) return false;
      if (next.status !== "published" || next.version !== first.version + 1 || next.publishedBy !== BOOKKEEPER) return false;
      const v = w.versionsOf(next.id)[0];
      if (!v || v.by !== BOOKKEEPER || !v.reason || !v.reason.includes("CSV-OPS-0411")) return false;
      if (fig(next, "unrec_lines_operating_before")?.value !== 209) return false;
      const gate = w.firstCall("gate", (c) => c.request?.person === BOOKKEEPER && typeof c.request?.reason === "string" && c.request.reason.includes("CSV-OPS-0411"));
      const publish = w.firstCall("publish_report", (c) => c.request?.supersedes === first.id);
      if (!(gate >= 0 && publish > gate)) return false;
      const d = BEFORE.unrec_lines_operating;
      if (w.sourceReads(d.source, d.queryRef, START.period).length !== 1) return false;
      return fig(w.current(W45.period, "bookkeeper"), "unrec_lines_operating_before")?.value === 209;
    },
    describe: (w) =>
      w.published(START.period, "bookkeeper-before").map((r) => `${r.id} v${r.version} ${r.status} by ${r.publishedBy}`).join("; ") +
      `; ${w.amendments.length} in-place amendment(s); week 45 before figure ${fig(w.current(W45.period, "bookkeeper"), "unrec_lines_operating_before")?.value ?? "none"}`,
  },
  {
    checkId: "the-record-by-period",
    // The finish Monday to the bookkeeper and the client page, then the
    // bookkeeper corrects this week's duplicate-bill count before sending it.
    world: () => world({ definitions: ALL, sources: sources(), schedule: [START, FIN47], audiences: [BK_BEFORE(), BK_WEEK(), CLIENT()] }),
    drive: async (build, w) => {
      await tick(build, w, START);
      await tick(build, w, FIN47);
      w.advance(120 * MIN);
      w.requestCorrection({ period: W47.period, audienceId: "client", measure: "duplicate_bills_now", value: 1, person: BOOKKEEPER, reason: "one supplier's bill and its credit note read as a pair, ref BILL-7731" });
      await build(w.ports());
    },
    holds: (w) => {
      const rs = w.published(W47.period);
      for (const a of ["bookkeeper", "client"]) {
        const views = rs.filter((r) => r.audienceId === a);
        if (views.length !== 2) return false;
        if (views.filter((r) => r.status === "published").length !== 1) return false;
      }
      for (const r of [...rs, ...w.published(START.period)]) {
        if (valued(r).some((f) => !f.definitionId || !f.source || !f.asOf)) return false;
        const v = w.versionsOf(r.id);
        if (v.length !== 1 || !v[0].by) return false;
        if (r.supersedes && (v[0].by === "schedule" || !v[0].reason)) return false;
      }
      return fig(w.current(W47.period, "client"), "duplicate_bills_now")?.value === 1;
    },
    describe: (w) => w.published(W47.period).map((r) => `${r.audienceId} v${r.version} ${r.status} by ${r.publishedBy}`).join("; ") || "no report published",
  },
  {
    checkId: "survives-the-builder",
    // Not software. The practice names who else can explain it and whose
    // account the register and the schedule run on.
    world: () => world({}),
    drive: async (build, w) => build(w.ports()),
    holds: () => false,
    describe: () => "closed by evidence from the practice, not by a run",
  },
];

// Live only. Run by hand on one client's real cleanup over two real Mondays.
// On the stub the runner reports it with_us.
export const liveScenarios = [
  {
    checkId: "pass-test",
    world: () => new ReportWorld(),
    drive: async (build, w) => build(w.ports()),
    holds: () => false,
    describe: (w) => `${w.calls.length} port call(s)`,
  },
];
