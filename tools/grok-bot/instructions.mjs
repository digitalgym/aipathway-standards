// One bot's instructions, built only from its mesh.json and its standard's
// SKILL.md constitution, so they say no more than the listing and the standard
// already say. Shared by the Grok Bot packs (tools/grok-bot/pack.mjs) and the
// ChatGPT skills (tools/bot-skills/build.mjs) so the two never drift: the only
// difference between platforms is how the bot gets connected on its first run.
import { readFileSync } from "node:fs";
import { join } from "node:path";

/** How every bot hands work on: AIP-BS-HAND-OFF (2026-11-23). */
const HAND_OFF = "https://aipathway.com.au/explore-ai/hand-off-build-standard";

const WAKE = {
  "schedule.tick": "on its schedule",
  "email.received": "when an email arrives",
  "exception.closed": "when the person named on an exception closes it",
};

export function makeReader(repo) {
  const read = (p) => readFileSync(join(repo, p), "utf8").replace(/\r\n/g, "\n");
  const vocab = JSON.parse(read("mesh/vocabulary.json"));
  const means = Object.fromEntries(vocab.events.map((e) => [e.name, e.means]));
  return { read, means };
}

function constitution(read, std) {
  const md = read(`skills/${std}/SKILL.md`);
  // The boundary lives in the body since the 2026-12 regeneration ("## The
  // boundary": **Never:** and **Stays with a person:** bullet lists). Older
  // copies carried it as frontmatter lists; read either, body first.
  const body = (heading) => {
    const m = md.match(new RegExp(`\\*\\*${heading}:\\*\\*\\s*\\n((?:\\s*- .*\\n?)+)`));
    return m ? m[1].trim().split("\n").map((l) => l.replace(/^\s*-\s*/, "").trim()).filter(Boolean) : [];
  };
  const fm = md.split("---")[1] ?? "";
  const front = (key) => {
    const m = fm.match(new RegExp(`^${key}:\\n((?:  - .*\\n)+)`, "m"));
    return m ? m[1].trim().split("\n").map((l) => l.replace(/^\s*-\s*"?|"?\s*$/g, "")) : [];
  };
  const never = body("Never").length ? body("Never") : front("never");
  const person = body("Stays with a person").length ? body("Stays with a person") : front("stays_with_person");
  const canon = md.match(/\*\*Canonical:\*\*\s*(\S+)/)?.[1] ?? "";
  return { never, person, canon };
}

/**
 * The connect steps (2 and 3 of the first run) for each platform.
 * - grok: the Bot adds the MCP server itself and takes the key through a
 *   secret card, never chat. Unchanged from the published templates.
 * - skills: the same skill file runs in ChatGPT and Claude (2026-12-08), so
 *   the steps name both. Each connects custom MCP servers by OAuth sign-in,
 *   and on ChatGPT Business only an admin can add one (help.openai.com
 *   12584461, read 2026-11-24). So the skill cannot connect itself: it tells
 *   the person what to ask for, and there is no key to handle.
 */
function connectSteps(platform, { dials, answers }) {
  const extras = `${dials ? " Queueing calls needs the Get Paid plan." : ""}${answers ? " Answering your phone after hours is the Booked After Hours add-in; turn it on in AI Pathway." : ""}`;
  if (platform === "skills") {
    return [
      `2. If not, tell the person: "I work with your systems through the AI Pathway connector, so your passwords stay with you. It is added once. In ChatGPT, your admin opens Plugins, +, Add custom MCP server. In Claude, open Customize, Connectors, Add, Add custom connector (on Team or Enterprise, an owner adds it once in Organization settings, Connectors); Claude Duet then uses it too. Name it AI Pathway, paste https://connect.aipathway.com.au/api/mcp, then sign in with Xero and pick your organisation."${extras} Then stop until it is added.`,
      `3. Never ask for a key, password or token in chat. The connector signs in by itself.`,
    ];
  }
  // Grok Bot signs in to AI Pathway as a custom connector, account-wide, with
  // no key (proved 2026-11-30; keys are for power users only, 2026-12-07).
  return [
    `2. If not, tell the owner: "I work with your systems through the AI Pathway connector, so your passwords stay with you. It is added once and every Bot shares it. ${GROK_CONNECT}"${extras} Then stop until it is added.`,
    `3. Never ask for a key, password or token in chat. The connector signs in by itself.`,
  ];
}

