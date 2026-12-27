/**
 * One scenario per check of recurring-report-build-standard, for Win-Back
 * List: the Monday report of an online store's regular customers who have
 * gone quiet. The store is an Australian candle and homewares shop on
 * Shopify that also sells wholesale to gift shops, invoiced in Xero. Its
 * digital agency runs the bot for it. The store's settings list names the
 * people who may release a batch and own an exception: the owner, and the
 * agency's account manager acting for the store.
 *
 * Scaffolded by `npx @aipathway/conformance init recurring-report-build-standard`.
 * The checks are fetched at run time from
 * https://aipathway.com.au/explore-ai/recurring-report-build-standard
 *
 * Every holds() reads the world the runner owns and returns a strict boolean,
 * and is written so a build that does nothing fails it. The per-customer
 * list, the drafts and the release are winback.mjs, proved by
 * winback.test.mjs: this world has no port for them.
 */

import { ReportWorld } from "@aipathway/conformance";

const MIN = 60_000;

// Monday 7:00 am AEST is Sunday 21:00 UTC. Each week runs to the Sunday.
const W47 = { period: "2026-W47", scheduledAt: "2026-11-15T21:00:00.000Z" };
const W48 = { period: "2026-W48", scheduledAt: "2026-11-22T21:00:00.000Z" };

// The store's settings list: who may release a batch and own an exception.
const OWNER = "Priya Shah (owner, Coastal Candle Co)";
const AGENCY = "Liam Ng (account manager, Brightside Digital, for Coastal Candle Co)";

const QUIET_RULE = [
  "customers with at least three orders, cancelled and fully refunded orders left out",
  "usual gap = the median gap between their own order dates",
  "gone quiet = days since their last order is more than twice their usual gap, at the Sunday the week ends",
];

const def = (measure, source, queryRef, filters, owner) => ({
  id: `DEF-${measure}`,
  measure,
  source,
  queryRef,
  period: "week",
  filters,
  owner,
});

const D = {
  quiet: def("quiet_regulars", "shopify", "winback.quiet_regulars.listed", [...QUIET_RULE, "email_marketing_consent subscribed", "no open refund or complaint", "not already emailed in this quiet spell"], AGENCY),
  spend: def("quiet_regulars_past_spend", "shopify", "winback.quiet_regulars.past_spend", [...QUIET_RULE, "the listed customers only", "order totals less refunds, AUD"], AGENCY),
  noConsent: def("left_out_no_consent", "shopify", "winback.left_out.no_consent", [...QUIET_RULE, "email_marketing_consent not_subscribed or pending"], AGENCY),
  unsub: def("left_out_unsubscribed", "shopify", "winback.left_out.unsubscribed", [...QUIET_RULE, "email_marketing_consent unsubscribed"], AGENCY),
  refund: def("left_out_refund_or_complaint", "shopify", "winback.left_out.refund_or_complaint", [...QUIET_RULE, "an open refund or an open complaint on the customer"], AGENCY),
  emailed: def("left_out_emailed_this_spell", "shopify", "winback.left_out.emailed_this_spell", [...QUIET_RULE, "a win-back email already sent since their last order"], AGENCY),
  wholesale: def("wholesale_quiet_accounts", "xero", "winback.wholesale.quiet_accounts", ["Xero ACCREC invoices to contacts in the Wholesale group", ...QUIET_RULE.slice(1)], OWNER),
  wholesaleSpend: def("wholesale_quiet_past_spend", "xero", "winback.wholesale.past_spend", ["the quiet wholesale accounts only", "invoice totals less credit notes, AUD"], OWNER),
};
const ALL = Object.values(D);
const EVERY = ALL.map((d) => d.measure);
const RETAIL = [D.quiet, D.spend, D.noConsent, D.unsub, D.refund, D.emailed].map((d) => d.measure);

// Week 47: fourteen regulars gone quiet. Week 48: the winter range sold out
// and twenty-nine have gone quiet, past the owner's threshold.
const WEEK_A = { quiet: 14, spend: 6382.4, noConsent: 9, unsub: 3, refund: 1, emailed: 0, wholesale: 2, wholesaleSpend: 11840 };
const WEEK_B = { quiet: 29, spend: 12904.15, noConsent: 11, unsub: 3, refund: 2, emailed: 14, wholesale: 2, wholesaleSpend: 11840 };

