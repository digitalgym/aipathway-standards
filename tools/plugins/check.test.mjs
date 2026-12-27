// node --test tools/plugins/check.test.mjs
//
// Every AI tool gets the same bots, standards and connector (2026-12-08).
// Before this, each tool was added on its own day: ChatGPT got all 180 bots
// while the Claude marketplace had only the standards, and nothing noticed.
// This test reads tools/plugins/platforms.json, the one list of tools, and
// fails when a marketplace file, a plugin folder or the registry disagrees
// with it. A tool that can't take something lists it under gaps, by name.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(import.meta.dirname, "..", "..");
const read = (p) => readFileSync(join(ROOT, p), "utf8");
const json = (p) => JSON.parse(read(p));
const dirs = (p) => readdirSync(join(ROOT, p), { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort();

const { tools, connector } = json("tools/plugins/platforms.json");
const listed = json("mesh/registry.json").nodes.filter((n) => n.status === "listed").map((n) => n.slug).sort();
const standards = dirs("skills");
const botSkills = dirs("plugins/bot-team/skills");

test("every tool names bots, standards and connector, or declares the gap", () => {
  for (const [name, t] of Object.entries(tools)) {
    for (const part of ["bots", "standards", "connector"]) {
      assert.ok(t[part] || t.gaps?.[part], `${name}: ${part} is neither provided nor declared as a gap`);
    }
  }
});

test("bot-team holds one skill per listed bot", () => {
  assert.deepEqual(botSkills, listed);
});

test("bot-team is a ChatGPT, Codex and Claude plugin", () => {
  for (const f of ["plugin.json", ".codex-plugin/plugin.json", ".claude-plugin/plugin.json"]) {
    assert.equal(json(`plugins/bot-team/${f}`).name, "bot-team", f);
  }
});

test("ChatGPT and Codex marketplace lists bot-team and build-standards", () => {
  const m = json(".agents/plugins/marketplace.json");
  const byName = Object.fromEntries(m.plugins.map((p) => [p.name, p]));
  assert.equal(byName["bot-team"]?.source?.path, "./plugins/bot-team");
  assert.equal(byName["build-standards"]?.source?.path, "./");
});

test("Claude marketplace lists bot-team and covers every standard", () => {
  const m = json(".claude-plugin/marketplace.json");
  const byName = Object.fromEntries(m.plugins.map((p) => [p.name, p]));
  assert.equal(byName["bot-team"]?.source, "./plugins/bot-team");
  const covered = m.plugins
    .filter((p) => p.source === "./")
    .flatMap((p) => p.skills ?? [])
    .map((s) => s.replace("./skills/", ""))
    .sort();
  assert.deepEqual(covered, standards, "a folder in skills/ is in no Claude plugin, or a listed one is missing");
  for (const s of covered) assert.ok(existsSync(join(ROOT, "skills", s, "SKILL.md")), s);
});

test("both marketplaces offer the same plugins", () => {
  // OpenAI has no per-plugin skill list, so build-standards there is the whole
  // skills/ folder, owner checks included. Claude splits those out as
  // owner-checks. Same content, so compare with that folded in.
  const claude = json(".claude-plugin/marketplace.json").plugins.map((p) => (p.name === "owner-checks" ? "build-standards" : p.name));
  const openai = json(".agents/plugins/marketplace.json").plugins.map((p) => p.name);
  assert.deepEqual([...new Set(claude)].sort(), [...new Set(openai)].sort());
});

test("every bot skill names the connector for ChatGPT and Claude", () => {
  const missing = botSkills.filter((s) => {
    const md = read(`plugins/bot-team/skills/${s}/SKILL.md`);
    return md.includes("MCP server called AI Pathway") && !(md.includes(connector) && md.includes("In Claude"));
  });
  assert.deepEqual(missing, []);
});

test("every listed bot has a Grok Bot link, or is a declared gap", () => {
  const gaps = Object.keys(tools["grok-bot"].gaps ?? {});
  const nodes = json("mesh/registry.json").nodes.filter((n) => n.status === "listed");
  const missing = nodes.filter((n) => !n.links?.bot).map((n) => n.slug).filter((s) => !gaps.includes(s));
  assert.deepEqual(missing, [], "add the Grok Bot link, or declare the gap in platforms.json");
  const stale = gaps.filter((s) => nodes.find((n) => n.slug === s)?.links?.bot);
  assert.deepEqual(stale, [], "these now have a Grok Bot link: remove them from the gaps");
});

test("the Cursor and Copilot standards files exist", () => {
  assert.ok(existsSync(join(ROOT, ".cursor/rules/aipathway-standards.mdc")));
  assert.ok(existsSync(join(ROOT, ".github/copilot-instructions.md")));
});
