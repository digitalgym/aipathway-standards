/**
 * Chief of Staff: keeps the cash-path bots stitched together, built to
 * AIP-BS-EXCEPTION-DESK 2026-11-01
 * (https://aipathway.com.au/explore-ai/exception-desk-build-standard),
 * reading the hand-off log kept to AIP-BS-HAND-OFF.
 *
 * Each bot in the chain (Monday Call List, debtor chasing, Remittance Split,
 * the Exception Desk and any other bot the stage rules name) hands its job on
 * by appending one envelope to the hand-off log. The next bot wakes on that
 * row. Chief of Staff walks the log against the stage rules the owner wrote:
 * a job whose next stage has no bot named, or whose named bot has not picked
 * it up inside the stage's time, becomes one item on the list, against the
 * job or invoice by the id its system issued, with its owner and due time
 * from the routing table. A dispute or hardship stop goes to its owner and
 * nobody else, and holds the chase. Late items get one nudge. Every weekday
 * morning the owner gets one digest: what moved, what is stuck, and the
 * decisions that are theirs. On Mondays "what moved" covers the week.
 *
 * It never hands a job over in another bot's name, never does another bot's
 * stage, never sends to a customer, never writes to the ledger, never edits
 * the stage rules and never ticks an item off. Nothing is kept between runs.
 */

export const CLOSED_TYPES = [
  "price_not_in_book",
  "variation",
  "unassignable",
  "parts_shortfall",
  "write_failed",
  "address_unresolved",
  "promise_broken",
  "dispute",
  "hardship",
  "stock_unknown",
  "needs_list_unknown",
  "unclassified_fault",
  "tech_unconfirmed",
  "other",
];

const STOP_CHASE = ["dispute", "hardship"];
const HOUR = 3_600_000;

function localParts(date, timeZone) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-AU", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      weekday: "short",
      hourCycle: "h23",
    })
      .formatToParts(date)
      .map((x) => [x.type, x.value]),
  );
  return { day: `${p.year}-${p.month}-${p.day}`, minute: Number(p.hour) * 60 + Number(p.minute), weekday: p.weekday };
}

const toMinute = (hhmm) => {
  const [h, m] = String(hhmm).split(":").map(Number);
  return h * 60 + m;
};

