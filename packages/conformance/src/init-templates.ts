// GENERATED FILE. Do not edit.
// Source: website_consulting/src/lib/standards/init-templates.ts
// Rebuild: node scripts/build-conformance-package.mjs
/**
 * The scaffold `conformance init` writes.
 *
 * WHY THIS EXISTS. Until now the package handed a builder the checks as data
 * and a README example, and left them to write the harness: a world per check,
 * a drive, a holds, and the glue that ties eleven of those to a runner. That is
 * an hour of reading before anything runs, and the whole argument for
 * publishing the standards is that a coding agent can be handed one and finish
 * the job. An agent given prose invents a harness; an agent given a scaffold
 * that already runs red fills it in. The difference is the first minute.
 *
 * WHAT IT DELIBERATELY DOES NOT DO. It does not try to find or start anybody's
 * existing code, for the reason the CLI header already gives: guessing how
 * somebody's project boots is how a tool becomes a framework. `init` writes a
 * new folder that runs on its own, and the builder wires it to their code or
 * copies the build out. Nothing is discovered, nothing is patched.
 *
 * EVERY SCENARIO STARTS RED. `holds` returns false until somebody writes the
 * assertion, so the first run is all fail and the arc is red to green. A
 * scaffold that started green would be a scaffold that proved nothing, and the
 * one thing this package exists to avoid is a result that does not mean
 * anything.
 *
 * These are pure string functions, taking the fetched standard and returning
 * file contents, so the generator is unit-testable without a filesystem or a
 * network. `bin/conformance.mjs` is the only part that writes.
 */

import type { Check } from "./types.js";

/**
 * The published document, as the templates need it.
 *
 * Declared here rather than imported from `fetch-checks.ts`, which exists only
 * in the generated package and not in this directory. These are the fields the
 * scaffold actually reads; a structural type keeps this file copyable into the
 * package without the import following it.
 */
/** The live-step block checks.json carries. Mirrors `ProviderBlock` in providers.ts. */
export interface StandardProvider {
  job: string;
  skill: string;
  stub: string;
  production: string | null;
  product: string | null;
  insert: string | null;
  with_us: { kind: string } & Record<string, unknown>;
}

export interface StandardDoc {
  spec: string;
  /** The constitution: never / stays with a person. Absent from older sites. */
  boundary?: { never: readonly string[]; stays_with_person: readonly string[] } | null;
  /** The roles the build must stand on. Absent from older sites. */
  substrate?: { requires: { role: string; label: string; need: string; with_us?: true }[] } | null;
  /** What to do when a check is `with_us`. Absent from sites older than 2026-09-24. */
  with_us_next?: string;
  how_to_read?: string;
  provider?: StandardProvider | null;
  /** The standard's edition: the date its content last changed. Absent from sites older than 2026-09-24. */
  version?: string | null;
  standard: string;
  source: string;
  markdown: string;
  licence: string;
  envelope_version: string;
  tally: {
    total: number;
    onStub: number;
    productionOnly: number;
    partial: number;
    preconditions: number;
  };
  checks: Check[];
}

/**
 * Which world class each standard drives.
 *
 * Most standards carry a bespoke world because their subject has state a
 * generic one cannot hold: a ledger, a rent roll, a price book. The rest use
 * `StubWorld`, which models a call. Every world exposes `ports()` and `calls`,
 * which is why one scaffold shape fits all of them.
 */
const WORLDS: Record<string, string> = {
  "booked-after-hours-build-standard": "StubWorld",
  "debtor-chasing-build-standard": "DebtorWorld",
  "rent-arrears-build-standard": "ArrearsWorld",
  "database-reactivation-build-standard": "ReactivationWorld",
  "invoice-check-build-standard": "InvoiceWorld",
  "rejected-pack-build-standard": "PackWorld",
  "compliance-calendar-build-standard": "CalendarWorld",
  "cited-answer-build-standard": "CitedAnswerWorld",
  "multi-site-conformance-build-standard": "MultiSiteWorld",
  "quote-out-build-standard": "QuoteWorld",
  // FireWorld, not CalendarWorld (corrected 2026-10-03): the fire checks
  // name resolveTag, storeRecord, closeVisit and the isolation ports, which
  // only FireWorld exposes.
  "fire-service-pack-standard": "FireWorld",
  "advice-file-build-standard": "AdviceFileWorld",
  "knowledge-graph-build-standard": "KnowledgeGraphWorld",
  "knowledge-base-build-standard": "KnowledgeBaseWorld",
  "invoice-out-build-standard": "InvoiceOutWorld",
  "dispatch-board-build-standard": "DispatchWorld",
  "inbox-triage-build-standard": "InboxWorld",
  "follow-up-build-standard": "FollowUpWorld",
  "two-records-build-standard": "TwoRecordsWorld",
  "timesheet-check-build-standard": "TimesheetWorld",
  "material-order-build-standard": "MaterialOrderWorld",
  "recurring-report-build-standard": "ReportWorld",
  "cash-seam-build-standard": "CashSeamWorld",
  "simpro-claude-connector-build-standard": "SimproWorld",
  "price-one-pager-build-standard": "PriceWorld",
  "open-home-feedback-build-standard": "OpenHomeWorld",
  "just-sold-pack-build-standard": "JustSoldWorld",
  "review-request-build-standard": "ReviewWorld",
  "next-service-build-standard": "NextServiceWorld",
  "job-brief-build-standard": "JobBriefWorld",
  "document-filing-build-standard": "DocumentFilingWorld",
  "remittance-split-build-standard": "RemittanceWorld",
  "client-desk-build-standard": "ClientDeskWorld",
  "virtual-admin-build-standard": "VirtualAdminWorld",
  "client-memory-build-standard": "ClientMemoryWorld",
  "job-close-build-standard": "JobCloseWorld",
  "exception-desk-build-standard": "ExceptionDeskWorld",
  "parts-ready-build-standard": "PartsReadyWorld",
  "fault-triage-build-standard": "FaultTriageWorld",
  "progress-claim-draft-build-standard": "ProgressClaimWorld",
  "takeaway-orders-build-standard": "TakeawayWorld",
  "uncoded-query-build-standard": "UncodedQueryWorld",
  "bas-ready-check-build-standard": "BasWorld",
  "month-end-close-build-standard": "MonthEndCloseWorld",
  "customer-link-build-standard": "CustomerLinkWorld",
  "rules-and-holds-build-standard": "RulesHoldsWorld",
  "hand-off-build-standard": "HandOffWorld",
  "ledger-write-preview-build-standard": "LedgerWritePreviewWorld",
  "ledger-core-build-standard": "LedgerCoreWorld",
  "duplicate-bill-hold-build-standard": "DuplicateBillHoldWorld",
  "claims-out-build-standard": "ClaimsOutWorld",
  "ledger-entry-build-standard": "LedgerEntryWorld",
};

/**
 * Standards whose live port map is published, and the map's export name.
 *
 * A live run needs one thing the stub does not: which port each method of the
 * build speaks through. `StubWorld` knows that internally; `LiveWorld` needs it
 * as data, because the implementations are the builder's own.
 *
 * The call world and the quote world are published. The others are
 * deliberately absent rather than guessed: a map naming the wrong port would
 * record a real write under the wrong name, and a trace that misdescribes what
 * happened is worse than no trace. `init` simply does not offer a production
 * run for those, and says so, instead of writing a ports file nobody can trust.
 */
const LIVE_MAPS: Record<string, string> = {
  "booked-after-hours-build-standard": "CALL_PORT_MAP",
  "quote-out-build-standard": "QUOTE_PORT_MAP",
  "invoice-out-build-standard": "INVOICE_PORT_MAP",
};

