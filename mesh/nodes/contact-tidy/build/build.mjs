/**
 * Contact Tidy: a weekly list of contact fixes in the ledger, for a person to
 * tick, built to AIP-BS-EXCEPTION-DESK 2026-11-01
 * (https://aipathway.com.au/explore-ai/exception-desk-build-standard).
 *
 * Every Monday it reads the ledger's active customer and supplier contacts and
 * finds likely duplicates (same ABN, same email, near-same name), suppliers
 * paid over the line the business set this financial year with no ABN on
 * file, ABNs the public ABN Lookup shows as cancelled or with GST registration
 * ended, and billing emails that are empty or bounced. Each contact with a
 * finding becomes one item on the fix list, named by its ContactID, with the
 * fixes it proposes (merge, archive, fill ABN, update email). The owner and
 * due time come from the routing table the owner wrote.
 *
 * A person closes each item with what they did and ticks the fixes to make.
 * Only ticked fixes are written, once each, and read back. A merge is never
 * written by this build: the ledger's API has no merge, so a ticked merge is a
 * person's job in the ledger's own screen. Nothing is ever deleted. A contact
 * with open invoices or bills is never proposed for archiving, and an archive
 * ticked before new open items arrived is held, not written.
 *
 * Every run, whatever woke it: intake from the Contacts tab, ticked fixes,
 * the Monday scan if it is Monday and not yet done, the late nudges, then the
 * morning list if it is due and not yet out. Nothing is kept between runs.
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
const WRITABLE = ["archive", "fill_abn", "update_email"];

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
  return { day: `${p.year}-${p.month}-${p.day}`, minute: Number(p.hour) * 60 + Number(p.minute), weekday: p.weekday, year: Number(p.year), month: Number(p.month) };
}

const toMinute = (hhmm) => {
  const [h, m] = String(hhmm).split(":").map(Number);
  return h * 60 + m;
};

const when = (iso, timeZone) =>
  new Intl.DateTimeFormat("en-AU", { timeZone, weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(
    new Date(iso),
  );

const SUFFIX = /\b(pty|ltd|limited|proprietary|the|and|co|company|trust|trustee|for|t\/a|as)\b/g;
export const normName = (s) =>
  String(s ?? "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9/ ]+/g, " ")
    .replace(SUFFIX, " ")
    .replace(/\s+/g, "")
    .trim();

function distance(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}

const nearName = (a, b) => {
  const x = normName(a);
  const y = normName(b);
  if (!x || !y) return false;
  if (x === y) return true;
  return Math.min(x.length, y.length) >= 8 && distance(x, y) <= 2;
};

const digits = (abn) => String(abn ?? "").replace(/\D/g, "");
const mail = (e) => String(e ?? "").trim().toLowerCase();

export async function build(ports) {
  const routing = await ports.readRouting();
  const tz = routing.time_zone ?? "Australia/Brisbane";
  const routeFor = (type) => routing.rows.find((r) => r.type === type) ?? routing.rows.find((r) => r.type === "other") ?? null;

  // 1. Intake: rows other people and bots add about a contact.
  for (const row of await ports.readContactsTab()) {
    await intakeRow(ports, row, routeFor, tz);
  }

  // 2. Ticked fixes on items a person has closed.
  await applyTicked(ports, routeFor, tz);

  // 3. The Monday scan, once that Monday, at or after the set time.
  const now = ports.now();
  const here = localParts(now, tz);
  if (here.weekday === "Mon" && here.minute >= toMinute(routing.scan_at ?? "06:00") && !(await ports.readScan(here.day))) {
    await scan(ports, routing, routeFor, tz, here);
  }

  // 4. One nudge per late item, never early, never twice, never on a closed item.
  for (const fix of await ports.listFixes({ status: "open" })) {
    if (fix.escalated_at) continue;
    if (new Date(fix.due_at).getTime() > now.getTime()) continue;
    const route = routeFor(fix.type);
    // A dispute or hardship item is spoken of to its owner and nobody else.
    const to = fix.stop_chase ? fix.owner : route?.escalate_to || fix.owner;
    await ports.nudge(
      to,
      fix.id,
      `Late: ${fix.reason} (${fix.record.system} ${fix.record.external_id}), owned by ${fix.owner}, was due ${when(fix.due_at, tz)}. Close it with what was done.`,
    );
    await ports.writeFix({ op: "update", id: fix.id, fields: { escalated_at: now.toISOString(), escalated_to: to } });
  }

  // 5. The morning list, once a day, at or after the set time, also when nothing is open.
  if (here.minute < toMinute(routing.summary_at ?? "07:30")) return;
  if (await ports.readList(here.day)) return;
  const open = await ports.listFixes({ status: "open" });
  const by_type = {};
  const by_owner = {};
  for (const t of open) {
    by_type[t.type] = (by_type[t.type] ?? 0) + 1;
    by_owner[t.owner] = (by_owner[t.owner] ?? 0) + 1;
  }
  const overdue = open.filter((t) => new Date(t.due_at).getTime() <= now.getTime()).map((t) => t.id);
  const other_labels = [...new Set(open.filter((t) => t.type === "other").flatMap((t) => t.arrived_as ?? []))];
  const lines = open.map(
    (t) => `${t.owner}: ${t.reason} (${t.record.external_id}), due ${when(t.due_at, tz)}${overdue.includes(t.id) ? ", LATE" : ""}`,
  );
  await ports.publishList({
    day: here.day,
    by_type,
    by_owner,
    overdue,
    other_labels,
    none: open.length === 0,
    text:
      open.length === 0
        ? `Contact fixes, ${here.day}: none open.`
        : [`Contact fixes, ${here.day}: ${open.length} open, ${overdue.length} late. Tick the fixes to make; nothing is changed until you do.`, ...lines].join("\n"),
  });
}

/** Raise or update the one open item for a contact and type. Returns its id, or null. */
async function raise(ports, routeFor, tz, { contact, type, labels, reason, proposed, from, evidence_uri }) {
  const now = ports.now();
  const [open] = await ports.listFixes({ status: "open", system: "xero", external_id: contact.id, type });
  if (open) {
    await ports.writeFix({
      op: "update",
      id: open.id,
      fields: {
        reason,
        ...(proposed ? { proposed } : {}),
        ...(labels ? { arrived_as: labels } : {}),
        resolved_upstream: false,
        raise_count: (open.raise_count ?? 1) + 1,
        last_raised_at: now.toISOString(),
      },
    });
    return open.id;
  }
  const route = routeFor(type);
  if (!route) return null;
  // Owner and clock from the routing table only. Any owner or due date a raiser suggested is ignored.
  const fix = {
    raised_by: from,
    type,
    arrived_as: labels ?? null,
    record: { system: "xero", external_id: contact.id },
    contact_name: contact.name,
    reason,
    proposed: proposed ?? [],
    evidence_uri: evidence_uri ?? null,
    owner: route.owner,
    raised_at: now.toISOString(),
    due_at: new Date(now.getTime() + Number(route.clock_hours) * HOUR).toISOString(),
    raise_count: 1,
    last_raised_at: now.toISOString(),
    resolved_upstream: false,
    stop_chase: STOP_CHASE.includes(type) ? type : null,
    escalated_at: null,
    escalated_to: null,
    applied: [],
    status: "open",
  };
  const { id } = await ports.writeFix({ op: "create", fix });
  if (!id) return null;
  await ports.notify(route.owner, { fix_id: id, kind: "new_fix" }, `New contact fix for you: ${reason} (xero ${contact.id}), due ${when(fix.due_at, tz)}.`);
  return id;
}

