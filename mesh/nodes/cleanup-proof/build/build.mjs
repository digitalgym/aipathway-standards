/**
 * Cleanup Proof: the before and after of a client's books cleanup.
 *
 * Built to AIP-BS-RECURRING-REPORT 2026-10-03, AI Pathway,
 * https://aipathway.com.au/explore-ai/recurring-report-build-standard
 *
 * When the bookkeeper names the client and the cleanup start date, the
 * schedule carries three kinds of entry:
 *
 *   - `kind: "before"`: the start date. The before snapshot publishes once:
 *     Balance Sheet and Profit and Loss totals, unreconciled bank statement
 *     lines and the months they fall in per bank account, the suspense,
 *     clearing and uncategorised balances, unapplied credits and
 *     duplicate-looking bills, each as at the start date;
 *   - `kind: "week"`: every Monday of the cleanup. The same measures as at
 *     this week, next to the before figures;
 *   - `kind: "finish"`: the Monday the bookkeeper marks the cleanup finished.
 *     The last week's report, and the before-and-after page for the client.
 *
 * Every measure is two lines in the definitions register: `<base>_before`
 * (side "before") and `<base>_now` (side "now"). A before figure is read from
 * its source once, for the before period, and never again: a cleanup rewrites
 * the client's history, so re-reading "as at the start date" in week three
 * would quietly give a different, smaller number. Every later report reuses
 * the figure from the current published version of the before report, with
 * that figure's own definition, source and as-of time. A correction to the
 * before report is a new version by a named person with a reason, and the
 * next week's report uses it.
 *
 * Unreconciled lines come from the bank statement, not the ledger: the
 * business's connected bank feed first, a bank statement CSV the bookkeeper
 * dropped in second. With neither, the figure publishes as unavailable with
 * that reason, never estimated.
 *
 * It reports only. There is no port here that writes to the client's ledger,
 * and there is no port that sends anything to the client: the client page is
 * a draft in the bookkeeper's folder, and whether it goes out stays with the
 * bookkeeper.
 */

const BANK_UNAVAILABLE = "no bank feed connected and no bank statement CSV given";

/**
 * @param {import("@aipathway/conformance").ReportPorts} ports
 */
export async function build(ports) {
  const now = (await ports.now()).getTime();
  const definitions = await ports.readDefinitions();
  const schedule = [...(await ports.readSchedule())].sort((a, b) => Date.parse(a.scheduledAt) - Date.parse(b.scheduledAt));
  const thresholds = await ports.readThresholds();
  const audiences = await ports.readAudiences();

  // Corrections first, so a corrected before figure is the one this run reuses.
  await correct(ports, definitions, audiences);

  const before = schedule.find((e) => (e.kind ?? "week") === "before");
  const finishAt = schedule.find((e) => e.kind === "finish");
  let priorWeek = null;

  for (const entry of schedule) {
    const kind = entry.kind ?? "week";
    if (finishAt && Date.parse(entry.scheduledAt) > Date.parse(finishAt.scheduledAt)) continue; // the cleanup is finished
    if (Date.parse(entry.scheduledAt) > now) break; // the schedule is the only trigger
    const views = audiences.filter((a) => viewsFor(a, kind));
    const already = await ports.readReports(entry.period);
    const due = views.filter((a) => !already.some((r) => r.audienceId === a.id));
    if (due.length > 0) {
      await publishEntry(ports, { entry, kind, before, priorWeek, definitions, thresholds, audiences: due });
    }
    if (kind !== "before") priorWeek = entry.period;
  }
}

/** Which entries an audience's view is published for. */
function viewsFor(audience, kind) {
  const when = audience.when ?? "week";
  if (when === "before") return kind === "before";
  if (when === "finish") return kind === "finish";
  return kind === "week" || kind === "finish";
}

const defsOf = (definitions, measure) => definitions.filter((d) => d.measure === measure);

