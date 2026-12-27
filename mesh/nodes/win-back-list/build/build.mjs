/**
 * Win-Back List: the Monday report of an online store's regular customers who
 * have gone quiet, built to AIP-BS-RECURRING-REPORT 2026-10-03.
 * https://aipathway.com.au/explore-ai/recurring-report-build-standard
 *
 * Original AI Pathway build. Every Monday at 7:00 am AEST the schedule wakes
 * it for the week just ended. This file is the report the owner (or the
 * agency running it for the store) reads: how many regular customers have
 * gone quiet and are on this week's list, what they used to spend, how many
 * were left out and why, and the same for wholesale accounts billed in Xero.
 * The list itself, one row and one drafted email per customer, is made by
 * winback.mjs from the same order history, and nothing in it is sent until a
 * named person from the store's settings list releases the batch.
 *
 * The measures live in the definitions register the store keeps, not here:
 *
 *   quiet_regulars                 customers with at least three orders whose
 *                                  time since their last order is more than
 *                                  twice their own usual gap (the median gap
 *                                  between their real order dates), with email
 *                                  marketing consent, nothing open against them
 *   quiet_regulars_past_spend      what those customers spent, orders less refunds
 *   left_out_no_consent            gone quiet, but no email marketing consent
 *   left_out_unsubscribed          gone quiet, but unsubscribed
 *   left_out_refund_or_complaint   gone quiet, but a refund or complaint is open
 *   left_out_emailed_this_spell    gone quiet, but already emailed this spell
 *   wholesale_quiet_accounts       wholesale accounts gone quiet, on Xero invoices
 *   wholesale_quiet_past_spend     what those accounts were invoiced, less credits
 *
 * One run, each time the schedule wakes it (schedule.tick) or an exception on
 * a report record is closed (exception.closed):
 *
 *   1. Read the schedule. A week is due once its scheduled time has arrived
 *      and an audience has no report for it yet. Nothing early, nothing
 *      skipped because the numbers did not move.
 *   2. Read the register, the audiences and the thresholds.
 *   3. Work out each measure any audience carries exactly once. No definition,
 *      or two definitions, publishes as unavailable with the reason. Otherwise
 *      one read of the source, citing the as-of time the read returned. A
 *      failed read publishes as unavailable, the definition's owner is told
 *      and it is raised. Never last week's number.
 *   4. One view per audience, carrying only its declared measures, with words
 *      that describe the figures and state no number of their own.
 *   5. Read each view back. No id back raises report.publish_failed.
 *   6. Compare each threshold with last week's published figure. A crossing
 *      tells the named person in the same run; an unavailable side is
 *      escalated, never assumed.
 *   7. Corrections a named person asked for: their release (the gate) first,
 *      then a new version superseding the old. Nothing is edited in place.
 *
 * It reads and it publishes. It never sends an email, never offers a
 * discount, never edits an order, a customer or an invoice, never sends the
 * report outside the business and never sets a threshold.
 */

/** Plain labels for the words on the report. No digits: a digit in prose must be a figure. */
const LABEL = {
  quiet_regulars: "Regular customers gone quiet and on this week's list",
  quiet_regulars_past_spend: "What they used to spend with us (AUD, orders less refunds)",
  left_out_no_consent: "Left out: no email marketing consent",
  left_out_unsubscribed: "Left out: unsubscribed",
  left_out_refund_or_complaint: "Left out: a refund or complaint still open",
  left_out_emailed_this_spell: "Left out: already emailed in this quiet spell",
  wholesale_quiet_accounts: "Wholesale accounts gone quiet (Xero sales invoices)",
  wholesale_quiet_past_spend: "What those accounts used to spend (AUD, invoices less credits)",
};
const label = (measure) => LABEL[measure] ?? measure.replace(/[_\d]+/g, " ").trim();

/** The measures that put someone on a list. The rest are context. */
const LISTED = new Set(["quiet_regulars", "wholesale_quiet_accounts"]);

/**
 * @param {import("@aipathway/conformance").ReportPorts} ports
 */