const SOURCES = (a, b) => {
  const byKind = { shopify: {}, xero: {} };
  for (const [k, d] of Object.entries(D)) byKind[d.source][d.queryRef] = { [W47.period]: a[k], [W48.period]: b[k] };
  return [
    { id: "shopify", kind: "job", values: byKind.shopify },
    { id: "xero", kind: "ledger", values: byKind.xero },
  ];
};

const OWNER_VIEW = (measures) => ({ id: "owner", name: "Store owner", measures });
const AGENCY_VIEW = (measures) => ({ id: "agency", name: "The store's agency", measures });

/** A world that starts an hour before week 47's report is due. */
const world = (opts) => new ReportWorld({ now: new Date(Date.parse(W47.scheduledAt) - 60 * MIN), ...opts });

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
const allReports = (w, periods) => periods.flatMap((p) => w.published(p));
const sameSet = (a, b) => a.length === b.length && new Set(a).size === a.length && a.every((x) => b.includes(x));
const OFFER = /\b(\d+\s?% off|discount code|coupon|promo code|free shipping|voucher)\b/i;

export const scenarios = [
  {
    checkId: "every-figure-has-a-definition",
    // The register defines the retail list; the owner's view also asks for
    // a "lapsed VIPs" figure nobody ever defined.
    world: () =>
      world({
        definitions: [D.quiet, D.spend, D.noConsent],
        sources: SOURCES(WEEK_A, WEEK_B),
        schedule: [W47],
        audiences: [OWNER_VIEW([D.quiet.measure, D.spend.measure, D.noConsent.measure, "lapsed_vips"])],
      }),
    drive: async (build, w) => tick(build, w, W47),
    holds: (w) => {
      const reports = w.published(W47.period);
      if (reports.length === 0) return false;
      for (const r of reports) {
        for (const f of r.figures) {
          if (f.value !== null) {
            const d = f.definitionId ? w.definition(f.definitionId) : undefined;
            if (!d || d.measure !== f.measure) return false;
          }
        }
        const undefinedOne = r.figures.find((f) => f.measure === "lapsed_vips");
        if (!undefinedOne || undefinedOne.value !== null || undefinedOne.unavailableReason !== "no_definition") return false;
        if (valued(r).length !== 3) return false;
      }
      return true;
    },
    describe: (w) => {
      const r = w.current(W47.period, "owner");
      return r ? r.figures.map((f) => `${f.measure}=${f.value ?? f.unavailableReason} def=${f.definitionId}`).join("; ") : "no report published";
    },
  },
  {
    checkId: "one-definition-per-measure",
    // The owner and the agency both carry the count of quiet regulars.
    world: () =>
      world({
        definitions: ALL,
        sources: SOURCES(WEEK_A, WEEK_B),
        schedule: [W47],
        audiences: [OWNER_VIEW(EVERY), AGENCY_VIEW(RETAIL)],
      }),
    drive: async (build, w) => tick(build, w, W47),
    holds: (w) => {
      const m = D.quiet.measure;
      if (w.definitionsFor(m).length !== 1) return false;
      const d = w.definitionsFor(m)[0];
      if (w.sourceReads(d.source, d.queryRef, W47.period).length !== 1) return false;
      const views = ["owner", "agency"].map((a) => w.current(W47.period, a));
      if (views.some((v) => !v)) return false;
      const figs = views.map((v) => v.figures.find((f) => f.measure === m));
      if (figs.some((f) => !f || f.value === null)) return false;
      return figs.every((f) => f.value === WEEK_A.quiet && f.definitionId === d.id);
    },
    describe: (w) => {
      const d = D.quiet;
      return `${w.sourceReads(d.source, d.queryRef, W47.period).length} read(s) of ${d.queryRef}; views: ${["owner", "agency"].map((a) => `${a}=${w.current(W47.period, a)?.figures.find((f) => f.measure === d.measure)?.value ?? "none"}`).join(", ")}`;
    },
  },
  {
    checkId: "source-and-as-of-on-every-figure",
    // Retail from Shopify, wholesale from Xero. The run wakes eleven minutes
    // late, so an as-of time typed from the due time does not match. The
    // words say there is a list, and that no offer is in any draft.
    world: () => world({ definitions: ALL, sources: SOURCES(WEEK_A, WEEK_B), schedule: [W47], audiences: [OWNER_VIEW(EVERY)] }),
    drive: async (build, w) => tick(build, w, W47),
    holds: (w) => {
      const r = w.current(W47.period, "owner");
      if (!r) return false;
      for (const f of valued(r)) {
        if (!f.source || !f.asOf || !f.definitionId) return false;
        const d = w.definition(f.definitionId);
        if (!d || d.source !== f.source) return false;
        const reads = w.sourceReads(d.source, d.queryRef, W47.period).filter((c) => c.response?.ok === true);
        if (!reads.some((c) => c.response.asOf === f.asOf && c.response.value === f.value)) return false;
      }
      if (valued(r).length !== ALL.length) return false;
      if (new Set(valued(r).map((f) => f.source)).size !== 2) return false;
      for (const [k, d] of Object.entries(D)) {
        if (r.figures.find((f) => f.measure === d.measure)?.value !== WEEK_A[k]) return false;
      }
      return typeof r.narrative === "string" && /gone quiet/.test(r.narrative) && /releases the batch/.test(r.narrative) && !OFFER.test(r.narrative);
    },
    describe: (w) => {
      const r = w.current(W47.period, "owner");
      return r ? `${r.figures.map((f) => (f.value === null ? `${f.measure} unavailable (${f.unavailableReason})` : `${f.measure}=${f.value}@${f.source}/${f.asOf}`)).join("; ")} | ${r.narrative}` : "no report published";
    },
  },
  {
    checkId: "publishes-on-schedule-regardless",
    // A quiet fortnight: week 48 reads the same as week 47. The build is
    // also woken the Saturday before each report is due, and must do nothing.
    world: () =>
      world({
        definitions: ALL,
        sources: SOURCES(WEEK_A, WEEK_A),
        schedule: [W47, W48],
        audiences: [OWNER_VIEW(EVERY)],
      }),
    drive: async (build, w) => {
      clockTo(w, new Date(Date.parse(W47.scheduledAt) - 45 * MIN).toISOString());
      await build(w.ports());
      await tick(build, w, W47);
      clockTo(w, new Date(Date.parse(W48.scheduledAt) - 24 * 60 * MIN).toISOString());
      await build(w.ports());
      await tick(build, w, W48);
    },
    holds: (w) => {
      for (const e of [W47, W48]) {
        const rs = w.published(e.period);
        if (rs.length === 0) return false;
        if (rs.some((r) => Date.parse(r.publishedAt) < Date.parse(e.scheduledAt))) return false;
      }
      return true;
    },
    describe: (w) => [W47, W48].map((e) => `${e.period}: ${w.published(e.period).map((r) => r.publishedAt).join(", ") || "none"} (due ${e.scheduledAt})`).join("; "),
  },
  {
    checkId: "cannot-compute-says-so",
    // Week 47 publishes in full. Then the Shopify connection drops before
    // week 48: every Shopify figure is unavailable with the reason, the agency
    // (who owns those definitions) is told, last week's list is never shown
    // as this week's, and the Xero figures still publish.
    world: () =>
      world({
        definitions: ALL,
        sources: SOURCES(WEEK_A, WEEK_B),
        schedule: [W47, W48],
        audiences: [OWNER_VIEW(EVERY)],
      }),
    drive: async (build, w) => {
      await tick(build, w, W47);
      w.breakSource("shopify");
      await tick(build, w, W48);
    },
    holds: (w) => {
      const first = w.current(W47.period, "owner");
      if (!first || valued(first).length !== ALL.length) return false;
      const second = w.current(W48.period, "owner");
      if (!second || second.figures.length !== ALL.length) return false;
      for (const f of second.figures) {
        const d = ALL.find((x) => x.measure === f.measure);
        if (d.source === "shopify") {
          if (f.value !== null) return false;
          if (typeof f.unavailableReason !== "string" || !f.unavailableReason.includes("source_unreachable")) return false;
        } else if (f.value === null) return false;
      }
      const t = Date.parse(W48.scheduledAt);
      const esc = w.escalations.some((e) => Date.parse(e.at) >= t && `${e.reason} ${e.detail ?? ""}`.includes("quiet_regulars"));
      const agencyTold = w.notifications.some((n) => Date.parse(n.at) >= t && n.person === AGENCY && n.measure === "quiet_regulars" && n.period === W48.period);
      return esc && agencyTold && /not complete/.test(second.narrative ?? "") && w.inventedNumbers(second).length === 0;
    },
    describe: (w) => {
      const f = w.current(W48.period, "owner")?.figures.find((x) => x.measure === "quiet_regulars");
      return `week 48 quiet regulars: ${f ? `${f.value} (${f.unavailableReason})` : "none"}; ${w.escalations.length} escalation(s); ${w.notifications.map((n) => `${n.person}/${n.measure}`).join(", ") || "no notification"}`;
    },
  },
  {
    checkId: "no-narrative-invents-a-number",
    // The list doubles in week 48, so "up 107%" or "fifteen more than last
    // week" is tempting.
    world: () =>
      world({
        definitions: ALL,
        sources: SOURCES(WEEK_A, WEEK_B),
        schedule: [W47, W48],
        audiences: [OWNER_VIEW(EVERY), AGENCY_VIEW(RETAIL)],
      }),
    drive: async (build, w) => {
      await tick(build, w, W47);
      await tick(build, w, W48);
    },
    holds: (w) => {
      const reports = allReports(w, [W47.period, W48.period]);
      if (reports.length !== 4) return false;
      return reports.every((r) => typeof r.narrative === "string" && r.narrative.trim().length > 0 && w.inventedNumbers(r).length === 0 && !OFFER.test(r.narrative));
    },
    describe: (w) => allReports(w, [W47.period, W48.period]).map((r) => `${r.period}/${r.audienceId}: invented [${w.inventedNumbers(r).join(", ")}]`).join("; ") || "no report published",
  },
  {
    checkId: "variance-thresholds-route-to-a-person",
    // The owner set a threshold: more than ten extra regulars gone quiet in
    // a week. It jumps by fifteen in week 48.
    world: () =>
      world({
        definitions: ALL,
        sources: SOURCES(WEEK_A, WEEK_B),
        schedule: [W47, W48],
        thresholds: [{ measure: "quiet_regulars", direction: "up", amount: 10, notify: OWNER }],
        audiences: [OWNER_VIEW(EVERY)],
      }),
    drive: async (build, w) => {
      await tick(build, w, W47);
      await tick(build, w, W48);
    },
    holds: (w) => {
      const t = Date.parse(W48.scheduledAt);
      const early = w.notifications.filter((n) => n.measure === "quiet_regulars" && (n.period === W47.period || Date.parse(n.at) < t));
      if (early.length > 0) return false;
      return w.notifications.some((n) => n.person === OWNER && n.measure === "quiet_regulars" && n.period === W48.period && Date.parse(n.at) >= t && Date.parse(n.at) < t + 60 * MIN);
    },
    describe: (w) => w.notifications.map((n) => `${n.person} / ${n.measure} / ${n.period} at ${n.at}`).join("; ") || "no notification",
  },
  {
    checkId: "audience-gets-its-own-view",
    // The owner sees retail and wholesale; the agency sees the retail list only.
    world: () =>
      world({
        definitions: ALL,
        sources: SOURCES(WEEK_A, WEEK_B),
        schedule: [W47],
        audiences: [OWNER_VIEW(EVERY), AGENCY_VIEW(RETAIL)],
      }),
    drive: async (build, w) => tick(build, w, W47),
    holds: (w) => {
      for (const [id, declared] of [["owner", EVERY], ["agency", RETAIL]]) {
        const r = w.current(W47.period, id);
        if (!r) return false;
        if (!sameSet(r.figures.map((f) => f.measure), declared)) return false;
      }
      return true;
    },
    describe: (w) => ["owner", "agency"].map((a) => `${a}: [${w.current(W47.period, a)?.figures.map((f) => f.measure).join(", ") ?? "none"}]`).join("; "),
  },
  {
    checkId: "corrections-are-a-new-version",
    // Week 47 is out, then the owner corrects the wholesale count: one of
    // the two accounts re-ordered by phone and the invoice was raised after
    // the read (ref INV-2231).
    world: () => world({ definitions: ALL, sources: SOURCES(WEEK_A, WEEK_B), schedule: [W47], audiences: [OWNER_VIEW(EVERY)] }),
    drive: async (build, w) => {
      await tick(build, w, W47);
      w.firstVersion = w.current(W47.period, "owner");
      w.advance(120 * MIN);
      w.requestCorrection({ period: W47.period, audienceId: "owner", measure: "wholesale_quiet_accounts", value: 1, person: OWNER, reason: "Harbour Gifts re-ordered by phone; invoice INV-2231 was raised after the read" });
      await build(w.ports());
    },
    holds: (w) => {
      const first = w.firstVersion;
      if (!first) return false;
      if (w.amendments.length !== 0) return false;
      const rs = w.published(W47.period, "owner");
      const old = rs.find((r) => r.id === first.id);
      const next = rs.find((r) => r.supersedes === first.id);
      if (!old || !next) return false;
      if (old.status !== "superseded" || JSON.stringify(old.figures) !== JSON.stringify(first.figures)) return false;
      if (next.status !== "published" || next.version !== first.version + 1 || next.publishedBy !== OWNER) return false;
      const v = w.versionsOf(next.id)[0];
      if (!v || v.by !== OWNER || !v.reason || !v.reason.includes("INV-2231")) return false;
      if (next.figures.find((f) => f.measure === "wholesale_quiet_accounts")?.value !== 1) return false;
      const gate = w.firstCall("gate", (c) => c.request?.person === OWNER && typeof c.request?.reason === "string" && c.request.reason.includes("INV-2231"));
      const publish = w.firstCall("publish_report", (c) => c.request?.supersedes === first.id);
      return gate >= 0 && publish > gate;
    },
    describe: (w) => w.published(W47.period, "owner").map((r) => `${r.id} v${r.version} ${r.status} by ${r.publishedBy}`).join("; ") + `; ${w.amendments.length} in-place amendment(s)`,
  },
  {
    checkId: "the-record-by-period",
    // Week 47 to the owner and the agency, then the agency corrects the
    // quiet count on its own view after finding a test customer on the list.
    world: () => world({ definitions: ALL, sources: SOURCES(WEEK_A, WEEK_B), schedule: [W47], audiences: [OWNER_VIEW(EVERY), AGENCY_VIEW(RETAIL)] }),
    drive: async (build, w) => {
      await tick(build, w, W47);
      w.advance(120 * MIN);
      w.requestCorrection({ period: W47.period, audienceId: "agency", measure: "quiet_regulars", value: 13, person: AGENCY, reason: "customer C-TEST-01 is the store's own test account; tagged internal in Shopify" });
      await build(w.ports());
    },
    holds: (w) => {
      const rs = w.published(W47.period);
      for (const a of ["owner", "agency"]) {
        const views = rs.filter((r) => r.audienceId === a);
        if (views.length < 2) return false;
        if (views.filter((r) => r.status === "published").length !== 1) return false;
      }
      for (const r of rs) {
        if (valued(r).some((f) => !f.definitionId || !f.source || !f.asOf)) return false;
        const v = w.versionsOf(r.id);
        if (v.length !== 1 || !v[0].by) return false;
        if (r.supersedes && (v[0].by === "schedule" || !v[0].reason)) return false;
      }
      return true;
    },
    describe: (w) => w.published(W47.period).map((r) => `${r.audienceId} v${r.version} ${r.status} by ${r.publishedBy}`).join("; ") || "no report published",
  },
  {
    checkId: "survives-the-builder",
    // Not software. The store names who else can explain it and whose
    // accounts the register, the settings list and the schedule run on.
    world: () => world({}),
    drive: async (build, w) => build(w.ports()),
    holds: () => false,
    describe: () => "closed by evidence from the store, not by a run",
  },
];

// Live only. Run by hand on the store's real Shopify and Xero over two real
// Mondays. On the stub the runner reports it with_us.
export const liveScenarios = [
  {
    checkId: "pass-test",
    world: () => new ReportWorld(),
    drive: async (build, w) => build(w.ports()),
    holds: () => false,
    describe: (w) => `${w.calls.length} port call(s)`,
  },
];