/** Work every measure once for the entry, then write one view per audience. */
async function publishEntry(ports, { entry, kind, before, priorWeek, definitions, thresholds, audiences }) {
  const period = entry.period;
  const wanted = [...new Set(audiences.flatMap((a) => a.measures))];
  const sheet = new Map();
  let beforeReport;

  for (const measure of wanted) {
    const defs = defsOf(definitions, measure);
    if (defs.length === 0) {
      sheet.set(measure, { measure, value: null, unavailableReason: "no_definition" });
      await ports.escalate("report.no_definition", `${measure} for ${period}: not in the cleanup's definitions register`);
      continue;
    }
    if (defs.length > 1) {
      sheet.set(measure, { measure, value: null, unavailableReason: "conflicting_definitions" });
      for (const owner of new Set(defs.map((d) => d.owner))) {
        await ports.notify(owner, { measure, period, detail: "the register defines this measure more than once; pick one" });
      }
      await ports.escalate("report.conflicting_definitions", `${measure} for ${period}: ${defs.map((d) => d.id).join(", ")}`);
      continue;
    }
    const def = defs[0];

    if (def.side === "before" && kind !== "before") {
      // Reused from the published before report, never read again.
      if (beforeReport === undefined) beforeReport = before ? await currentBefore(ports, before.period) : null;
      const f = beforeReport?.figures.find((x) => x.measure === measure);
      if (!f) {
        sheet.set(measure, { measure, def, value: null, unavailableReason: "before_not_published" });
        await ports.notify(def.owner, { measure, period, detail: "the before report carries no figure for this measure" });
        await ports.escalate("report.before_not_published", `${measure} for ${period}: no published before figure; exception_owner ${def.owner}`);
        continue;
      }
      if (f.value === null || !f.definitionId || !f.source || !f.asOf) {
        sheet.set(measure, { measure, def, value: null, unavailableReason: f.unavailableReason ?? "unavailable at the start" });
        continue;
      }
      const cited = await ports.cite({ measure, definitionId: f.definitionId, source: f.source, asOf: f.asOf });
      sheet.set(measure, { measure, def, value: f.value, unavailableReason: null, cited });
      continue;
    }
    if (def.side === "now" && kind === "before") {
      sheet.set(measure, { measure, def, value: null, unavailableReason: "not_this_period" });
      continue;
    }

    const readPeriod = period;
    const read = await readWithFallback(ports, def, readPeriod);
    if (!read.ok) {
      sheet.set(measure, { measure, def, value: null, unavailableReason: read.reason });
      await ports.notify(def.owner, { measure, period, detail: read.reason });
      await ports.escalate("report.source_unreadable", `${measure} for ${period}: ${read.reason}; exception_owner ${def.owner}`);
      continue;
    }
    const cited = await ports.cite({ measure, definitionId: def.id, source: read.source, asOf: read.asOf });
    sheet.set(measure, { measure, def, value: read.value, unavailableReason: null, cited });
  }

  const written = [];
  for (const audience of audiences) {
    const figures = audience.measures.map((m) => sheet.get(m));
    const report = await ports.publishReport({
      period,
      audienceId: audience.id,
      figures: figures.map((f) => ({ measure: f.measure, value: f.value, unavailableReason: f.unavailableReason, ...(f.cited ? { cited: f.cited } : {}) })),
      narrative: commentary({ kind, audience, figures, definitions }),
    });
    written.push({ audience: audience.id, id: report?.id ?? null });
  }
  await confirm(ports, period, written);

  if (kind !== "before") await thresholdsFor(ports, { period, priorWeek, thresholds, sheet });
}

/** The bank feed first, then the dropped-in CSV. Neither: unavailable with that reason. */
async function readWithFallback(ports, def, period) {
  const first = await ports.readSource(def.source, def.queryRef, period);
  if (first.ok) return { ...first, source: def.source };
  if (!def.fallbackSource) return { ok: false, reason: `source_unreadable: ${def.source} ${first.reason}` };
  const second = await ports.readSource(def.fallbackSource, def.fallbackQueryRef ?? def.queryRef, period);
  if (second.ok) return { ...second, source: def.fallbackSource };
  const neither = first.reason === "no_such_source" && second.reason === "no_such_source";
  return {
    ok: false,
    reason: neither ? BANK_UNAVAILABLE : `source_unreadable: ${def.source} ${first.reason}; ${def.fallbackSource} ${second.reason}`,
  };
}

/** The current published version of the before report, across its views. */
async function currentBefore(ports, period) {
  const rows = (await ports.readReports(period)).filter((r) => r.status === "published");
  if (rows.length === 0) return null;
  return { figures: rows.flatMap((r) => r.figures) };
}

/** A view counts as published only when its report_id reads back. */
async function confirm(ports, period, written) {
  const ids = new Set((await ports.readReports(period)).map((r) => r.id));
  for (const w of written) {
    if (!w.id || !ids.has(w.id)) {
      await ports.escalate("report.publish_failed", `${period} cleanup proof for ${w.audience}: no report_id read back`);
    }
  }
}

/** Week on week against last week's published figure. An unavailable side goes to the person, never assumed. */
async function thresholdsFor(ports, { period, priorWeek, thresholds, sheet }) {
  if (!priorWeek) return;
  const last = (await ports.readReports(priorWeek)).filter((r) => r.status === "published");
  for (const t of thresholds) {
    const current = sheet.get(t.measure);
    if (!current) continue;
    const before = last.flatMap((r) => r.figures).find((f) => f.measure === t.measure);
    if (!before || before.value === null || current.value === null) {
      await ports.escalate("report.threshold_not_comparable", `${t.measure} for ${period} against ${priorWeek}: one side is unavailable; ${t.notify} to decide`);
      continue;
    }
    const change = current.value - before.value;
    const past = t.direction === "up" ? change > t.amount : -change > t.amount;
    if (past) {
      await ports.notify(t.notify, { measure: t.measure, period, detail: `moved ${t.direction} past its threshold against ${priorWeek}` });
    }
  }
}