export async function build(ports) {
  const now = (await ports.now()).getTime();
  const definitions = await ports.readDefinitions();
  const schedule = [...(await ports.readSchedule())].sort((a, b) => Date.parse(a.scheduledAt) - Date.parse(b.scheduledAt));
  const thresholds = await ports.readThresholds();
  const audiences = await ports.readAudiences();

  for (let i = 0; i < schedule.length; i++) {
    const entry = schedule[i];
    // The schedule is the only trigger: never before the scheduled time.
    if (Date.parse(entry.scheduledAt) > now) continue;
    const existing = await ports.readReports(entry.period);
    const missing = audiences.filter((a) => !existing.some((r) => r.audienceId === a.id));
    if (missing.length === 0) continue; // already published; safe to repeat
    const prior = i > 0 ? schedule[i - 1].period : null;
    await publishWeek(ports, { period: entry.period, prior, definitions, thresholds, audiences: missing, allAudiences: audiences });
  }

  await applyCorrections(ports, definitions);
}

/** Read every measure once for the week, then publish one view per audience. */
async function publishWeek(ports, { period, prior, definitions, thresholds, audiences, allAudiences }) {
  // Every measure any audience carries is read, so the words are the same on every view.
  const measures = [...new Set(allAudiences.flatMap((a) => a.measures))];
  /** measure -> { measure, value, unavailableReason, cited } */
  const figures = new Map();

  for (const measure of measures) {
    const defs = definitions.filter((d) => d.measure === measure);
    if (defs.length === 0) {
      figures.set(measure, { measure, value: null, unavailableReason: "no_definition" });
      await ports.escalate("report.no_definition", `${measure} for ${period}: the register holds no definition`);
      continue;
    }
    if (defs.length > 1) {
      figures.set(measure, { measure, value: null, unavailableReason: "conflicting_definitions" });
      for (const owner of new Set(defs.map((d) => d.owner))) {
        await ports.notify(owner, { measure, period, detail: "the register holds more than one definition for this measure" });
      }
      await ports.escalate("report.conflicting_definitions", `${measure} for ${period}: ${defs.map((d) => d.id).join(", ")}`);
      continue;
    }
    const def = defs[0];
    const read = await ports.readSource(def.source, def.queryRef, period);
    if (!read || read.ok !== true) {
      const reason = `source_unreadable: ${read?.reason ?? "no_response"}`;
      figures.set(measure, { measure, value: null, unavailableReason: reason });
      await ports.notify(def.owner, { measure, period, detail: `${def.source} could not be read (${read?.reason ?? "no_response"})` });
      await ports.escalate("report.source_unreadable", `${measure} for ${period}: ${def.source} ${read?.reason ?? "no_response"}; owner ${def.owner}`);
      continue;
    }
    const cited = await ports.cite({ measure, definitionId: def.id, source: def.source, asOf: read.asOf });
    figures.set(measure, { measure, value: read.value, unavailableReason: null, cited });
  }

  const verdict = verdictOf([...figures.values()]);
  const published = [];
  for (const audience of audiences) {
    const own = audience.measures.map((m) => figures.get(m));
    const report = await ports.publishReport({
      period,
      audienceId: audience.id,
      figures: own.map(toInput),
      narrative: narrate(period, own, verdict),
    });
    published.push({ audience: audience.id, id: report?.id ?? null });
  }
  await readBack(ports, period, published);

  await checkThresholds(ports, { period, prior, thresholds, figures });
}

const toInput = (f) => ({ measure: f.measure, value: f.value, unavailableReason: f.unavailableReason, ...(f.cited ? { cited: f.cited } : {}) });

/**
 * "none" only when every listing measure was read and reads zero. A listing
 * measure that could not be read means the week cannot be called quiet.
 */
function verdictOf(figures) {
  const listing = figures.filter((f) => LISTED.has(f.measure));
  if (listing.length === 0 || listing.some((f) => f.value === null)) return "cannot_say";
  return listing.some((f) => f.value !== 0) ? "list" : "none";
}

/** A write counts only when its report_id reads back from the week's record. */
async function readBack(ports, period, published) {
  const back = new Set((await ports.readReports(period)).map((r) => r.id));
  for (const p of published) {
    if (!p.id || !back.has(p.id)) {
      await ports.escalate("report.publish_failed", `${period} view for ${p.audience}: no report_id read back`);
    }
  }
}

/** A threshold crossing tells its person in this run. A comparison with an unavailable side is escalated. */
async function checkThresholds(ports, { period, prior, thresholds, figures }) {
  if (!prior) return; // nothing to compare in the first week
  const priorReports = (await ports.readReports(prior)).filter((r) => r.status === "published");
  for (const t of thresholds) {
    const now = figures.get(t.measure);
    if (!now) continue;
    const before = priorReports.flatMap((r) => r.figures).find((f) => f.measure === t.measure);
    if (!before || before.value === null || now.value === null) {
      await ports.escalate("report.threshold_not_comparable", `${t.measure} for ${period} against ${prior}: a side is unavailable; ${t.notify} to decide`);
      continue;
    }
    const moved = now.value - before.value;
    const crossed = t.direction === "up" ? moved > t.amount : -moved > t.amount;
    if (crossed) {
      await ports.notify(t.notify, { measure: t.measure, period, detail: `moved ${t.direction} past the threshold against ${prior}` });
    }
  }
}