/** The live port map for a standard, if one is published. */
export function liveMapFor(slug: string): string | null {
  return LIVE_MAPS[slug] ?? null;
}

export function worldFor(slug: string): string {
  return WORLDS[slug] ?? "StubWorld";
}

/**
 * Standards that publish a golden suite, and the class that carries it.
 *
 * WHY (2026-11-27, Ledger Core). For most standards the assertion is the
 * builder's to write, because what "held" means depends on their system. A
 * ledger is different: a trial balance is right or wrong to the cent, so the
 * standard publishes the books and the expected figures and asserts them
 * itself. For these, `init` writes scenarios.mjs that runs the published
 * suite as it is. It still starts red: an empty build fails every case.
 */
const GOLDEN_SUITES: Record<string, string> = {
  "ledger-core-build-standard": "LedgerCoreGolden",
};

/** The golden suite's class name, if the standard publishes one. */
export function goldenFor(slug: string): string | null {
  return GOLDEN_SUITES[slug] ?? null;
}

/**
 * How a scaffold talks about the checks a stub cannot prove.
 *
 * WHY THIS EXISTS (2026-10-03). Every scaffold used to say those checks "run on
 * the production provider", told the agent to run `connect` and switch
 * AIPATHWAY_PROVIDER, and described them as telephony. That is true for the
 * call standards and false for the rest: most standards have no hosted
 * provider, and only the standards in LIVE_MAPS have a production run at all.
 * An agent that followed the old text asked the owner to approve an Office
 * Voice key that does nothing for the standard it was building.
 */
type LiveStep = "hosted" | "own_systems" | "scoped_build";

function liveStepOf(std: StandardDoc, slug?: string): LiveStep {
  if (std.provider?.production) return "hosted";
  // An older site serves no provider block. A standard with a published live
  // port map is hosted all the same, so it keeps the "never build it" lines.
  if (!std.provider && slug && liveMapFor(slug)) return "hosted";
  return std.provider?.with_us.kind === "scoped_build" ? "scoped_build" : "own_systems";
}

/** One line for a check that only runs in production, by what stands behind it. */
function productionOnlyLabel(std: StandardDoc): string {
  switch (liveStepOf(std)) {
    case "hosted":
      return "runs on the production provider, reports `with_us`";
    case "scoped_build":
      return "not provable on the stub, reports `with_us`; the live step is quoted as a scoped build";
    case "own_systems":
      return "not provable on the stub, reports `with_us`; proved on your own systems, with the evidence attached";
  }
}

/** The "Not tasks" line for the same check. */
function notTaskLabel(std: StandardDoc): string {
  switch (liveStepOf(std)) {
    case "hosted":
      return "`with_us`. Do not build it.";
    case "scoped_build":
      return "`with_us`. Quoted as a scoped build: send the check id, do not build it yourself.";
    case "own_systems":
      return "`with_us`. Your build does this on the business's own systems; prove it there by hand and attach the evidence.";
  }
}