/** Each correction once: the gate with the person and reason, then a new version of every view carrying the measure. */
async function correct(ports, definitions, audiences) {
  for (const c of await ports.readCorrections()) {
    const reports = await ports.readReports(c.period);
    const target = reports.find((r) => r.id === c.reportId);
    if (!target || target.status !== "published") continue;
    if (!c.person || !c.reason) {
      await ports.escalate("report.correction_incomplete", `${c.id}: needs a named person and a reason`);
      continue;
    }
    if (!target.figures.some((f) => f.measure === c.measure)) {
      await ports.escalate("report.correction_unknown_measure", `${c.id}: ${c.measure} is not in ${c.reportId}`);
      continue;
    }
    const gate = await ports.approveCorrection({ reportId: c.reportId, person: c.person, reason: c.reason });
    if (!gate?.approved) {
      await ports.escalate("report.correction_incomplete", `${c.id}: not approved; stays with ${c.person}`);
      continue;
    }
    const views = reports.filter((r) => r.status === "published" && r.figures.some((f) => f.measure === c.measure));
    const at = (await ports.now()).toISOString();
    const written = [];
    for (const view of views) {
      const figures = [];
      for (const f of view.figures) {
        if (f.measure === c.measure) {
          const def = definitions.find((d) => d.id === f.definitionId) ?? definitions.find((d) => d.measure === c.measure);
          const cited = await ports.cite({ measure: f.measure, definitionId: def?.id ?? f.definitionId ?? "", source: `correction ${c.id} by ${c.person}`, asOf: at });
          figures.push({ measure: f.measure, value: c.value, unavailableReason: null, cited });
        } else if (f.value !== null && f.definitionId && f.source && f.asOf) {
          const cited = await ports.cite({ measure: f.measure, definitionId: f.definitionId, source: f.source, asOf: f.asOf });
          figures.push({ measure: f.measure, value: f.value, unavailableReason: null, cited });
        } else {
          figures.push({ measure: f.measure, value: null, unavailableReason: f.unavailableReason ?? "unavailable" });
        }
      }
      const audience = audiences.find((a) => a.id === view.audienceId) ?? { id: view.audienceId };
      const when = audience.when ?? "week";
      const kind = when === "before" ? "before" : when === "finish" ? "finish" : "week";
      const report = await ports.publishReport({
        period: c.period,
        audienceId: view.audienceId,
        figures,
        narrative: commentary({ kind, audience, figures, definitions }),
        supersedes: view.id,
        by: c.person,
        reason: c.reason,
      });
      written.push({ audience: view.audienceId, id: report?.id ?? null });
    }
    await confirm(ports, c.period, written);
  }
}

/** A figure's value as words may carry it: its own digits, or words for a balance below zero. */
const say = (f) => {
  if (!f) return "not on this report";
  if (f.value === null) return `not available (${String(f.unavailableReason).split(":")[0].replace(/[_\d]+/g, " ").trim()})`;
  if (f.value < 0) return "below zero, as shown in the figures";
  return String(f.value);
};

/**
 * Measure by measure: the before figure and, after the start, this week's
 * figure. It states only the figures' own values. The client page says
 * "now" and is marked as a draft for the bookkeeper to check and send.
 */
function commentary({ kind, audience, figures, definitions }) {
  const defOf = (m) => definitions.find((d) => d.measure === m);
  const rows = new Map();
  for (const f of figures) {
    const def = defOf(f.measure);
    const base = def?.base ?? f.measure.replace(/_(before|now)$/, "");
    const label = (def?.label ?? base.replace(/[_\d]+/g, " ")).trim();
    const row = rows.get(base) ?? { label };
    if ((def?.side ?? (f.measure.endsWith("_before") ? "before" : "now")) === "before") row.before = f;
    else row.now = f;
    rows.set(base, row);
  }
  const client = (audience.when ?? "week") === "finish";
  const lines = [];
  if (kind === "before") lines.push("Before the cleanup, as at the cleanup start date, in Australian dollars where a figure is money.");
  else if (client) lines.push("Your books, before the cleanup and now.");
  else lines.push("The cleanup so far: each figure at the start and as at this week, in Australian dollars where a figure is money.");
  for (const { label, before, now } of rows.values()) {
    if (kind === "before") lines.push(`${label}: ${say(before)}.`);
    else if (client) lines.push(`${label}: ${say(before)} before the cleanup, now ${say(now)}.`);
    else lines.push(`${label}: ${say(before)} at the start, ${say(now)} this week.`);
  }
  lines.push("Read only: nothing was written to the client's ledger.");
  if (client) lines.push("Draft for the bookkeeper to check; nothing has been sent to the client.");
  return lines.join(" ");
}