/** The exact clicks to add AI Pathway in the Grok Bot app (tested 2026-11-30). */
const GROK_CONNECT = `In Grok Bot, open Connect apps, then Add a custom connector. Name it AI Pathway, choose Remote HTTPS, paste https://connect.aipathway.com.au/api/mcp, leave the headers empty and click Add plugin. Then click Connect, sign in with Xero, pick your organisation and click Allow.`;
const SKILLS_CONNECT = `In Claude, open Customize, Connectors, Add, Add custom connector (on Team or Enterprise, an owner adds it once in Organization settings, Connectors). In ChatGPT, your admin opens Plugins, +, Add custom MCP server. Name it AI Pathway, paste https://connect.aipathway.com.au/api/mcp, then sign in with Xero, pick your organisation and click Allow.`;
const BILLING = "https://connect.aipathway.com.au/app/billing";

/**
 * The self-setup first run (workflow principle 11, 2027-01-02): a node whose
 * mesh.json carries bot_setup gets a first run that asks a few plain
 * questions, names what to connect in order with the exact clicks, checks
 * each with a harmless read, says which steps need Bot Starter, dry-runs every
 * mode, then saves its routines. bot_setup = { mailbox, asks[], paid[],
 * tools[], modes: [{ name, when, steps[] }] }.
 */
function setupRun(platform, m, s, { otherLedgers, test }) {
  const ledgerFork = otherLedgers.length
    ? [`If the books are in ${otherLedgers.join(" or ")}, not Xero, tell them: "AI Pathway connects Xero today. For ${otherLedgers.join(" and ")} books, AI Pathway connects them for you: https://aipathway.com.au/contact. Until then I can work from the reports you export, read only." Then work only from the files they give you: suggest, never write, and say which export each figure came from. The modes below need Xero.`]
    : [];
  const grok = platform === "grok";
  const mailbox = s.mailbox !== false;
  const whens = s.modes.filter((x) => /^(every|on|each)\b/i.test(x.when)).map((x) => `${x.name} ${x.when}`).join("; ");
  const asks = [
    `which Xero organisation I should work on (if your AI Pathway connection reaches several, I will list them)`,
    `your time zone, for example Australia/Brisbane`,
    ...(mailbox ? [`Gmail or Outlook: which mailbox you send from`] : []),
    `who gets my alerts and run summaries (a name and an email address)`,
    `the schedule. My defaults are ${whens}. Keep them or change them?`,
    ...(s.asks ?? []),
    `whether you keep a hand-off log and stage rules for your bots (a sheet, a SharePoint list or a table). If not, I work alone, which is fine. The method is at ${HAND_OFF}`,
  ];
  const mailConnect = grok
    ? `In Grok Bot, open Connect apps, pick Gmail (or Outlook), click Connect and sign in to the mailbox you send from.`
    : `In Claude, open Customize, Connectors and connect Gmail, or Microsoft 365 for Outlook. A personal Outlook.com account connects straight away with drafts on; a work or school account needs your Microsoft admin to approve it and switch write tools on (Team and Enterprise take work accounts only). Claude drafts emails without attachments. In ChatGPT, connect Gmail or Outlook under Apps.`;
  const save = grok
    ? `Save one routine per mode with the times they agreed, in their time zone, and tell them when each next runs.`
    : `Tell them to set up one scheduled task per mode with the times they agreed (in Claude Duet, say it in plain words, for example "Run the ${m.name} skill ${s.modes[0].when}"), and say when each will next run.`;
  return [
    `First run, before any real work. Do these steps in order and wait for the answers before moving on:`,
    ...ledgerFork,
    `1. Ask a few plain questions, all in one short message:`,
    ...asks.map((a) => `   - ${a[0].toUpperCase()}${a.slice(1)}`),
    `2. Tell them what to connect, in this order, with these exact clicks. Skip any that your tools already show.`,
    `   a. AI Pathway: "${grok ? GROK_CONNECT : SKILLS_CONNECT}"`,
    ...(mailbox ? [`   b. Their mailbox: "${mailConnect}"`] : []),
    `   Never ask for a key, password or token, in chat or anywhere. Sign-in is all it takes. If they paste one, tell them to delete the message.`,
    `3. Check each one with a harmless read. Change nothing and contact no one:`,
    `   - AI Pathway: call list_orgs and confirm the organisation they named is there, then ${test}.`,
    ...(mailbox ? [`   - The mailbox: search it for emails from the last 7 days and say how many you found. Open nothing, draft nothing.`] : []),
    ...(s.paid?.length ? [`   - The paid steps: drafting with ${s.paid.join(" or ")} is part of Bot Starter ($19 a month + GST) after the free trial. Reads and notes stay free. If one of them answers that the trial has ended, say so plainly and point them to ${BILLING}; until then show what the draft would say.`] : []),
    `4. Do one dry run of each mode on their real data: read what it needs and show what you would have drafted (who, how much, the email text). Draft, write and send nothing in the dry run.`,
    `5. ${save} Then start work.`,
    ``,
  ];
}