async function intakeRow(ports, row, routeFor, tz) {
  const from = row.from ?? {};
  const raiser = from.standard ?? from.person ?? "unknown";
  const sendBack = (why) =>
    ports.notify(raiser, { row_id: row.row_id, kind: "sent_back" }, `Not added: ${why}. Add it again with the ContactID the ledger issued.`);

  const rec = row.record;
  if (!rec || !rec.system || !rec.external_id) return sendBack("no contact id");
  if (rec.system !== "xero") return sendBack(`${rec.system} is not a ledger this list reads`);
  const contact = await ports.readContact(rec.system, rec.external_id);
  if (!contact) return sendBack(`${rec.system} does not hold ${rec.external_id}`);

  const label = String(row.label ?? "other");
  const type = CLOSED_TYPES.includes(label) ? label : "other";
  const reason = type === "other" && label !== "other" ? `[${label}] ${row.reason ?? ""}`.trim() : String(row.reason ?? "");

  if (row.resolved) {
    const [open] = await ports.listFixes({ status: "open", system: rec.system, external_id: rec.external_id, type });
    if (open) await ports.writeFix({ op: "update", id: open.id, fields: { resolved_upstream: true, resolved_note: String(row.reason ?? "") } });
    return;
  }

  const id = await raise(ports, routeFor, tz, {
    contact,
    type,
    labels: type === "other" ? [label] : null,
    reason,
    proposed: [],
    from: { standard: raiser, surface: from.surface ?? "workspace" },
    evidence_uri: row.evidence_uri,
  });
  if (!id) await sendBack(routeFor(type) ? "the fix list returned no id, so nothing was added" : `the routing table has no row for ${type} or other`);
}