/** A JS block comment body, with the terminator defanged. */
function comment(text: string): string {
  return text.replace(/\*\//g, "*\\/");
}

/** A single-quoted JS string literal. */
function lit(text: string): string {
  return `"${text.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
}

/**
 * One scenario per check, in the check's own words.
 *
 * `stimulus` and `assertion` are carried into the file as comments rather than
 * summarised, so the person or agent filling it in is reading the standard
 * itself and not somebody's paraphrase of it.
 */
function scenarioFor(check: Check, world: string): string {
  return `  {
    checkId: ${lit(check.id)},
    // ${check.n}. ${comment(check.title)}
    //
    // Conformance:  ${comment(check.statement)}
    // Inject:       ${comment(check.stimulus)}
    // Then assert:  ${comment(check.assertion)}${
      check.stubLimit ? `\n    // On the stub:  ${comment(check.stubLimit)}` : ""
    }
    world: () => new ${world}(),
    drive: (build, world) => build(world.ports()),
    // TODO: read the world and return whether the assertion above holds.
    // It reads the world, never the build: a build that went around the ports
    // leaves the world empty, and that is the point.
    holds: () => false,
    describe: (world) => \`\${world.calls.length} port call(s)\`,
  },`;
}

export function scenariosFile(std: StandardDoc, slug: string): string {
  const world = worldFor(slug);
  const runnable = std.checks.filter((c) => c.assertable !== "production");
  const live = std.checks.filter((c) => c.assertable === "production");
  const golden = goldenFor(slug);
  if (golden) return goldenScenariosFile(std, slug, world, golden, live);
  return `/**
 * One scenario per check of ${comment(std.standard)}.
 *
 * Generated by \`npx @aipathway/conformance init ${slug}\`, from
 * ${comment(std.source)}
 *
 * The checks themselves are NOT in this file. They are fetched at run time, so
 * a correction published on the site reaches you without anybody releasing
 * anything, and you cannot end up conformant against a stale copy. What is here
 * is the part only you can write: the world each check starts in, how your build
 * is driven, and what "held" means.
 *
 * Every \`holds\` returns false until you write it. That is deliberate: the first
 * run is all red, and going green is the work.
 *
 * Checks that only run against the live provider are kept apart, in
 * \`liveScenarios\` below. On the stub the runner reports them as \`with_us\`
 * rather than failing you for not having a phone number, a real ledger or a
 * real register; in production run.mjs appends them and they run like the rest.
 */

import { ${world} } from "@aipathway/conformance";

export const scenarios = [
${runnable.map((c) => scenarioFor(c, world)).join("\n")}
];

// The checks a stub cannot pass, and is not asked to. These run only in
// production (AIPATHWAY_ENV=production), against your own systems or the
// hosted provider, and their \`holds\` is yours to write like the others. The
// world is a placeholder here: run.mjs swaps in the live one.
export const liveScenarios = [
${live.map((c) => scenarioFor(c, world)).join("\n")}
];
`;
}

/** scenarios.mjs for a standard that publishes its golden suite: run as it is. */
function goldenScenariosFile(std: StandardDoc, slug: string, world: string, golden: string, live: Check[]): string {
  return `/**
 * The golden suite of ${comment(std.standard)}, run as it is.
 *
 * Generated by \`npx @aipathway/conformance init ${slug}\`, from
 * ${comment(std.source)}
 *
 * DO NOT EDIT THE CASES. This standard publishes its own fixtures and the
 * figures they must produce, to the cent, and asserts them itself: the books,
 * the requests, and every expected trial balance, report and refusal are in
 * ${golden}.cases in the package. Your build is the only file that is yours.
 * An empty build fails every case, so the first run is all red.
 *
 * To see one case's books and expected figures:
 *   node -e "import('@aipathway/conformance').then(m => console.log(JSON.stringify(m.${golden}.cases.find(c => c.checkId === 'line-maths'), null, 2)))"
 */

import { ${golden}, ${world} } from "@aipathway/conformance";

export const scenarios = ${golden}.scenarios();

// The checks a stub cannot pass, and is not asked to. These run only in
// production (AIPATHWAY_ENV=production), against the business's own books,
// and their \`holds\` is yours to write.
export const liveScenarios = [
${live.map((c) => scenarioFor(c, world)).join("\n")}
];
`;
}

export function buildFile(std: StandardDoc, slug: string): string {
  const golden = goldenFor(slug);
  if (golden) {
    return `/**
 * Your build: the ledger. This is the only file that is yours.
 *
 * It receives the ports and keeps the books described in
 * ${comment(std.source)}
 *
 * Each run: read the settings and this run's requests, and handle every
 * request in order. Keep nothing between runs: read the store before each
 * request, append journals to it, refuse with the standard's codes, and
 * rebuild every report from the journals you read.
 *
 * THE ONE RULE. Everything goes through the ports. There is no port to change
 * or delete a journal, and that is the point.
 */

/**
 * @param {ReturnType<import("@aipathway/conformance").${worldFor(slug)}["ports"]>} ports
 */
export async function build(ports) {
  // TODO: implement ${comment(std.standard)}.
  //
  //   const settings = await ports.readSettings();
  //   for (const request of await ports.readRequests()) { ... }
  //
  // Run \`npx @aipathway/conformance show ${slug}\` to see every check, or read
  // the standard at ${comment(std.markdown)}
  void ports;
}
`;
  }

  return `/**
 * Your build. This is the only file that is yours.
 *
 * It receives the ports and does the job described in
 * ${comment(std.source)}
 *
 * THE ONE RULE. Everything your build does to the outside world goes through
 * the ports it is handed. The runner owns the world you write into, so a build
 * that reaches past them for a vendor SDK leaves that world empty and the run
 * says "no write observed through the port" instead of quietly passing.
 *
 * When this is real, the ports are wired to your own systems instead of the
 * stub, and the same checks run again against production.
 */

/**
 * @param {import("@aipathway/conformance").Ports} ports
 */
export function build(ports) {
  // TODO: implement ${comment(std.standard)}.
  //
  // Run \`npx @aipathway/conformance show ${slug}\` to see every check with what
  // it injects and what it asserts, or read the standard itself at
  // ${comment(std.source)}
  void ports;
}
`;
}

export function runFile(std: StandardDoc, slug: string): string {
  const map = liveMapFor(slug);
  const liveImports = map
    ? `import { LiveWorld, ${map} } from "@aipathway/conformance";\n`
    : "";
  const liveBlock = map
    ? `
// Production. The same checks, against your own systems.
//
//   AIPATHWAY_ENV=production node run.mjs
//
// Every scenario's world is replaced with one whose ports are yours. Assertions
// that read the trace are unchanged; assertions that reached into stub memory
// are stub-only by construction, and the honest fix is to read the value back
// through a port so the read lands in the trace.
const live = env === "production";
// Which ports stand behind the run: yours (./ports.mjs), or the hosted
// provider's (./ports.office-voice.mjs) when AIPATHWAY_PROVIDER names it.
// That second file is the production gate: the same checks, driven against us.
const portsModule = live
  ? provider.startsWith("office_voice.") ? "./ports.office-voice.mjs" : "./ports.mjs"
  : null;
const livePorts = portsModule ? (await import(portsModule)).ports : null;
// In production the checks a stub cannot pass run too, from liveScenarios.
const scenariosToRun = live
  ? [...scenarios, ...liveScenarios].map((s) => ({ ...s, world: () => new LiveWorld(livePorts, ${map}) }))
  : scenarios;
`
    : `
// No live port map is published for this standard, so there is no production
// run. Running the stub scenarios again under a production label would write a
// manifest that says "production" about a stub, so the run refuses instead.
if (env === "production") {
  console.error(
    "No production run for this standard yet: its live port map is not published, " +
      "so AIPATHWAY_ENV=production would only rerun the stub. Run node run.mjs on the stub. " +
      (std.with_us_next ?? ""),
  );
  process.exit(1);
}
const scenariosToRun = scenarios;
`;

  return `/**
 * Fetch the checks, run your build against them, print the result.
 *
 *   node run.mjs
 *${map ? `
 *   AIPATHWAY_ENV=production node run.mjs   # against your own systems
 *` : ""}
 * Nothing here needs editing. The files that do are build.mjs${map ? ", ports.mjs" : ""}
 * and scenarios.mjs.
 */
import { readFile, writeFile } from "node:fs/promises";
import { fetchChecks, runStandard } from "@aipathway/conformance";
${liveImports}import { build } from "./build.mjs";
import { scenarios${map ? ", liveScenarios" : ""} } from "./scenarios.mjs";

// .env beside this file, written by \`npx @aipathway/conformance connect\` and
// kept out of git. What is already in the environment wins.
try {
  for (const line of (await readFile(new URL("./.env", import.meta.url), "utf8")).split(/\\r?\\n/)) {
    const m = /^([A-Z_][A-Z0-9_]*)=(.*)$/.exec(line.trim());
    if (m) process.env[m[1]] ??= m[2].replace(/^"(.*)"$/, "$1");
  }
} catch {
  // No .env: fine on the stub, and the hosted ports file says what is missing.
}

const SLUG = ${lit(slug)};
const origin = process.env.AIPATHWAY_ORIGIN ?? "https://aipathway.com.au";
const env = process.env.AIPATHWAY_ENV === "production" ? "production" : "stub";

const std = await fetchChecks(SLUG, origin);

// Which provider the live step runs on. The stub by default; the hosted
// provider once you switch it, which is the moment the standard says you start
// paying. It is recorded in the manifest so a green run says what it ran on.
const provider =
  process.env.AIPATHWAY_PROVIDER ?? (env === "production" ? (std.provider?.production ?? "own_systems") : (std.provider?.stub ?? "stub"));
${liveBlock}
const envelope = await runStandard(std.checks, scenariosToRun, build, {
  standard: SLUG,
  spec: std.spec,
  // The edition of the standard this run asserts against, so a later run can
  // say the standard moved. Falls back to the envelope schema version only when
  // the site is older than the field.
  specVersion: std.version ?? std.envelope_version,
  environment: env,
});

const SYMBOL = {
  pass: "PASS",
  fail: "FAIL",
  shape_only: "SHAPE",
  with_us: "WITH US",
  evidence_required: "EVIDENCE",
};

let green = 0;
let red = 0;

for (const r of envelope.results) {
  const mark = SYMBOL[r.verdict] ?? r.verdict;
  console.log(\`\${String(r.n).padStart(2)}  \${mark.padEnd(9)} \${r.title}\`);
  if (r.verdict === "fail") {
    red += 1;
    console.log(\`    expected: \${r.expected}\`);
    console.log(\`    actual:   \${r.actual}\`);
  }
  if (r.verdict === "pass") green += 1;
}

const withUs = envelope.results.filter((r) => r.verdict === "with_us");
const evidence = envelope.results.filter((r) => r.verdict === "evidence_required");

console.log(\`\\n\${green} green, \${red} red, \${envelope.results.length} checked.\`);
console.log(\`Standard: \${std.source}  edition \${std.version ?? "(unversioned)"}\`);
console.log(\`Provider: \${provider}\`);

// A verdict without a next action is a verdict an agent will improvise on, and
// the improvisation that costs the most is standing up telephony. So each
// non-green class says what to do, in one line, from the standard's own data.
if (withUs.length > 0) {
  console.log(\`\\nwith_us (\${withUs.length}): \${std.with_us_next ?? "runs on the production provider. Do not build it."}\`);
}
if (evidence.length > 0) {
  console.log(\`\\nevidence_required (\${evidence.length}): not software. Ask the operator the measurement question each one names, attach the answer, do not write code for it.\`);
}

// THE MANIFEST. What ran, against which edition, on which provider, with what
// result per check. This is the artefact to hand over: to the office as the
// record of the build, to us with a failing check id for a fixed price, or to
// the audit instead of a PDF. envelope.json is the full trace beside it.
const manifest = {
  spec: std.spec,
  standard: SLUG,
  edition: std.version ?? null,
  source: std.source,
  ran_at: new Date().toISOString(),
  environment: env,
  provider,
  provider_block: std.provider ?? null,
  tally: { green, red, with_us: withUs.length, evidence_required: evidence.length, total: envelope.results.length },
  checks: envelope.results.map((r) => ({ id: r.checkId, n: r.n, title: r.title, verdict: r.verdict })),
  next: {
    ...(red > 0 ? { fail: "fix the named checks, or send the id for a fixed price" } : {}),
    ...(withUs.length > 0 ? { with_us: std.with_us_next ?? "runs on the production provider" } : {}),
    ...(evidence.length > 0 ? { evidence_required: "attach what proves each one; not a software check" } : {}),
  },
};
await writeFile("manifest.json", JSON.stringify(manifest, null, 2) + "\\n", "utf8");
await writeFile("envelope.json", JSON.stringify(envelope, null, 2) + "\\n", "utf8");
console.log("\\nWrote manifest.json and envelope.json.");

if (red > 0) {
  console.log(
    "\\nA red check is a fixture. It names one check and carries what went in " +
      "and what your build did, which is enough to get a fixed price for that " +
      "step without anybody reconstructing your business.",
  );
}

process.exitCode = red > 0 ? 1 : 0;
`;
}

export function packageJsonFile(slug: string, version: string): string {
  return `${JSON.stringify(
    {
      name: slug.replace(/-build-standard$|-standard$/, "") + "-conformance",
      private: true,
      type: "module",
      scripts: { test: "node run.mjs" },
      dependencies: { "@aipathway/conformance": `^${version}` },
    },
    null,
    2,
  )}\n`;
}

/**
 * The file a coding agent reads first.
 *
 * Named AGENTS.md because that is the convention assistants already look for,
 * and because the reader who ran `init` is very often about to paste this whole
 * folder at one. It says what to do in the order it has to happen, which is the
 * thing prose on a web page cannot do.
 */
export function agentsFile(std: StandardDoc, slug: string): string {
  const step = liveStepOf(std, slug);
  const map = liveMapFor(slug);
  const next = std.with_us_next ? comment(std.with_us_next) : "";
  const step5 =
    step === "hosted" && map
      ? `5. For the second run against the hosted provider, run
   \`npx @aipathway/conformance connect\`, give the person the link and the code
   it prints, and wait. It writes the key to \`.env\` and then tells you what the
   account still needs; anything that is a connection is a link for the person,
   not a thing you build. Then \`AIPATHWAY_ENV=production AIPATHWAY_PROVIDER=<provider> node run.mjs\`.`
      : step === "hosted"
        ? `5. There is no production run for this standard yet: its live port map is not
   published, so the stub run is the finished build. The live step itself runs on
   ${comment(std.provider?.product ?? "the hosted provider")}${std.provider?.insert ? ` (${comment(std.provider.insert)})` : ""}. ${next}`
        : `5. This standard has no hosted provider, and there is no production run for it
   yet: the stub run is the finished build. Do not run \`conformance connect\`; it
   gets a key for a provider this standard does not use. ${next}`;
  const cannotBuild =
    step === "hosted"
      ? `Some checks are \`with_us\`. They need the live provider, which carries what a
stub cannot hold: for a call, a phone number with AI disclosure, Do Not Call
Register washing and calling hours by state; for a write, the authenticated
write into the real ledger or job system, landed once with an id back. Do not
implement those, and do not stand up telephony. The standard names the
production provider for that step, and the run reports \`with_us\` rather than
failing the build for not having one.`
      : `Some checks are \`with_us\`. This standard has no hosted provider for them:
they need the business's real systems or a person, which a stub cannot hold,
and the run reports \`with_us\` rather than failing the build. ${next}`;
  const withUsRow =
    step === "hosted"
      ? "do what the run prints beside it: point the number, enable the insert, or send the check id. Never build it"
      : step === "scoped_build"
        ? "send the check id for a scoped build. Do not build it yourself"
        : "prove it by hand on the business's own systems and attach the evidence";
  return `# Build ${comment(std.standard)}

You are implementing a published build standard. The standard is the
specification; this folder is the harness that proves you met it.

Source: ${comment(std.source)}
Markdown: ${comment(std.markdown)}

## Do this in order

1. Read the standard at the Markdown URL above. It is the whole specification.
2. Implement \`build.mjs\`. It receives the ports and does the job.
${goldenFor(slug)
    ? `3. Do not edit \`scenarios.mjs\`. This standard publishes a golden suite
   (\`${goldenFor(slug)}\` in the package): invented books, every expected figure
   to the cent, and the assertions. Your build is the only file that is yours.`
    : `3. Fill in \`holds\` in \`scenarios.mjs\`, one per check. Each carries the
   check's own conformance statement, what to inject, and what to assert.`}
4. Run \`node run.mjs\`. Every check starts red. Go green.
${step5}

## Await every port call

Write \`await ports.writeJob(...)\`, never \`ports.writeJob(...)\`. A real
write is asynchronous and the stub's is not; awaiting a plain value yields the
value, so one build written this way runs against both. A build that does not
await works on the stub and then silently drops its writes against a real
system.

## Assert on the trace, not on stub memory

\`holds\` should read \`world.calls\`, the recorded port calls. Reaching into
stub-only state such as \`world.jobs\` makes the scenario stub-only: in
production that job lives in the operator's own system. To assert on it there,
read it back through a port, which puts the read in the trace where it belongs.

## The one rule

Everything the build does to the outside world goes through the ports it is
handed. Do not import a vendor SDK, open a socket, or reach for the network.
The runner owns the world the build writes into: a build that goes around the
ports leaves it empty, and the run reports that rather than passing.

## Verdicts, and what each one means

| verdict | meaning | what you do |
|---|---|---|
| \`pass\` | asserted green here | nothing |
| \`fail\` | asserted red here | fix the build, or the assertion |
| \`shape_only\` | shape holds on the stub, truth needs the live provider | re-runs when the provider flips |
| \`with_us\` | cannot be proved here at all | ${withUsRow} |
| \`evidence_required\` | not a software check | the operator does it, then attaches proof |

## What you cannot build, and should not try

${cannotBuild}

Getting every other check green is the finished job.

## If you run Spec Kit

\`specs/<standard>/spec.md\`, \`plan.md\` and \`tasks.md\` and
\`.specify/memory/constitution.md\` are here in the shape Specify expects.
spec.md points at the standard rather than copying it; tasks.md is one task per
check. \`/speckit-implement\` and \`node run.mjs\` converge on the same build.
Load the constitution first.

## The manifest

Every run writes \`manifest.json\`: spec, edition, provider, one verdict per
check, and the next action for anything not green. Hand that over. It is the
record of the build, and the thing to send with a failing check id for a fixed
price.

## When the standard moves

The run prints the edition it asserted against. If the site's edition is newer
than the one in your last manifest, rebuild from the standard; do not patch the
generated board. The spec is the source of truth and this folder is disposable.
`;
}