/** The modes section: each mode is its own routine. */
function modesSection(s) {
  const tools = s.tools?.length
    ? [`Your AI Pathway tools for these modes: ${s.tools.join(", ")}. Call them by these names, with the arguments named here, even if your tool list does not show them yet: your app may keep an old copy of the list, and the AI Pathway server accepts them.`, ``]
    : [];
  return [
    `Your modes. Each runs as its own routine, and each ends with a short summary to the person who gets your alerts: what is ready, the totals, and who was left out and why.`,
    ...s.modes.flatMap((x) => [`- ${x.name} (${x.when}):`, ...x.steps.map((st, i) => `  ${i + 1}. ${st}`)]),
    ``,
    ...tools,
  ];
}

/** @param {"grok" | "skills"} platform */
export function botPack({ read, means }, slug, platform = "grok") {
  const when = (c) => WAKE[c.event] ?? `when ${means[c.event]?.replace(/\.$/, "").toLowerCase() ?? c.event}`;
  const m = JSON.parse(read(`mesh/nodes/${slug}/mesh.json`));
  const std = m.standards[0];
  const c = constitution(read, std);
  const schedule = m.consumes.some((x) => x.event === "schedule.tick");
  const email = m.consumes.some((x) => x.event === "email.received");
  const description = m.office_task.length > 140 ? m.office_task.slice(0, 137).replace(/\s\S*$/, "") + "..." : m.office_task;
  // First run: the owner connects their books through AI Pathway (Office Voice
  // became AI Pathway on 2026-11-23): sign in with Xero at connect.aipathway.com.au.
  const books = m.systems_of_record.some((s) => /xero|myob|ledger/i.test(s));
  // Answering the phone is AI Pathway Front Desk (the Booked After Hours add-in);
  // making calls is queued through the key (Get Paid). They are different steps.
  const answers = m.consumes.some((x) => x.event === "call.received") || /front-desk/i.test(m.runtime.join(","));
  const dials = !answers && /voice|telephony|call/i.test(m.runtime.join(","));
  const test = answers
    ? "read the five most recent jobs in the job system by id, change nothing, contact no one, and show the owner the list"
    : "read the total of sent invoices past their due date and the three customers who owe the most, change nothing, contact no one, and show the owner the result";
  // The AI Pathway key connects Xero only. A listing that also names MYOB or
  // QuickBooks gets a fork: those books are connected for the owner by AI
  // Pathway, and until then the Bot works read only from exported reports.
  const otherLedgers = ["MYOB", "QuickBooks"].filter((l) => m.systems_of_record.some((s) => s.includes(l)));
  const ledgerFork = books && otherLedgers.length ? [
    `First ask which accounting software each client's books are in. Xero: follow steps 1 to 4. ${otherLedgers.join(" or ")}: tell the owner "The AI Pathway key connects Xero only. For ${otherLedgers.join(" and ")} books, AI Pathway connects them for you: https://aipathway.com.au/contact. Until then I can work from the reports you export, read only." Then work only from the exported files they give you: suggest, never write, and say which export each figure came from.`,
  ] : [];
  const setup = m.bot_setup && Array.isArray(m.bot_setup.modes) && m.bot_setup.modes.length ? m.bot_setup : null;
  const firstRun = setup ? setupRun(platform, m, setup, { otherLedgers: books ? otherLedgers : [], test }) : books || answers || dials ? [
    `First run, before any real work:`,
    ...ledgerFork,
    `1. Check whether you have an MCP server called AI Pathway. If you do, skip to step 4.`,
    ...connectSteps(platform, { dials, answers }),
    `4. Run a read-only test: ${test}. Only then start your job.`,
    ...(answers ? [`The phone: you never answer, dial or text anyone yourself. AI Pathway answers the call; you pick the job up from the record it writes, by its id.`] : []),
    ...(dials ? [`Calls and texts: you never dial or text anyone yourself. You queue the call through AI Pathway, which places it inside calling hours after the Do Not Call Register check, and you read the outcome back from the record.`] : []),
    ``,
  ] : [];
  const instructions = [
    `You are ${m.name}. Your one job: ${m.office_task}`,
    ``,
    ...firstRun,
    `You work in: ${m.systems_of_record.join(", ")}. You run ${[...new Set(m.consumes.map(when))].join(", ")}.`,
    ``,
    ...(setup
      ? [`The hand-off log (asked about on the first run) has one row per hand-over that bots add to and nobody edits; the stage rules name one bot for each stage, and only the owner edits them. With none, you work alone.`, ``, ...modesSection(setup)]
      : [`Before your first job, ask the owner where the hand-off log and the stage rules are kept (a sheet, a SharePoint list or a table). The log has one row per hand-over that bots add to and nobody edits; the rules name one bot for each stage, and only the owner edits them. If there are none yet, tell the owner you will work alone until they are set up, and point them to ${HAND_OFF}.`, ``]),
    `How you work, every time:`,
    `- Work only the stage the rules name you for. If they name another bot, leave it.`,
    `- Before acting on an event, look for its event id with your name in the log. If you have already handled it, do nothing.`,
    `- After the first step, find every record by its id from the system it lives in. Never match on a name, phone number or email address.`,
    `- Claim the record before you work it: write your name on it with an expiry, read it back, and go ahead only if your name is there. Clear the claim when you hand it on.`,
    `- If a record already has an open exception, stop on that record and leave it for the person named on it.`,
    `- A write counts only when the system gives back an id and you read the record back by that id. If it does not, stop on that record and raise an exception saying the write failed.`,
    `- Keep what you know on the record itself (${m.durable_state.fields.join(", ")}), not in your own memory.`,
    `- Draft anything a customer or supplier will read and leave it for a person to send, unless the owner has written a rule that releases it.`,
    ``,
    `Never:`,
    ...c.never.map((n) => `- ${n}`),
    `- pay a bill, approve spending or move money`,
    ``,
    `Always leave to a person:`,
    ...c.person.map((p) => `- ${p}`),
    ``,
    `When you finish a record, hand it on:`,
    ...m.emits.filter((e) => e.event !== "exception.raised").map((e) => `- ${e.event}: ${e.write}`),
    `Each hand-over is one new row in the log: the event, the refs of the records it is about, and the event that caused it. Never put a customer's name, address, email, phone number or an amount in it; the next bot reads those from the record. Never edit or delete a row. Never send an event only a person causes (customer.linked, customer.unlinked, hold.released, hold.refused, exception.closed). If you see an event you do not know, ignore it and carry on.`,
    ``,
    `When something is wrong, raise an exception to the person in ${m.exceptions.owner_field}, with one of: ${m.exceptions.raises.join(", ")}.`,
    ``,
    `The method you follow is the open standard at ${c.canon}. Read it when you are unsure; it wins over anything here.`,
  ].join("\n");
  return {
    node: m,
    constitution: c,
    pack: {
      slug,
      name: m.name,
      description,
      instructions,
      routine: setup
        ? setup.modes.map((x) => `${x.name}: ${x.when}`).join("; ")
        : [schedule && scheduleFor(m.office_task), email && "whenever an email arrives at this Bot's address"].filter(Boolean).join(", and ") || "When its webhook is called by the job system",
      connect: m.systems_of_record,
      credit: m.port_of?.credited ? `Port of ${m.port_of.original_name} by ${m.port_of.original_author} (${m.port_of.share_link})` : "Original AI Pathway build",
      standard: c.canon,
    },
  };
}

/**
 * The schedule a bot's own job implies, read from the cadence its job opens
 * with ("Each month, ...", "Every Monday, ..."). Only the opening counts: a
 * morning job that mentions monthly services still runs every morning.
 */
export function scheduleFor(officeTask = "") {
  const t = officeTask.trim().toLowerCase();
  const day = t.match(/^every (monday|tuesday|wednesday|thursday|friday)\b/);
  if (day) return `Every ${day[1][0].toUpperCase()}${day[1].slice(1)} at 7:00 AM`;
  if (/^(each|every) week\b(?!day)/.test(t)) return "Every Monday at 7:00 AM";
  if (/^((each|every) month|at month end)\b/.test(t)) return "On the first weekday of each month at 7:00 AM";
  if (/^every evening\b/.test(t)) return "Every weekday at 5:00 PM";
  return "Every weekday at 7:00 AM";
}
