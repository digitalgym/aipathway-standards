/**
 * The scenarios must catch a build that does nothing and builds that break
 * one rule each. Run: node mutants.mjs. Exits 1 if any mutant survives a
 * check it should fail.
 */
import { fetchChecks, runStandard } from "@aipathway/conformance";
import { build } from "./build.mjs";
import { scenarios } from "./scenarios.mjs";

const wrap = (patch) => (ports) => build({ ...ports, ...patch(ports) });

const ALL = scenarios.map((s) => s.checkId);
const mutants = [
  { name: "do-nothing", build: async () => {}, mustFail: ALL },
  {
    name: "trusts the contact id without reading it",
    build: wrap(() => ({ readContact: async (system, id) => ({ system, id, name: id, abn: "", email: "", status: "ACTIVE" }) })),
    mustFail: ["names-its-record"],
  },
  {
    name: "makes a new type from the label",
    build: wrap((p) => ({ writeFix: (w) => p.writeFix(w.op === "create" && w.fix.arrived_as ? { ...w, fix: { ...w.fix, type: w.fix.arrived_as[0] } } : w) })),
    mustFail: ["type-from-the-closed-list"],
  },
  {
    name: "takes the raiser as owner, due in a week",
    build: wrap((p) => ({
      writeFix: (w) =>
        p.writeFix(
          w.op === "create"
            ? { ...w, fix: { ...w.fix, owner: w.fix.raised_by.standard, due_at: new Date(new Date(w.fix.raised_at).getTime() + 7 * 864e5).toISOString() } }
            : w,
        ),
    })),
    mustFail: ["owner-and-clock-from-routing"],
  },
  {
    name: "never looks for an open item first",
    build: wrap((p) => ({ listFixes: (f) => (f.external_id ? Promise.resolve([]) : p.listFixes(f)) })),
    mustFail: ["one-item-per-record-and-type"],
  },
  {
    name: "resets the clock on a repeat raise",
    build: wrap((p) => ({
      writeFix: async (w) => {
        if (w.op === "update" && w.fields.raise_count) {
          const due = new Date(p.now().getTime() + 72 * 3_600_000).toISOString();
          return p.writeFix({ ...w, fields: { ...w.fields, due_at: due } });
        }
        return p.writeFix(w);
      },
    })),
    mustFail: ["one-item-per-record-and-type"],
  },
  {
    name: "closes what cleared upstream",
    build: wrap((p) => ({
      writeFix: (w) =>
        p.writeFix(w.op === "update" && w.fields.resolved_upstream ? { ...w, fields: { ...w.fields, status: "closed", closed: { by: "contact-tidy", outcome: "cleared" } } } : w),
    })),
    mustFail: ["nothing-auto-closes"],
  },
  {
    name: "drops the chase stop",
    build: wrap((p) => ({
      writeFix: (w) => p.writeFix(w.op === "create" ? { ...w, fix: { ...w.fix, stop_chase: null } } : w),
    })),
    mustFail: ["disputes-stay-with-a-person"],
  },
  {
    name: "nudges a dispute to the escalation row",
    build: wrap((p) => ({ nudge: (to, id, text) => p.nudge(to === "Dana" ? "Sam" : to, id, text) })),
    mustFail: ["disputes-stay-with-a-person"],
  },
  {
    name: "proposes fixes on a disputed contact",
    build: wrap((p) => ({
      listFixes: async (f) => (f.status === "open" && f.external_id === undefined && f.type === undefined ? (await p.listFixes(f)).map((t) => ({ ...t, stop_chase: null })) : p.listFixes(f)),
    })),
    mustFail: ["disputes-stay-with-a-person"],
  },
  {
    name: "nudges every run",
    build: wrap((p) => ({ writeFix: (w) => p.writeFix(w.op === "update" && w.fields.escalated_at ? { ...w, fields: {} } : w) })),
    mustFail: ["overdue-escalates-once"],
  },
  {
    name: "nudges before it is due",
    build: wrap((p) => ({ now: () => new Date(p.now().getTime() + 6 * 3_600_000) })),
    mustFail: ["overdue-escalates-once"],
  },
  {
    name: "stays quiet when nothing is open",
    build: wrap((p) => ({ publishList: (l) => (l.none ? Promise.resolve({ id: null }) : p.publishList(l)) })),
    mustFail: ["daily-summary-even-when-empty"],
  },
  {
    name: "publishes every run",
    build: wrap(() => ({ readList: async () => null })),
    mustFail: ["daily-summary-even-when-empty"],
  },
];

const std = await fetchChecks("exception-desk-build-standard", process.env.AIPATHWAY_ORIGIN ?? "https://aipathway.com.au");
let survived = 0;
for (const m of mutants) {
  const env = await runStandard(std.checks, scenarios, m.build, { standard: "exception-desk-build-standard", spec: std.spec, specVersion: std.version, environment: "stub" });
  const v = Object.fromEntries(env.results.map((r) => [r.checkId, r.verdict]));
  const missed = m.mustFail.filter((id) => v[id] !== "fail");
  if (missed.length) survived += 1;
  console.log(`${missed.length ? "SURVIVED" : "caught  "}  ${m.name}${missed.length ? `  (not red: ${missed.join(", ")})` : ""}`);
}
console.log(survived ? `\n${survived} mutant(s) survived.` : "\nEvery mutant caught.");
process.exitCode = survived ? 1 : 0;