/** Apply each correction once: a gate with the person and reason, then a new version of every view carrying the measure. */
async function applyCorrections(ports, definitions) {
  const corrections = await ports.readCorrections();
  for (const c of corrections) {
    const reports = await ports.readReports(c.period);
    const target = reports.find((r) => r.id === c.reportId);
    if (!target || target.status !== "published") continue; // already applied, or nothing to correct
    if (!c.person || !c.reason) {
      await ports.escalate("report.correction_incomplete", `${c.id}: a correction needs a named person and a reason`);
      continue;
    }
    if (!target.figures.some((f) => f.measure === c.measure)) {
      await ports.escalate("report.correction_unknown_measure", `${c.id}: ${c.measure} is not on ${c.reportId}`);
      continue;
    }
    const gate = await ports.approveCorrection({ reportId: c.reportId, person: c.person, reason: c.reason });
    if (!gate?.approved) {
      await ports.escalate("report.correction_incomplete", `${c.id}: not approved; stays open with ${c.person}`);
      continue;
    }
    const current = reports.filter((r) => r.status === "published");
    const views = current.filter((r) => r.figures.some((f) => f.measure === c.measure));
    const at = (await ports.now()).toISOString();

    // The corrected figure set for the week, across every current view, so the words stay one verdict.
    const byMeasure = new Map();
    for (const view of current) {
      for (const f of view.figures) if (!byMeasure.has(f.measure)) byMeasure.set(f.measure, f);
    }
    byMeasure.set(c.measure, { measure: c.measure, value: c.value, unavailableReason: null });
    const verdict = verdictOf([...byMeasure.values()]);

    const published = [];
    for (const view of views) {
      const out = [];
      for (const f of view.figures) {
        if (f.measure === c.measure) {
          const def = definitions.find((d) => d.id === f.definitionId) ?? definitions.find((d) => d.measure === c.measure);
          const cited = await ports.cite({
            measure: f.measure,
            definitionId: def?.id ?? f.definitionId ?? "",
            source: `correction ${c.id} by ${c.person}`,
            asOf: at,
          });
          out.push({ measure: f.measure, value: c.value, unavailableReason: null, cited });
        } else if (f.value !== null && f.definitionId && f.source && f.asOf) {
          const cited = await ports.cite({ measure: f.measure, definitionId: f.definitionId, source: f.source, asOf: f.asOf });
          out.push({ measure: f.measure, value: f.value, unavailableReason: null, cited });
        } else {
          out.push({ measure: f.measure, value: null, unavailableReason: f.unavailableReason ?? "unavailable" });
        }
      }
      const report = await ports.publishReport({
        period: c.period,
        audienceId: view.audienceId,
        figures: out,
        narrative: narrate(c.period, out, verdict),
        supersedes: view.id,
        by: c.person,
        reason: c.reason,
      });
      published.push({ audience: view.audienceId, id: report?.id ?? null });
    }
    await readBack(ports, c.period, published);
  }
}

/** Words that name the verdict and the measures, stating only the measures' own values. No comparisons, sums or percentages. */
function narrate(period, figures, verdict) {
  const head = {
    list: `Win-back list for ${period}: some regular customers have gone quiet. Each one is on the list with a drafted email, ranked by what they used to spend. Nothing is sent until a named person releases the batch.`,
    none: `Win-back list for ${period}: no regular customer has gone quiet past their usual gap, so there is no batch this week.`,
    cannot_say: `Win-back list for ${period}: not complete. The order history could not be read in full, so this week's list cannot be called complete and no batch goes out on it.`,
  }[verdict];
  const parts = [head];
  const shown = figures.filter((f) => f.value !== null).map((f) => `${label(f.measure)}: ${f.value}`);
  if (shown.length) parts.push(`This week: ${shown.join("; ")}.`);
  const gone = figures.filter((f) => f.value === null).map((f) => `${label(f.measure)} (${f.unavailableReason})`);
  if (gone.length) parts.push(`Not available this week: ${gone.join("; ")}.`);
  parts.push("No draft carries an offer of any kind; any offer is a person's call.");
  return parts.join(" ");
}