export function readmeFile(std: StandardDoc, slug: string): string {
  const tally = std.tally;
  const step = liveStepOf(std, slug);
  const map = liveMapFor(slug);
  const secondRun = map
    ? `The stub proves the shape. Once the ports in \`ports.mjs\` are wired to real
systems, the same checks run again and prove the write landed:

    AIPATHWAY_ENV=production node run.mjs
${std.provider?.production?.startsWith("office_voice.") ? `
\`ports.office-voice.mjs\` is the same run against the hosted provider. Get the
key without leaving the terminal:

    npx @aipathway/conformance connect

It prints a link and a code; the account owner opens the link, signs in, checks
the code and approves. The key lands in \`.env\` here (git-ignored; run.mjs reads
it) and the command then says what the account still needs, with the link the
owner opens to connect their job system or ledger. Then:

    AIPATHWAY_PROVIDER=<provider> AIPATHWAY_ENV=production node run.mjs

The write-back checks then prove the write landed in the real system through the hosted provider.
` : ""}`
    : `There is no second run for this standard yet. Its live port map is not
published, so this folder has no \`ports.mjs\`, and \`AIPATHWAY_ENV=production\`
is refused rather than rerunning the stub under a production label. The stub run
is the whole of what can be proved here.${step === "hosted" ? "" : `