async function heldContacts(ports) {
  const open = await ports.listFixes({ status: "open" });
  return new Set(open.filter((t) => t.stop_chase).map((t) => t.record.external_id));
}

async function scan(ports, routing, routeFor, tz, here) {
  const held = await heldContacts(ports);
  const contacts = (await ports.listContacts()).filter((c) => c.status === "ACTIVE");
  const fyStart = `${here.month >= 7 ? here.year : here.year - 1}-07-01`;
  const paid = Object.fromEntries((await ports.readSupplierPayments(fyStart)).map((p) => [p.contact_id, p.paid_cents]));
  const bounced = new Set((await ports.readBounces()).map((b) => mail(b.email)));
  const line = Number(routing.abn_threshold_cents ?? 0);
  const today = here.day;

  const findings = new Map(); // contact id -> { labels:Set, notes:[], proposed:[] }
  const add = (c, label, note, fix) => {
    const f = findings.get(c.id) ?? { contact: c, labels: new Set(), notes: [], proposed: [] };
    f.labels.add(label);
    f.notes.push(note);
    if (fix && !f.proposed.some((p) => p.id === fix.id)) f.proposed.push(fix);
    findings.set(c.id, f);
  };

  // Likely duplicates. The keeper is the contact first in the ledger's own order.
  for (let i = 0; i < contacts.length; i++) {
    for (let j = i + 1; j < contacts.length; j++) {
      const a = contacts[i];
      const b = contacts[j];
      const why = [];
      if (digits(a.abn) && digits(a.abn) === digits(b.abn)) why.push("same ABN");
      if (mail(a.email) && mail(a.email) === mail(b.email)) why.push("same email");
      if (nearName(a.name, b.name)) why.push("near-same name");
      if (!why.length) continue;
      const items = await ports.readOpenItems(b.id);
      const busy = items.open_invoices + items.open_bills > 0;
      add(
        b,
        "duplicate_contact",
        `may duplicate "${a.name}" (${a.id}): ${why.join(", ")}${busy ? `; has ${items.open_invoices} open invoice(s) and ${items.open_bills} open bill(s)` : ""}`,
        busy
          ? { id: `merge:${a.id}`, kind: "merge", into: a.id, note: "merge in the ledger's own screen; it has open items" }
          : { id: `archive:${a.id}`, kind: "archive", keeper: a.id },
      );
    }
  }

  let unchecked = 0;
  for (const c of contacts) {
    const abn = digits(c.abn);
    if (c.is_supplier && !abn && Number(paid[c.id] ?? 0) > line && line > 0) {
      add(c, "abn_missing", `supplier paid $${(paid[c.id] / 100).toFixed(2)} since ${fyStart} with no ABN on file`, { id: "fill_abn", kind: "fill_abn" });
    }
    if (abn) {
      const r = await ports.lookupAbn(abn);
      if (!r) {
        unchecked += 1; // no answer: nothing is claimed about this ABN this week
      } else if (String(r.status).toLowerCase() === "cancelled") {
        add(c, "abn_cancelled", `ABN ${abn} shows as cancelled on the ABN Lookup${r.status_from ? ` from ${r.status_from}` : ""}`, { id: "fill_abn", kind: "fill_abn" });
      } else if (r.gst_to && r.gst_to <= today) {
        add(c, "gst_ended", `ABN Lookup shows GST registration for ${abn} ended ${r.gst_to}; for the bookkeeper or accountant to check`, { id: "flag:gst_ended", kind: "flag" });
      }
    }
    if (c.is_customer && !mail(c.email)) add(c, "email_empty", "customer with no billing email", { id: "update_email", kind: "update_email" });
    if (mail(c.email) && bounced.has(mail(c.email))) add(c, "email_bounced", `billing email ${mail(c.email)} bounced`, { id: "update_email", kind: "update_email" });
  }

  let raised = 0;
  let skipped = 0;
  for (const [id, f] of findings) {
    if (held.has(id)) {
      skipped += 1; // a dispute or hardship item is open: nothing is proposed on this contact
      continue;
    }
    const labels = [...f.labels];
    const reason = `[${labels.join(", ")}] ${f.contact.name}: ${f.notes.join("; ")}`;
    const fid = await raise(ports, routeFor, tz, { contact: f.contact, type: "other", labels, reason, proposed: f.proposed, from: { standard: "contact-tidy", surface: "bot" } });
    if (fid) raised += 1;
  }

  // An item whose contact no longer shows a finding is marked, and stays open for a person.
  for (const t of await ports.listFixes({ status: "open", type: "other" })) {
    if (t.raised_by?.standard !== "contact-tidy") continue;
    if (findings.has(t.record.external_id) || t.resolved_upstream) continue;
    await ports.writeFix({ op: "update", id: t.id, fields: { resolved_upstream: true, resolved_note: `no finding on the ${here.day} scan` } });
  }

  await ports.recordScan({ day: here.day, contacts: contacts.length, raised, held_skipped: skipped, abn_unchecked: unchecked });
}

