// node tools/grok-bot/unpublish.cjs <work dir> <old-links.json> [--delete] [--limit N]
//
// Deletes old public templates after a republish. Grok Bot has no list of your
// templates: a template is only reachable from the bot that made it (Share,
// then View template details / Delete Template). Failed publish attempts leave
// several bots with the same name, so each one is matched by its template link,
// never by name alone.
//
// For each slug in <old-links.json> ({slug: old url}), with the new link from
// <work dir>/grok-links.json and the bot name from <work dir>/packs/<slug>.json:
// search the name, open every bot it finds, read its template link, and delete
// the template only when that link is the old one and differs from the new one.
// Without --delete it only reports. Results go to <work dir>/unpublish-log.json;
// slugs already deleted are skipped, so re-running resumes.
//
// The app freezes after 10 to 80 actions in one session. Use --limit 8 and
// restart the app between batches (see unpublish-all.sh).
const fs = require("fs");
const { execSync } = require("child_process");
const { connect, clipboard } = require("./lib.cjs");

const [dir, oldFile, ...rest] = process.argv.slice(2);
const DELETE = rest.includes("--delete");
const li = rest.indexOf("--limit");
const LIMIT = li >= 0 ? Number(rest[li + 1]) : Infinity;
const old = JSON.parse(fs.readFileSync(oldFile, "utf8"));
const neu = JSON.parse(fs.readFileSync(`${dir}/grok-links.json`, "utf8"));
const logFile = `${dir}/unpublish-log.json`;
const log = fs.existsSync(logFile) ? JSON.parse(fs.readFileSync(logFile, "utf8")) : {};
const save = () => fs.writeFileSync(logFile, JSON.stringify(log, null, 1));

const clearClip = () => execSync('powershell -NoProfile -Command "Set-Clipboard -Value x"');

/** Escape menus and dialogs; the Share menu is a role=menu with a backdrop, not a dialog. */
async function esc(page) {
  for (let k = 0; k < 4 && (await page.locator("[role=dialog]:visible, [role=menu]:visible, [data-component=menu-backdrop]").count()); k++) {
    await page.keyboard.press("Escape");
    await page.waitForTimeout(500);
  }
}

/** Search a bot name; returns the result items and which of them are bots with that exact name. */
async function search(page, name) {
  await esc(page);
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await page.waitForTimeout(1000);
  await page.keyboard.type(name);
  await page.waitForTimeout(2500);
  const items = page.locator("[role=dialog]:visible").last().locator("[role=option], button, a, [cmdk-item]");
  const bots = [];
  for (let i = 0, n = await items.count(); i < n; i++) {
    const lines = (await items.nth(i).innerText().catch(() => "")).trim().split("\n").map((s) => s.trim());
    if (lines[0] === name && lines[lines.length - 1] === "Bot") bots.push({ i, preview: lines[1] });
  }
  return { items, bots };
}

/** The open bot's template link, or null if it has no template. */
async function templateLink(page) {
  await page.getByRole("button", { name: "Share", exact: true }).click();
  await page.waitForTimeout(1200);
  const menu = await page.locator("[role=menu]:visible").last().innerText().catch(() => "");
  if (!/Delete Template/.test(menu)) { await esc(page); return null; }
  await page.getByText("View template details").click();
  await page.waitForTimeout(1500);
  clearClip();
  await page.locator("[role=dialog]:visible").last().getByRole("button", { name: "Copy link" }).click();
  await page.waitForTimeout(700);
  const link = clipboard();
  await esc(page);
  return link;
}

async function deleteTemplate(page) {
  await page.getByRole("button", { name: "Share", exact: true }).click();
  await page.waitForTimeout(1200);
  await page.locator("[role=menu]:visible").getByText("Delete Template").click();
  await page.waitForTimeout(1500);
  // "This deletes the template and turns off its public link. This can't be undone. Your Bot will be unchanged."
  const confirm = page.locator("[role=dialog]:visible, [role=alertdialog]:visible").last();
  await confirm.getByRole("button", { name: "Delete template" }).click();
  await page.waitForTimeout(3000);
}

(async () => {
  const { browser, page } = await connect();
  let done = 0;
  for (const [slug, oldUrl] of Object.entries(old)) {
    if (log[slug]?.status === "deleted") continue;
    if (done++ >= LIMIT) break;
    const newUrl = neu[slug];
    if (!newUrl || newUrl === oldUrl) { log[slug] = { status: "skip-no-new-link" }; save(); continue; }
    const name = JSON.parse(fs.readFileSync(`${dir}/packs/${slug}.json`, "utf8")).name;
    try {
      // Bots are matched by preview text, because opening one reorders the results.
      const previews = (await search(page, name)).bots.map((b) => b.preview);
      let deleted = 0, hasNew = false;
      for (const preview of previews) {
        const r = await search(page, name);
        const hit = r.bots.find((b) => b.preview === preview);
        if (!hit) continue;
        await r.items.nth(hit.i).click();
        await page.waitForTimeout(3000);
        await esc(page);
        const link = await templateLink(page);
        if (link === newUrl) hasNew = true;
        if (link === oldUrl && DELETE) { await deleteTemplate(page); deleted++; }
      }
      log[slug] = { status: deleted ? "deleted" : DELETE ? "old-not-found" : "checked", deleted, hasNew, bots: previews.length };
    } catch (e) {
      log[slug] = { status: "error", err: String(e.message || e).slice(0, 200) };
    }
    save();
    console.log(slug, JSON.stringify(log[slug]));
  }
  await browser.close().catch(() => {});
})().catch((e) => { console.error(e); process.exit(1); });