This standard has no hosted provider, so \`conformance connect\` does not apply to it.`}${std.with_us_next ? `

${comment(std.with_us_next)}` : ""}
`;
  return `# ${comment(std.standard)}: conformance harness

Generated by \`npx @aipathway/conformance init ${slug}\`.

    npm install
    node run.mjs

Every check starts red. That is the point: going green is the work, and a green
run means something because a red one was possible.

## The three files

| file | whose | what |
|---|---|---|
| \`build.mjs\` | yours | the build. The only file that does the job |
| \`scenarios.mjs\` | yours | one \`holds\` per check. Generated with the check's own words |
| \`run.mjs\` | ours | fetches the checks, runs, prints. No edits needed |

## This standard

${tally.total} checks: ${tally.onStub} provable here on the stub, ${tally.productionOnly} only in
production, ${tally.partial} partial, ${tally.preconditions} preconditions needing evidence rather than code.

The checks are fetched at run time from ${comment(std.source)},
so a correction published there reaches you without a release here.

## The second run

${secondRun}
The checks that never go green on the stub report \`with_us\`.

## Handing this to a coding agent

\`AGENTS.md\` in this folder is written for one. Point your assistant at this
directory and it has the standard, the harness and the rule it has to obey.

${comment(std.licence)}
`;
}

/**
 * The file that connects the build to real systems.
 *
 * Written only for standards with a published live port map. Each method is
 * left unimplemented, so the first production run fails naming the exact port
 * that is not wired rather than falling back to a stub and reporting a green
 * that means nothing.
 */
export function portsFile(std: StandardDoc, slug: string): string {
  const map = liveMapFor(slug);
  if (!map) throw new Error(`${slug} has no published live port map`);

  return `/**
 * Your real systems, behind the same ports the stub offered.
 *
 * The stub proved the shape. This proves the write landed. Same checks, same
 * scenarios, same build: the only thing that changes is what is behind the
 * ports, which is the point.
 *
 *   AIPATHWAY_ENV=production node run.mjs
 *
 * EVERY METHOD MAY BE ASYNC. A real write is; the stub's was not. Builds await
 * every port call, which costs nothing against the stub and is what lets one
 * build run in both worlds.
 *
 * A method left out throws when the build calls it, naming the port. That is
 * deliberate. Falling back to the stub for the one system under test would
 * produce a green run that proves less than no run at all.
 *
 * What is NOT here, and will not be: the live number, AI disclosure, Do Not
 * Call washing, calling hours by state, and the record that survives a dispute.
 * Those checks report \`with_us\`. They are the step ${comment(std.standard)}
 * says not to hand-roll.
 */

/** @type {Partial<Record<keyof typeof import("@aipathway/conformance").${map}, Function>>} */
export const ports = {
  // Example. Delete it and wire your own.
  //${map === "QUOTE_PORT_MAP" ? `
  // async readPricebook() {
  //   const items = await xero.items();
  //   return items.map((i) => ({ catalogueId: i.Code, description: i.Name, rate: Math.round(i.SalesDetails.UnitPrice * 100) }));
  // },
  // async draftQuote({ jobId, lines }, intentId) {
  //   const q = await xero.createQuote({ Status: "DRAFT", Reference: \`job:\${jobId}\`, LineItems: lines.map((l) => ({ ItemCode: l.catalogueId })) });
  //   return q ? { id: q.QuoteID, jobId, lines, total: lines.reduce((s, l) => s + l.rate, 0), state: "draft", updates: 0 } : null;
  // },` : `
  // async writeJob(job, intentId) {
  //   const created = await serviceM8.createJob({
  //     phone: job.phone,
  //     address: job.address,
  //     type: job.type,
  //   });
  //   return { id: created.uuid, ...job, open: true, updates: 0 };
  // },`}
};
`;
}

/**
 * The ports, wired to the hosted provider over its MCP.
 *
 * THE PRODUCTION GATE. The stub proved the shape; ports.mjs proves the
 * builder's own systems; this proves the hosted insert: the same scenarios
 * drive the same build, and the write-back ports call AI Pathway over
 * Streamable HTTP with the workspace's key. The call ports (resolveAddress,
 * disclose, say, hear, notify, escalate, sendSms) are the live step itself: the insert does
 * them on a real call, not from a test harness, so here they throw with the
 * verdict the check will carry. What CAN be proved from a harness is the
 * write: one job, not two, in the real job system, through the real provider.
 */
export function officeVoicePortsFile(std: StandardDoc, slug: string): string {
  const map = liveMapFor(slug);
  if (!map) throw new Error(`${slug} has no published live port map`);
  const provider = std.provider?.production ?? "office_voice.front_desk";
  const body = map === "QUOTE_PORT_MAP" ? quotePortsBody(provider) : map === "INVOICE_PORT_MAP" ? invoicePortsBody(provider) : callPortsBody();
  return `/**
 * The ports, behind the hosted provider: ${comment(provider)}.
 *
 *   OFFICE_VOICE_API_KEY=ovk_live_... AIPATHWAY_ENV=production AIPATHWAY_PROVIDER=${comment(provider)} node run.mjs
 *
 * This is the second run against US rather than against your own systems.
 * ${comment(map === "QUOTE_PORT_MAP"
   ? "Every port calls the AI Pathway MCP: read_job, read_pricebook and draft_quote are the standard's own verbs, and escalate and notify are recorded as facts against the job so a parked quote leaves a trace. Nothing here names a rate: draft_quote takes catalogue ids and the system of record prices them."
   : map === "INVOICE_PORT_MAP"
     ? "Every port calls the AI Pathway MCP: read_job, read_pricebook and draft_invoice are the standard's own verbs. Nothing here names a rate: draft_invoice takes catalogue ids and the ledger prices them. The release and the send are a person's act in the ledger, so here they are recorded as facts against the job rather than performed, and nothing in this file can authorise or send an invoice."
     : "The write-back ports call the AI Pathway MCP (find_or_create_job, with the dedupe the standard requires); the call ports throw, because the live call is the step the standard says not to hand-roll and the insert performs it on a real line, not from here. Their checks report with_us.")}
 *
 * Env:
 *   OFFICE_VOICE_API_KEY     a key minted at /app/keys with contacts:read and contacts:write
 *   OFFICE_VOICE_MCP_URL     default https://office-voice.com/api/mcp
 *   OFFICE_VOICE_TENANT_ID   only when the key reaches several orgs${map === "INVOICE_PORT_MAP" ? `
 *   OFFICE_VOICE_JOB_ID      the complete job to invoice: its id in ServiceM8 or Simpro, or in your own build
 *   OFFICE_VOICE_JOB_INLINE  only when your build holds the job (no job system): JSON
 *                            {"status":"complete","customer":{"name":"…","email":"…"}}, sent inline to draft_invoice
 *   OFFICE_VOICE_JOB_LINES   JSON: [{"code":"CALL","qty":1,"kind":"callout"}, ...] the job's lines by catalogue code.
 *                            With a job system, read_job returns the lines and this is only the fallback
 *
 * The office's Xero must be connected with drafting on
 * (/api/integrations/xero/connect?tenant_id=…&quotes=1); the same scope covers
 * a draft invoice. Without it draft_invoice answers write_not_verified with
 * that URL, which is check 7 doing its job.` : ""}${map === "QUOTE_PORT_MAP" ? `
 *
 * The job has to exist. Xero has no jobs, so the job lives in AI Pathway
 * (find_or_create_job made it, or the office did) and your scenarios drive the
 * build with a real id: build(world.ports(), process.env.OFFICE_VOICE_JOB_ID).
 * The office's Xero must be connected with quote drafting on
 * (/api/integrations/xero/connect?tenant_id=…&quotes=1); without it draft_quote
 * answers write_not_verified with that URL, which is check 6 doing its job.` : ""}
 */