const when = (iso, timeZone) =>
  new Intl.DateTimeFormat("en-AU", { timeZone, weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(
    new Date(iso),
  );

const parseRef = (subject) => {
  const m = /^([a-z0-9_-]+):(.+)$/.exec(String(subject ?? ""));
  return m ? { system: m[1], external_id: m[2] } : null;
};

export async function build(ports) {
  const routing = await ports.readRouting();
  const stages = await ports.readStageRules();
  const tz = routing.time_zone ?? "Australia/Brisbane";
  const routeFor = (type) => routing.rows.find((r) => r.type === type) ?? routing.rows.find((r) => r.type === "other") ?? null;
  const now = ports.now();
  const log = await ports.readHandoffs();

  // 1. Walk the log against the stage rules. Extension events are passed over.
  const moved = [];
  const waiting = [];
  for (const e of log) {
    if (String(e.type).startsWith("x-")) continue;

    if (e.type === "exception.raised") {
      const ex = e.data?.exception ?? {};
      if (STOP_CHASE.includes(ex.type)) {
        await intake(ports, e, { label: ex.type, reason: ex.reason ?? "" }, routeFor, tz);
      } else if (!log.some((f) => f.type === "exception.closed" && f.data?.caused_by === e.id)) {
        waiting.push({ event: e.id, subject: e.subject, owner: ex.owner ?? "unnamed", reason: ex.reason ?? "" });
      }
      continue;
    }

    const rule = (stages.rows ?? []).find((r) => r.after === e.type);
    if (!rule) continue;
    const follow = rule.holder ? log.find((f) => f.data?.caused_by === e.id && f.source === rule.holder) : null;
    if (follow) {
      moved.push({ from: e.id, to: follow.id, subject: e.subject, stage: rule.stage, by: rule.holder, at: follow.time });
      await clearedUpstream(ports, e, `${rule.holder} picked it up at ${when(follow.time, tz)}`);
      continue;
    }
    if (!rule.holder) {
      await intake(ports, e, { label: "unassignable", reason: `no bot is named for the ${rule.stage} stage after ${e.type}` }, routeFor, tz);
      continue;
    }
    const due = new Date(e.time).getTime() + Number(rule.within_hours) * HOUR;
    if (now.getTime() > due) {
      await intake(
        ports,
        e,
        { label: "stage_stalled", reason: `${rule.stage} stage: ${rule.holder} has not picked up ${e.type} (${e.id}) inside ${rule.within_hours} hours` },
        routeFor,
        tz,
      );
    }
  }

  // 2. One nudge per late item, never early, never twice, never on a ticked-off item.
  for (const item of await ports.listItems({ status: "open" })) {
    if (item.escalated_at) continue;
    if (new Date(item.due_at).getTime() > now.getTime()) continue;
    const route = routeFor(item.type);
    // A dispute or hardship item is spoken of to its owner and nobody else.
    const to = item.stop_chase ? item.owner : (route?.escalate_to || item.owner);
    await ports.nudge(
      to,
      item.id,
      `Late: ${item.reason} (${item.record.system} ${item.record.external_id}), owned by ${item.owner}, was due ${when(item.due_at, tz)}. Tick it off with what was decided.`,
    );
    await ports.writeItem({ op: "update", id: item.id, fields: { escalated_at: now.toISOString(), escalated_to: to } });
  }

  // 3. The digest, once a day at or after the set time, also when nothing is stuck.
  const here = localParts(now, tz);
  if (here.minute < toMinute(routing.summary_at ?? "07:30")) return;
  if (await ports.readDigest(here.day)) return;
  const open = await ports.listItems({ status: "open" });
  const since = now.getTime() - (here.weekday === "Mon" ? 7 * 24 : 24) * HOUR;
  const movedNow = moved.filter((m) => new Date(m.at).getTime() >= since);
  const by_type = {};
  const by_owner = {};
  for (const t of open) {
    by_type[t.type] = (by_type[t.type] ?? 0) + 1;
    by_owner[t.owner] = (by_owner[t.owner] ?? 0) + 1;
  }
  const overdue = open.filter((t) => new Date(t.due_at).getTime() <= now.getTime()).map((t) => t.id);
  const other_labels = [...new Set(open.filter((t) => t.type === "other" && t.arrived_as).map((t) => t.arrived_as))];
  const lines = [
    ...movedNow.map((m) => `Moved: ${m.subject}, ${m.stage} picked up by ${m.by}`),
    ...open.map(
      (t) => `For ${t.owner}: ${t.reason} (${t.record.external_id}), due ${when(t.due_at, tz)}${overdue.includes(t.id) ? ", LATE" : ""}`,
    ),
    ...waiting.map((x) => `Waiting on ${x.owner}: ${x.reason} (${x.subject})`),
  ];
  await ports.publishDigest({
    day: here.day,
    weekly: here.weekday === "Mon",
    moved: movedNow,
    waiting,
    by_type,
    by_owner,
    overdue,
    other_labels,
    none: open.length === 0,
    text:
      open.length === 0
        ? [`Chief of Staff, ${here.day}: nothing stuck. ${movedNow.length} hand-over(s) moved.`, ...lines].join("\n")
        : [`Chief of Staff, ${here.day}: ${open.length} for a person, ${overdue.length} late, ${movedNow.length} moved.`, ...lines].join("\n"),
  });
}

async function clearedUpstream(ports, e, note) {
  const rec = parseRef(e.subject);
  if (!rec) return;
  for (const item of await ports.listItems({ status: "open", system: rec.system, external_id: rec.external_id })) {
    if (item.from_event === e.id && !item.resolved_upstream) {
      await ports.writeItem({ op: "update", id: item.id, fields: { resolved_upstream: true, resolved_note: note } });
    }
  }
}

async function intake(ports, e, flag, routeFor, tz) {
  const sender = String(e.source ?? "unknown");
  const sendBack = (why) =>
    ports.notify(sender, { event: e.id, kind: "sent_back" }, `Not raised: ${why}. Hand over with the id the job system or Xero issued.`);

  const rec = parseRef(e.subject);
  if (!rec) return sendBack("no record id");
  let held = null;
  if (rec.system === "servicem8") held = await ports.readJob(rec.system, rec.external_id);
  else if (rec.system === "xero") held = await ports.readLedger(rec.system, rec.external_id);
  else return sendBack(`${rec.system} is not a system this list reads`);
  if (!held) return sendBack(`${rec.system} does not hold ${rec.external_id}`);

  const label = String(flag.label ?? "other");
  const type = CLOSED_TYPES.includes(label) ? label : "other";
  const reason = type === "other" && label !== "other" ? `[${label}] ${flag.reason ?? ""}`.trim() : String(flag.reason ?? "");

  const onRecord = await ports.listItems({ system: rec.system, external_id: rec.external_id, type });
  // A person already decided this hand-over and ticked it off: it is not raised again.
  if (onRecord.some((t) => t.status === "closed" && t.from_event === e.id)) return;
  const open = onRecord.find((t) => t.status === "open");
  const now = ports.now();
  if (open) {
    await ports.writeItem({
      op: "update",
      id: open.id,
      fields: { reason, raise_count: (open.raise_count ?? 1) + 1, last_raised_at: now.toISOString() },
    });
    return;
  }

  const route = routeFor(type);
  if (!route) return sendBack(`the routing table has no row for ${type} or other`);

  // Owner and clock from the routing table only. Any owner named in the log is ignored.
  const item = {
    raised_by: { standard: "chief-of-staff", surface: "bot" },
    from_event: e.id,
    type,
    arrived_as: type === "other" ? label : null,
    record: { system: rec.system, external_id: rec.external_id },
    reason,
    owner: route.owner,
    raised_at: now.toISOString(),
    due_at: new Date(now.getTime() + Number(route.clock_hours) * HOUR).toISOString(),
    raise_count: 1,
    last_raised_at: now.toISOString(),
    resolved_upstream: false,
    stop_chase: STOP_CHASE.includes(type) ? type : null,
    escalated_at: null,
    escalated_to: null,
    status: "open",
  };
  const { id } = await ports.writeItem({ op: "create", item });
  if (!id) return sendBack("the list returned no id, so nothing was raised");
  await ports.notify(route.owner, { item_id: id, kind: "new_item" }, `For you to decide: ${reason} (${rec.system} ${rec.external_id}), due ${when(item.due_at, tz)}.`);
}