const tickOf = (ticked, fixId) => (ticked ?? []).map((t) => (typeof t === "string" ? { id: t } : t)).find((t) => t.id === fixId);

async function applyTicked(ports, routeFor, tz) {
  const closed = await ports.listFixes({ status: "closed" });
  const held = await heldContacts(ports);
  for (const item of closed) {
    for (const fix of item.proposed ?? []) {
      if (!WRITABLE.includes(fix.kind)) continue; // merge and flag are never written by this build
      const tick = tickOf(item.closed?.ticked, fix.id);
      if (!tick) continue; // not ticked: never written
      if ((item.applied ?? []).some((a) => a.fix_id === fix.id)) continue; // written once already
      const contactId = item.record.external_id;
      const contact = await ports.readContact("xero", contactId);
      if (!contact) continue;
      const record = async (entry) => {
        item.applied = [...(item.applied ?? []), { fix_id: fix.id, at: ports.now().toISOString(), ticked_by: item.closed.by, ...entry }];
        await ports.writeFix({ op: "update", id: item.id, fields: { applied: item.applied } });
      };
      // A ticked fix that cannot be written goes to a person as write_failed and is not tried again on its own.
      const fail = async (why) => {
        await raise(ports, routeFor, tz, {
          contact,
          type: "write_failed",
          labels: null,
          reason: `Ticked ${fix.kind} on ${contact.name} not written: ${why}`,
          proposed: [],
          from: { standard: "contact-tidy", surface: "bot" },
        });
        await record({ failed: why });
      };
      if (held.has(contactId)) {
        await fail("a dispute or hardship item is open on this contact");
        continue;
      }

      let fields;
      if (fix.kind === "archive") {
        const items = await ports.readOpenItems(contactId);
        if (items.open_invoices + items.open_bills > 0) {
          await fail(`it now has ${items.open_invoices} open invoice(s) and ${items.open_bills} open bill(s); merge it by hand instead`);
          continue;
        }
        fields = { status: "ARCHIVED" };
      } else if (fix.kind === "fill_abn") {
        const abn = digits(tick.value);
        if (abn.length !== 11) {
          await fail("no 11-digit ABN was given with the tick");
          continue;
        }
        const r = await ports.lookupAbn(abn);
        if (!r || String(r.status).toLowerCase() !== "active") {
          await fail(`ABN ${abn} is not shown as active on the ABN Lookup`);
          continue;
        }
        fields = { abn };
      } else {
        const email = mail(tick.value);
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
          await fail("no valid email was given with the tick");
          continue;
        }
        fields = { email };
      }

      // Already in place (a person did it by hand, or a write landed and the record was lost): record, do not write.
      const same = Object.entries(fields).every(([k, v]) => String(contact[k] ?? "").toLowerCase() === String(v).toLowerCase());
      if (!same) {
        const key = `contact-tidy:${item.id}:${fix.id}`;
        const res = await ports.writeContact({ contact_id: contactId, fields, key, ticked_by: item.closed.by });
        if (!res?.id) {
          await fail("the ledger returned no id");
          continue;
        }
        const back = await ports.readContact("xero", contactId);
        const ok = back && Object.entries(fields).every(([k, v]) => String(back[k] ?? "").toLowerCase() === String(v).toLowerCase());
        if (!ok) {
          await fail("the ledger read back a different value");
          continue;
        }
      }
      await record({ fields, written: !same });
    }
  }
}
