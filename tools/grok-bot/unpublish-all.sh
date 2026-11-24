#!/usr/bin/env bash
# bash tools/grok-bot/unpublish-all.sh <work dir> <old-links.json>
# Runs unpublish.cjs in batches of 8, restarting the app before each batch,
# because the app freezes after 10 to 80 actions. Stops when no slug is left
# with an error or still to do. On Windows pass paths as C:/..., not /c/...
set -u
DIR="$1"; OLD="$2"; HERE="$(cd "$(dirname "$0")" && pwd)"
for pass in $(seq 1 30); do
  left=$(node -e '
    const old = require(process.argv[1]), fs = require("fs"), f = process.argv[2] + "/unpublish-log.json";
    const log = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, "utf8")) : {};
    console.log(Object.keys(old).filter((s) => !log[s] || log[s].status === "error").length);' "$OLD" "$DIR")
  echo "pass $pass, $left left"
  [ "$left" = 0 ] && break
  powershell -ExecutionPolicy Bypass -File "$HERE/start.ps1"
  node "$HERE/unpublish.cjs" "$DIR" "$OLD" --delete --limit 8
done
powershell -ExecutionPolicy Bypass -File "$HERE/start.ps1" -Normal
