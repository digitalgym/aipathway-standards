// node tools/bot-skills/build.mjs [repo root]
//
// Writes Bots for Business (the Bot Team until 2026-11-30) as one plugin,
// plugins/bot-team, one skill per listed bot. The same folder is a ChatGPT and
// Codex plugin (plugin.json, .codex-plugin/) and a Claude plugin
// (.claude-plugin/), so every assistant that takes skills gets the same bots
// (ChatGPT 2026-11-24, Claude 2026-12-08, Claude Duet 2026-12-11). The plugin id stays bot-team so
// workspaces that already imported it keep working.
//
// WHY A PLUGIN. ChatGPT has no public sharing. A Business or Enterprise admin
// imports this repo as a plugin marketplace (Admin Console > Plugins > Add >
// Import marketplace, help.openai.com 20001504). Claude Code adds the same repo
// with /plugin marketplace add. Both marketplace files (.agents/plugins/ and
// .claude-plugin/) are written by website_consulting's build-skills and list
// build-standards and bot-team; tools/plugins/check.test.mjs fails if they
// drift. Each bot keeps its directory name, so "Chase Desk" on the site is the
// chase-desk skill here.
//
// The instructions are the Grok Bot pack's, built by the same function
// (tools/grok-bot/instructions.mjs). Only the first-run connect steps differ:
// ChatGPT and Claude sign in to the AI Pathway connector, added once as a
// custom connector, so one skill file serves both.
//
// Regenerate after any mesh.json or standard change; CI checks it is current.
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { botPack, makeReader } from "../grok-bot/instructions.mjs";

const repo = process.argv[2] ?? ".";
const reader = makeReader(repo);
const registry = JSON.parse(reader.read("mesh/registry.json"));
const nodes = registry.nodes.filter((n) => n.status === "listed").map((n) => n.slug).sort();

const OUT = join(repo, "plugins", "bot-team");
rmSync(join(OUT, "skills"), { recursive: true, force: true });
mkdirSync(join(OUT, "skills"), { recursive: true });

/** A skill description is what the assistant reads to decide when to use it. */
function describe(pack) {
  const task = pack.node.office_task.replace(/\s+/g, " ").trim();
  const d = `${pack.pack.name}, a Bots for Business bot from AI Pathway. ${task} Use when the person asks for ${pack.pack.name} or when its scheduled task runs.`;
  return d.length > 1000 ? `${d.slice(0, 997).replace(/\s\S*$/, "")}...` : d;
}

/**
 * A chat assistant runs a skill as a scheduled task; it has no address of its
 * own to email and can't be called by a job system's webhook. So every bot
 * becomes a scheduled run, and an email bot reads the inbox through the
 * person's own email connected in the assistant, working what arrived since
 * the last run. Worded for ChatGPT and Claude alike.
 */
function schedule(name, node) {
  const ticks = node.consumes.some((x) => x.event === "schedule.tick");
  const email = node.consumes.some((x) => x.event === "email.received");
  const inbox = " Connect your email in ChatGPT or Claude and it works the emails that arrived since the last run.";
  // Claude Duet sets a recurring run from one plain sentence (tested 2026-12-11).
  const duet = (when) => ` In Claude Duet, say it in plain words: "Run the ${name} skill ${when}."`;
  // A bot with modes (mesh.json bot_setup, 2027-01-02) gets one task per mode.
  const modes = node.bot_setup?.modes?.filter((m) => /^(every|on|each)\b/i.test(m.when)) ?? [];
  if (modes.length) return `Set up one scheduled task in ChatGPT or Claude per mode: ${modes.map((m) => `${m.name}, ${m.when}`).join("; ")}. The first run asks the questions, checks the connections and does a dry run before any of them.${email ? inbox : ""}${duet(modes[0].when)}`;
  if (ticks) return `Set up a scheduled task in ChatGPT or Claude that runs the ${name} skill every weekday at 7:00 AM.${email ? inbox : ""}${duet("every weekday at 7am")}`;
  if (email) return `Set up a scheduled task in ChatGPT or Claude that runs the ${name} skill, for example every hour.${inbox}${duet("every hour")}`;
  return `Your job system can't wake a chat assistant, so set up a scheduled task in ChatGPT or Claude that runs the ${name} skill instead, for example every weekday at 7:00 AM, and it works whatever is waiting.${duet("every weekday at 7am")}`;
}

const yaml = (s) => JSON.stringify(s); // a JSON string is a valid YAML scalar