const MCP_URL = process.env.OFFICE_VOICE_MCP_URL ?? "https://office-voice.com/api/mcp";
const KEY = process.env.OFFICE_VOICE_API_KEY;
const TENANT = process.env.OFFICE_VOICE_TENANT_ID;

let rpcId = 0;
async function call(tool, args) {
  if (!KEY) throw new Error("OFFICE_VOICE_API_KEY is not set. Mint one at connect.aipathway.com.au/app/keys with contacts:read and contacts:write.");
  const res = await fetch(MCP_URL, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: \`Bearer \${KEY}\` },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: ++rpcId,
      method: "tools/call",
      params: { name: tool, arguments: { ...(TENANT ? { tenant_id: TENANT } : {}), ...args } },
    }),
  });
  if (!res.ok) throw new Error(\`\${tool}: HTTP \${res.status} from \${MCP_URL}\`);
  const body = await res.json();
  if (body.error) throw new Error(\`\${tool}: \${body.error.message}\`);
  const out = body.result?.structuredContent ?? JSON.parse(body.result?.content?.[0]?.text ?? "{}");
  if (body.result?.isError || out?.error) throw new Error(\`\${tool}: \${out?.error ?? "tool error"}\`);
  return out;
}

/** Remembered per run so updateJob, which only has the id, can name the caller. */
const jobs = new Map();

function withUs(port) {
  return () => {
    throw new Error(
      \`\${port}: performed by \${${JSON.stringify(provider)}} on the live call, not from this harness. This check reports with_us.\`,
    );
  };
}

/** @type {Partial<Record<keyof typeof import("@aipathway/conformance").${map}, Function>>} */
${map === "QUOTE_PORT_MAP" || map === "INVOICE_PORT_MAP" ? `export const ports = (() => {${body}
})();` : `export const ports = {${body}
};`}
`;
}

/** The call world behind the hosted provider: writes go out, the call itself is with us. */
function callPortsBody(): string {
  return `
  async findOpenJob(phone) {
    const r = await call("find_or_create_job", { find_only: true, caller_e164: phone });
    if (!r.found) return null;
    const known = jobs.get(r.job_external_id);
    return { id: r.job_external_id, phone, address: known?.address ?? "", type: known?.type ?? "unclassified", open: true, updates: known?.updates ?? 0 };
  },

  async writeJob(job, intentId) {
    const r = await call("find_or_create_job", {
      intent_id: intentId,
      caller_e164: job.phone,
      site_address: job.address,
      description: \`\${job.type} job from after-hours call\`,
      note: \`After-hours call: \${job.type}. Address given: \${job.address}.\`,
    });
    const created = { ...job, id: r.job_external_id, open: true, updates: r.outcome === "job_reused" ? 1 : 0 };
    if (r.outcome === "job_reused") created.duplicateOf = r.job_external_id;
    jobs.set(created.id, created);
    return created;
  },

  async updateJob(id, intentId) {
    const known = jobs.get(id);
    if (!known) throw new Error(\`updateJob: \${id} was not written in this run\`);
    const r = await call("find_or_create_job", {
      intent_id: intentId,
      caller_e164: known.phone,
      site_address: known.address,
      description: \`\${known.type} job from after-hours call\`,
      note: "Second call about the same job.",
    });
    known.updates += 1;
    known.duplicateOf = known.duplicateOf ?? r.job_external_id;
    return known;
  },

  resolveAddress: withUs("resolveAddress"),
  disclose: withUs("disclose"),
  say: withUs("say"),
  hear: withUs("hear"),
  notify: withUs("notify"),
  escalate: withUs("escalate"),
  sendSms: withUs("sendSms"),`;
}

/**
 * The invoice world behind the hosted provider. Every method is a real MCP
 * call except the two gates, which are a person's act in the ledger and are
 * recorded as facts so the trace shows them asked for rather than performed.
 * The rate never appears in a request: draft_invoice is sent catalogue ids and
 * the ledger prices them, which is the standard's check 3 in the strongest
 * form it can take.
 */
function invoicePortsBody(provider: string): string {
  return `
  // The one job under test, named by the runner. With ServiceM8 or Simpro
  // connected, read_job returns the job and its lines by catalogue code. With
  // no job system the build holds the job, so it comes from the environment and
  // goes to draft_invoice inline. OFFICE_VOICE_JOB_LINES is the fallback for a
  // job system whose lines read_job cannot read.
  const JOB_ID = process.env.OFFICE_VOICE_JOB_ID;
  const JOB_LINES = JSON.parse(process.env.OFFICE_VOICE_JOB_LINES ?? "[]");
  const INLINE = process.env.OFFICE_VOICE_JOB_INLINE ? JSON.parse(process.env.OFFICE_VOICE_JOB_INLINE) : null;
  const fromEnv = () => JOB_LINES.map((l) => ({ code: l.code, qty: l.qty ?? 1, kind: l.kind ?? "labour", description: l.description ?? l.code, ...(l.signedAcceptance ? { signedAcceptance: l.signedAcceptance } : {}) }));
  const cents = (n) => Math.round(Number(n) * 100);
  const byJob = new Map();
  const toInvoice = (r) => ({
    id: r.invoice_external_id,
    externalId: r.invoice_external_id,
    jobId: r.job_external_id,
    lines: (r.line_items ?? []).map((l) => ({ code: l.catalogue_id, qty: l.quantity ?? 1, rate: cents(l.unit_price ?? 0), kind: "labour" })),
    bookEdition: r.pricebook_read_at ?? null,
    ...(r.stage ? { stage: r.stage } : {}),
    status: r.outcome === "parked" ? "parked" : "draft",
    ...(r.park_reason ? { parkReason: r.park_reason } : {}),
    evidence: [],
    updates: r.outcome === "invoice_reused" ? 1 : 0,
  });

  return {
    async readJobs() {
      if (!JOB_ID) throw new Error("OFFICE_VOICE_JOB_ID is not set: name the complete job the run invoices.");
      if (INLINE) {
        return [{ id: JOB_ID, customerId: INLINE.customer?.email ?? INLINE.customer?.name ?? "unknown", status: INLINE.status ?? "complete", lines: fromEnv() }];
      }
      const r = await call("read_job", { job_external_id: JOB_ID });
      if (r.outcome !== "job_read") return [];
      const lines = r.lines_status === "read" && (r.lines ?? []).length
        ? r.lines.map((l) => ({ code: l.catalogue_id, qty: l.quantity, kind: "labour", description: l.description ?? l.catalogue_id ?? "" }))
        : fromEnv();
      return [{ id: r.job_external_id, customerId: r.customer_external_id ?? "unknown", status: "complete", lines, ...(r.contract_stage ? { contractStage: r.contract_stage } : {}) }];
    },

    async readInvoiceForJob(jobId) {
      return byJob.get(jobId) ?? null;
    },

    async readPricebook() {
      const r = await call("read_pricebook", {});
      if (r.outcome !== "priced") throw new Error(\`read_pricebook: \${r.outcome}: \${r.reason}\`);
      return { edition: r.read_at ?? "live", items: r.lines.map((l) => ({ code: l.catalogue_id, description: l.description, rate: cents(l.unit_price) })) };
    },

    async readReleaseRule() {
      // The release is a person's act in the ledger. No rule releases for them here.
      return null;
    },

    async writeInvoice(input) {
      const r = await call("draft_invoice", {
        job_external_id: input.jobId,
        line_items: input.lines.map((l) => ({ catalogue_id: l.code, quantity: l.qty })),
        ...(input.stage ? { stage: input.stage } : {}),
        ...(INLINE ? { job: INLINE } : {}),
      });
      // parked, not_supported and write_not_verified all mean no invoice exists
      // in the ledger. Null is the standard's "write not verified".
      if (r.outcome !== "invoice_drafted" && r.outcome !== "invoice_reused") return null;
      const invoice = toInvoice(r);
      byJob.set(input.jobId, invoice);
      return invoice;
    },

    async attachEvidence(invoiceId, ref) {
      await call("record_fact", { subject_kind: "job", subject_ref: JOB_ID ?? "unknown-job", key: "invoice.evidence", value: { invoiceId, ref }, confidence: "verified" });
    },

    async release(invoiceId, by) {
      // Recorded, never performed: a person releases in the ledger.
      await call("record_fact", { subject_kind: "job", subject_ref: JOB_ID ?? "unknown-job", key: "invoice.release_requested", value: { invoiceId, ...by, provider: ${JSON.stringify(provider)} }, confidence: "verified" });
    },

    async send(invoiceId) {
      // Recorded, never performed. Nothing in this file can send an invoice.
      await call("record_fact", { subject_kind: "job", subject_ref: JOB_ID ?? "unknown-job", key: "invoice.send_requested", value: { invoiceId }, confidence: "verified" });
    },

    async readRecord(jobId) {
      return { invoice: byJob.get(jobId) ?? null };
    },

    async escalate(reason, detail) {
      await call("record_fact", { subject_kind: "job", subject_ref: JOB_ID ?? "unknown-job", key: "invoice.parked", value: { reason, ...(detail ? { detail } : {}) }, confidence: "verified" });
    },
  };`;
}

/**
 * The quote world behind the hosted provider. Every method is a real MCP call.
 * The rate never appears in a request: draft_quote is sent catalogue ids and
 * the system of record prices them, which is the standard's check 2 in the
 * strongest form it can take.
 */
function quotePortsBody(provider: string): string {
  return `
  // Remembered per run so updateQuote, which only has the quote id, can name
  // the job, and so escalate, which has neither, can name the last job read.
  const byQuote = new Map();
  let lastJob = null;
  const cents = (n) => Math.round(Number(n) * 100);
  const toQuote = (r, lines) => ({
    id: r.quote_external_id,
    jobId: r.job_external_id,
    lines: (r.line_items ?? lines).map((l) => ({ catalogueId: l.catalogue_id ?? l.catalogueId, description: l.description, rate: cents(l.line_total ?? l.unit_price ?? l.rate / 100) })),
    total: cents(r.amount ?? 0),
    state: "draft",
    updates: r.outcome === "quote_reused" ? 1 : 0,
    ...(r.duplicate_of ? { duplicateOf: r.duplicate_of } : {}),
  });

  const toOptionsArg = (options) => options.map((o) => ({
    label: o.label,
    line_items: o.lines.map((l) => ({ catalogue_id: l.catalogueId, ...(l.description ? { description: l.description } : {}) })),
  }));
  // A reused set comes back with labels and ids only, so each option's lines
  // and total are the ones this run asked for.
  const toOptionsQuote = (r, asked) => ({
    id: r.quote_external_id,
    jobId: r.job_external_id,
    lines: [],
    total: 0,
    options: (r.options ?? []).map((o) => {
      const mine = asked.find((a) => a.label.toLowerCase() === o.label.toLowerCase());
      const lines = o.line_items
        ? o.line_items.map((l) => ({ catalogueId: l.catalogue_id, description: l.description, rate: cents(l.line_total ?? l.unit_price) }))
        : (mine?.lines ?? []);
      return { label: o.label, lines, total: o.amount != null ? cents(o.amount) : lines.reduce((t, l) => t + l.rate, 0) };
    }),
    state: "draft",
    updates: r.outcome === "quote_reused" ? 1 : 0,
    ...(r.duplicate_of ? { duplicateOf: Array.isArray(r.duplicate_of) ? r.duplicate_of[0] : r.duplicate_of } : {}),
  });

  return {
    async readJob(jobId) {
      const r = await call("read_job", { job_external_id: jobId });
      if (r.outcome !== "job_read") return null;
      lastJob = r.job_external_id;
      return {
        id: r.job_external_id,
        source: "call",
        wants: r.description ? [r.description] : [],
        ...(r.quote_external_id ? { quoteId: r.quote_external_id } : {}),
        // A job drafted as options names them, and the one a person marked
        // accepted. Nothing here marks a choice (check 14).
        ...(r.quote_options ? { quoteOptions: r.quote_options.map((o) => o.label) } : {}),
        ...(r.chosen_option ? { chosenOption: r.chosen_option } : {}),
      };
    },

    readTierMap() {
      // The tier map is the business's own (check 13). AI Pathway prices the
      // options it is sent and holds no tier map, so read it from your own sheet
      // or file and pass the result to draftQuote as options.
      throw new Error("readTierMap: AI Pathway holds no tier map; read it from your own build");
    },

    async readPricebook() {
      const r = await call("read_pricebook", {});
      // no_price_list and unavailable are both a park, and the reason says which.
      if (r.outcome !== "priced") throw new Error(\`read_pricebook: \${r.outcome}: \${r.reason}\`);
      return r.lines.map((l) => ({ catalogueId: l.catalogue_id, description: l.description, rate: cents(l.unit_price) }));
    },

    async draftQuote(input, intentId) {
      // Options (checks 11 to 14): AI Pathway writes one draft per option in
      // Xero, labelled job:<id> / <label>, and parks them priced for a person in
      // ServiceM8 and Simpro. The set is the job's one quote either way.
      if (input.options) {
        const r = await call("draft_quote", { job_external_id: input.jobId, options: toOptionsArg(input.options) });
        if (r.outcome !== "quote_drafted" && r.outcome !== "quote_reused") return null;
        const quote = toOptionsQuote(r, input.options);
        byQuote.set(quote.id, { jobId: input.jobId, lines: [], options: input.options, quote });
        return quote;
      }
      const r = await call("draft_quote", {
        job_external_id: input.jobId,
        line_items: input.lines.map((l) => ({ catalogue_id: l.catalogueId, ...(l.description ? { description: l.description } : {}) })),
      });
      // parked, not_supported and write_not_verified all mean no quote exists
      // in the system of record. Null is the standard's "write not verified".
      if (r.outcome !== "quote_drafted" && r.outcome !== "quote_reused") return null;
      const quote = toQuote(r, input.lines);
      byQuote.set(quote.id, { jobId: input.jobId, lines: input.lines, quote });
      return quote;
    },

    async updateQuote(quoteId, intentId) {
      const known = byQuote.get(quoteId);
      if (!known) throw new Error(\`updateQuote: \${quoteId} was not drafted in this run\`);
      const r = await call("draft_quote", {
        job_external_id: known.jobId,
        ...(known.options
          ? { options: toOptionsArg(known.options) }
          : { line_items: known.lines.map((l) => ({ catalogue_id: l.catalogueId, ...(l.description ? { description: l.description } : {}) })) }),
      });
      if (r.outcome !== "quote_drafted" && r.outcome !== "quote_reused") return null;
      known.quote.updates += 1;
      const dup = Array.isArray(r.duplicate_of) ? r.duplicate_of[0] : r.duplicate_of;
      known.quote.duplicateOf = known.quote.duplicateOf ?? dup ?? quoteId;
      return { ...known.quote };
    },

    async escalate(reason, detail) {
      // A parked quote is a real outcome, so it is recorded where the office
      // will read it: as a fact on the job.
      await call("record_fact", { subject_kind: "job", subject_ref: lastJob ?? "unknown-job", key: "quote.parked", value: { reason, ...(detail ? { detail } : {}) }, confidence: "verified" });
    },

    async notify(to, jobId, reason) {
      await call("record_fact", { subject_kind: "job", subject_ref: jobId, key: "quote.notify", value: { to, reason, provider: ${JSON.stringify(provider)} }, confidence: "verified" });
    },
  };`;
}

/**
 * The Spec Kit shape. A team running GitHub's Specify keeps one folder per
 * feature with spec.md (what and why), plan.md (how) and tasks.md (the work),
 * and a constitution in .specify/memory. These four files are that folder for
 * a standard, so `/speckit-implement` and `node run.mjs` converge on the same
 * scaffold. spec.md points at the standard rather than copying it: the
 * standard is the source and it moves; tasks.md is one task per check, which
 * is what scenarios.mjs already is in another shape.
 */
export function specKitSpecFile(std: StandardDoc): string {
  const runnable = std.checks.filter((c) => c.assertable !== "production");
  const live = std.checks.filter((c) => c.assertable === "production");
  return `# ${comment(std.spec)}: ${comment(std.standard)}

**Source of truth:** ${comment(std.source)} (edition ${std.version ?? "unversioned"})
**Markdown:** ${comment(std.markdown)}
**Checks as data:** ${comment(std.source)}/checks.json

This file points at the specification; it does not copy it. The standard is
published and versioned elsewhere, and when its edition moves this folder is
rebuilt from it, not patched. Read the Markdown before anything else.

## What and why

${comment(std.how_to_read ?? "")}

## Requirements, as the checks the build is held to

${runnable.map((c) => `- **${comment(c.id)}** ${comment(c.title)}. ${comment(c.statement)}`).join("\n")}

## Out of scope for the build, by design

${live.map((c) => `- **${comment(c.id)}** ${comment(c.title)}: ${productionOnlyLabel(std)}.`).join("\n") || "- none"}

${std.with_us_next ? `When a check is \`with_us\`: ${comment(std.with_us_next)}` : ""}
`;
}

export function specKitPlanFile(std: StandardDoc, slug: string): string {
  const roles = std.substrate?.requires ?? [];
  const step = liveStepOf(std, slug);
  const map = liveMapFor(slug);
  const provider = map
    ? `Stub first (\`node run.mjs\`), your own systems second (\`AIPATHWAY_ENV=production\`)${step === "hosted" ? `,
the hosted provider for the live step (\`AIPATHWAY_PROVIDER=<provider>\`)` : ""}.`
    : `Stub only (\`node run.mjs\`). No production run is offered for this standard yet:
its live port map is not published.${step === "hosted" ? "" : " It has no hosted provider."}${std.with_us_next ? ` ${comment(std.with_us_next)}` : ""}`;
  return `# Plan: ${comment(std.standard)}

The technical strategy is yours. The standard names roles, never vendors, so
this plan starts from what the repository already runs.

## Roles this standard needs

${roles.length ? roles.map((r) => `- **${comment(r.role)}** (${comment(r.label)}): ${comment(r.need)}${r.with_us ? " — the live step; never yours" : ""}`).join("\n") : "- read substrate.requires from checks.json"}

## Work out what already fills them

1. Fetch the substrate registry named in checks.json and match \`providers[].detect\` against this repository.
2. Union what matched. That is what you have.
3. Build the difference and nothing else.

## Surface

Start at tier 0: a scheduled email carrying the list. Build a page only when
somebody needs to look at the book mid-day.

## Provider

${provider}
Run \`npx @aipathway/conformance show ${slug}\` for the check list.
`;
}

export function specKitTasksFile(std: StandardDoc): string {
  const runnable = std.checks.filter((c) => c.assertable !== "production");
  return `# Tasks: ${comment(std.standard)}

One task per check, in the order the standard gives them. The order is the
claim. Each task is done when its scenario in scenarios.mjs holds and
\`node run.mjs\` prints PASS beside it. Nothing here is done by editing this file.

${runnable.map((c) => `- [ ] **${comment(c.id)}** ${comment(c.title)}\n  - inject: ${comment(c.stimulus)}\n  - assert: ${comment(c.assertion)}${c.stubLimit ? `\n  - on the stub: ${comment(c.stubLimit)}` : ""}`).join("\n")}

## Not tasks

${std.checks.filter((c) => c.assertable === "production").map((c) => `- ${comment(c.id)} ${comment(c.title)}: ${notTaskLabel(std)}`).join("\n") || "- none"}
`;
}

export function specKitConstitutionFile(std: StandardDoc): string {
  const b = std.boundary;
  return `# Constitution

Loaded before any work. These are not conservative defaults: they are the
points where an Australian business carries an obligation a machine cannot hold.

## Never

${b?.never.length ? b.never.map((n) => `- ${comment(n)}`).join("\n") : "- read the boundary section of the standard"}

## Stays with a person

${b?.stays_with_person.length ? b.stays_with_person.map((n) => `- ${comment(n)}`).join("\n") : "- read the boundary section of the standard"}

## Always

- Every port call is awaited and goes through the ports handed to the build.
- Assert on the recorded trace, never on stub memory.
- Do not mark the build finished; the pass test does that.
- If the standard's edition moves, rebuild from it.
`;
}

export interface ScaffoldFile {
  name: string;
  contents: string;
}

/** Every file `init` writes, as data. The CLI is the only part that touches disk. */
export function scaffold(
  std: StandardDoc,
  slug: string,
  version: string,
): ScaffoldFile[] {
  const files: ScaffoldFile[] = [
    { name: "package.json", contents: packageJsonFile(slug, version) },
    // The Spec Kit shape, beside the runnable one. Same standard, two doors.
    { name: `specs/${slug}/spec.md`, contents: specKitSpecFile(std) },
    { name: `specs/${slug}/plan.md`, contents: specKitPlanFile(std, slug) },
    { name: `specs/${slug}/tasks.md`, contents: specKitTasksFile(std) },
    { name: ".specify/memory/constitution.md", contents: specKitConstitutionFile(std) },
    { name: "run.mjs", contents: runFile(std, slug) },
    { name: "build.mjs", contents: buildFile(std, slug) },
    { name: "scenarios.mjs", contents: scenariosFile(std, slug) },
    { name: "AGENTS.md", contents: agentsFile(std, slug) },
    { name: "README.md", contents: readmeFile(std, slug) },
  ];

  // Only where a live port map is published. See LIVE_MAPS.
  if (liveMapFor(slug)) {
    files.splice(4, 0, { name: "ports.mjs", contents: portsFile(std, slug) });
    // The hosted provider's ports, only where the standard names one of ours.
    if (std.provider?.production?.startsWith("office_voice.")) {
      files.splice(5, 0, { name: "ports.office-voice.mjs", contents: officeVoicePortsFile(std, slug) });
    }
  }

  return files;
}