for (const slug of nodes) {
  const built = botPack(reader, slug, "skills");
  const { pack, node } = built;
  const runs = schedule(pack.name, node);
  const credit = node.port_of?.credited
    ? `Based on ${node.port_of.original_name} by ${node.port_of.original_author}. Rebuilt and maintained by ${node.maintainer.name}.`
    : `Maintained by ${node.maintainer.name}.`;
  const md = [
    `---`,
    `name: ${slug}`,
    `description: ${yaml(describe(built))}`,
    `license: CC-BY-4.0`,
    `---`,
    ``,
    `# ${pack.name}`,
    ``,
    pack.instructions,
    ``,
    `## When it runs`,
    ``,
    runs,
    ``,
    `## About this bot`,
    ``,
    `${credit} Listed in Bots for Business: https://aipathway.com.au/explore-ai/mesh-directory. Set-up help for ChatGPT: https://aipathway.com.au/explore-ai/bot-team-in-chatgpt?bot=${slug}. For Claude Duet: https://aipathway.com.au/explore-ai/business-bots-claude-duet?bot=${slug}`,
    ``,
  ].join("\n");
  mkdirSync(join(OUT, "skills", slug), { recursive: true });
  writeFileSync(join(OUT, "skills", slug, "SKILL.md"), md, "utf8");
}

// The version follows the registry date so a sync shows a change only when the
// directory changed.
const stamp = (registry.updated ?? registry.generated ?? new Date().toISOString()).slice(0, 10);
const version = stamp.split("-").map(Number).join(".");
const description = `Bots for Business from AI Pathway: ${nodes.length} office bots for trade, property and accounting work that pass the job along by its id, so nobody retypes it. Each bot is one skill. Connect your systems with the AI Pathway connector.`;
const iface = {
  displayName: "Bots for Business by AI Pathway",
  shortDescription: "Office bots that hand the job along: quotes, invoices, debtor chasing and more",
  category: "Productivity",
  defaultPrompt: ["Run Chase Desk on our Xero debtors.", "Which bot drafts quotes from our price list?"],
};
const portable = {
  $schema: "https://agent-plugins.org/schemas/1.0.0/plugin.schema.json",
  name: "bot-team",
  version,
  description,
  author: { name: "AI Pathway", url: "https://aipathway.com.au" },
  homepage: "https://aipathway.com.au/explore-ai/mesh-directory",
  repository: "https://github.com/digitalgym/aipathway-standards",
  license: "CC-BY-4.0",
  keywords: ["bots", "office", "xero", "servicem8", "simpro", "hand-off"],
  extensions: { "com.openai": { interface: iface } },
};
const { $schema, extensions, ...rest } = portable;
const codex = { ...rest, skills: "./skills/", interface: { ...iface, developerName: "AI Pathway" } };
// Claude reads .claude-plugin/plugin.json and finds the skills/ folder itself.
const claude = rest;
const json = (o) => `${JSON.stringify(o, null, 2)}\n`;
writeFileSync(join(OUT, "plugin.json"), json(portable), "utf8");
mkdirSync(join(OUT, ".codex-plugin"), { recursive: true });
writeFileSync(join(OUT, ".codex-plugin", "plugin.json"), json(codex), "utf8");
mkdirSync(join(OUT, ".claude-plugin"), { recursive: true });
writeFileSync(join(OUT, ".claude-plugin", "plugin.json"), json(claude), "utf8");
writeFileSync(
  join(OUT, "README.md"),
  `# Bots for Business by AI Pathway (ChatGPT, Codex and Claude plugin)

Generated by \`node tools/bot-skills/build.mjs\` from \`mesh/registry.json\` and each
node's \`mesh.json\`. Do not edit by hand.

${nodes.length} skills, one per bot in [Bots for Business](https://aipathway.com.au/explore-ai/mesh-directory).
Each skill is the bot's written recipe: its one job, when it runs, what it must
never do and what it leaves to a person. The instructions match the bot's Grok
Bot template; only the first-run connect steps differ, because ChatGPT and
Claude sign in to the AI Pathway connector instead of taking a key.

ChatGPT Business or Enterprise: a workspace admin imports this repository once
(Admin Console, Plugins, Add, Import marketplace, paste
\`https://github.com/digitalgym/aipathway-standards\`, leave Path empty), then makes
\`bot-team\` available. Set-up help: https://aipathway.com.au/explore-ai/bot-team-in-chatgpt

Claude (web and desktop): Customize, Plugins, Add, Add marketplace, Add from a
repository, enter \`digitalgym/aipathway-standards\`, then install \`bot-team\`.
Add the connector in Customize, Connectors, Add, Add custom connector (on Team
or Enterprise an owner adds it once in Organization settings, Connectors).
Scheduled runs are Claude's Scheduled tasks.

Claude Duet uses the same plugin and connector, nothing to add inside Duet.
Name the bot and the time in one sentence: "Run the Chase List skill every
weekday at 7am." Set-up help: https://aipathway.com.au/explore-ai/business-bots-claude-duet

Claude Code:

\`\`\`
/plugin marketplace add digitalgym/aipathway-standards
/plugin install bot-team@aipathway-standards
\`\`\`

Then add the AI Pathway connector, \`https://connect.aipathway.com.au/api/mcp\`, as a
custom connector and sign in.
`,
  "utf8",
);
console.log(`bot-team ${version}: ${nodes.length} skills`);
