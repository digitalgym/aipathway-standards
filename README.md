# AI Pathway build standards, as Agent Skills

Open specifications for the back-office workflows that leak money in small
businesses, packaged so an AI coding agent can install one and build to it.

Free to implement under [CC BY 4.0](LICENSE), commercially included. The only
thing asked in return is the citation, because a workflow built to a shared
standard can be audited, handed over, and trusted by whoever holds the seat
next.

## Install

```
/plugin marketplace add digitalgym/aipathway-standards
/plugin install build-standards@aipathway-standards
/plugin install bot-team@aipathway-standards
```

`build-standards` is the standards. `bot-team` is Bots for Business: one skill
per bot, each a written recipe for one office job. Every tool gets both: see
`tools/plugins/platforms.json` for what each AI tool gets and in what form.

Or copy any `skills/<name>/` folder into `.claude/skills/` in your own project.

On ChatGPT or Codex, the same skills install as an OpenAI plugin:

```
codex plugin marketplace add digitalgym/aipathway-standards
codex plugin add build-standards@aipathway-standards
codex plugin add bot-team@aipathway-standards
```

On ChatGPT Business or Enterprise, a workspace admin imports them once for
everyone: Admin Console, Plugins, Add, Import marketplace, then paste
`https://github.com/digitalgym/aipathway-standards` and leave Path empty.
Then make `build-standards` and `bot-team` available to your people. To let the bots read
and write your systems, add the AI Pathway connector as well: Plugins, +, Add
custom MCP server. Set-up help: https://aipathway.com.au/explore-ai/bot-team-in-chatgpt

Not on Claude? The same rules are in `AGENTS.md` (Codex, Copilot CLI and
anything that reads the convention), `.cursor/rules/aipathway-standards.mdc`
(Cursor) and `.github/copilot-instructions.md` (GitHub Copilot). All three
are generated from the same list as the skills, so they say the same thing.

## Running the checks

Every standard also publishes its checks as data, and
[`packages/conformance`](packages/conformance) is the harness that runs them:

```
npx @aipathway/conformance init booked-after-hours-build-standard
cd booked-after-hours-build-standard && npm install && node run.mjs
npx @aipathway/conformance connect     # a key for the hosted step; the owner approves in a browser
```

It ships a recording stub and a runner, so a build can be driven through the
ports and asserted without a live phone number. The checks are **not** bundled
into the package: the CLI fetches them from https://aipathway.com.au, so a standard
corrected on Tuesday needs no release and nobody can be conformant against a
stale copy. The package is the harness; the site is the standard.

## The Mesh Directory

[`mesh/`](mesh) is a directory of Grok Bots, and agents like them, ported to
these standards so they work as one team: one id from the system of record on
every hop, each hop woken by a named event, an open exception stopping the
chain. A bot is listed by pull request with a green conformance run, and every
port credits the bot it came from. See [`mesh/README.md`](mesh/README.md) and
https://aipathway.com.au/explore-ai/mesh-directory.

[`tools/grok-bot/`](tools/grok-bot) holds the scripts that set up, publish and
test the directory's Grok Bots by driving the Grok Bot desktop app.

## The standards

| Spec | Skill | What it builds |
|---|---|---|
| `AIP-BS-DATABASE-REACTIVATION` | [`database-reactivation`](skills/database-reactivation/SKILL.md) | Database Reactivation Build Standard |
| `AIP-BS-PRICE-ONE-PAGER` | [`price-one-pager`](skills/price-one-pager/SKILL.md) | Price One Pager Build Standard |
| `AIP-BS-REVIEW-REQUEST` | [`review-request`](skills/review-request/SKILL.md) | Review Request Build Standard |
| `AIP-BS-NEXT-SERVICE` | [`next-service`](skills/next-service/SKILL.md) | Next Service Build Standard |
| `AIP-BS-FAULT-TRIAGE` | [`fault-triage`](skills/fault-triage/SKILL.md) | Fault Triage Build Standard |
| `AIP-BS-PROGRESS-CLAIM-DRAFT` | [`progress-claim-draft`](skills/progress-claim-draft/SKILL.md) | Progress Claim Draft Build Standard |
| `AIP-BS-DOCUMENT-FILING` | [`document-filing`](skills/document-filing/SKILL.md) | Document Filing Build Standard |
| `AIP-BS-REMITTANCE-SPLIT` | [`remittance-split`](skills/remittance-split/SKILL.md) | Remittance Split Build Standard |
| `AIP-BS-UNCODED-QUERY` | [`uncoded-query`](skills/uncoded-query/SKILL.md) | Uncoded Query Build Standard |
| `AIP-BS-OPEN-HOME-FEEDBACK` | [`open-home-feedback`](skills/open-home-feedback/SKILL.md) | Open Home Feedback Build Standard |
| `AIP-BS-JOB-BRIEF` | [`job-brief`](skills/job-brief/SKILL.md) | Job Brief Build Standard |
| `AIP-BS-DISPATCH-BOARD` | [`dispatch-board`](skills/dispatch-board/SKILL.md) | Dispatch Board Build Standard |
| `AIP-BS-INBOX-TRIAGE` | [`inbox-triage`](skills/inbox-triage/SKILL.md) | Inbox Triage Build Standard |
| `AIP-BS-FOLLOW-UP` | [`follow-up`](skills/follow-up/SKILL.md) | Follow Up Build Standard |
| `AIP-BS-CASH-SEAM` | [`cash-seam`](skills/cash-seam/SKILL.md) | Cash Seam Build Standard |
| `AIP-BS-CLIENT-DESK` | [`client-desk`](skills/client-desk/SKILL.md) | Client Desk Build Standard |
| `AIP-BS-VIRTUAL-ADMIN` | [`virtual-admin`](skills/virtual-admin/SKILL.md) | Virtual Admin Build Standard |
| `AIP-BS-CLIENT-MEMORY` | [`client-memory`](skills/client-memory/SKILL.md) | Client Memory Build Standard |
| `AIP-BS-JOB-CLOSE` | [`job-close`](skills/job-close/SKILL.md) | Job Close Build Standard |
| `AIP-BS-EXCEPTION-DESK` | [`exception-desk`](skills/exception-desk/SKILL.md) | Exception Desk Build Standard |
| `AIP-BS-PARTS-READY` | [`parts-ready`](skills/parts-ready/SKILL.md) | Parts Ready Build Standard |
| `AIP-BS-SIMPRO-CLAUDE-CONNECTOR` | [`simpro-claude-connector`](skills/simpro-claude-connector/SKILL.md) | Simpro Claude Connector Build Standard |
| `AIP-BS-BAS-READY-CHECK` | [`bas-ready-check`](skills/bas-ready-check/SKILL.md) | Bas Ready Check Build Standard |
| `AIP-BS-TAKEAWAY-ORDERS` | [`takeaway-orders`](skills/takeaway-orders/SKILL.md) | Takeaway Orders Build Standard |
| `AIP-BS-CUSTOMER-LINK` | [`customer-link`](skills/customer-link/SKILL.md) | Customer Link Build Standard |
| `AIP-BS-RULES-AND-HOLDS` | [`rules-and-holds`](skills/rules-and-holds/SKILL.md) | Rules And Holds Build Standard |
| `AIP-BS-HAND-OFF` | [`hand-off`](skills/hand-off/SKILL.md) | Hand Off Build Standard |
| `AIP-BS-CLAIMS-OUT` | [`claims-out`](skills/claims-out/SKILL.md) | Claims Out Build Standard |
| `AIP-BS-DUPLICATE-BILL-HOLD` | [`duplicate-bill-hold`](skills/duplicate-bill-hold/SKILL.md) | Duplicate Bill Hold Build Standard |
| `AIP-BS-LEDGER-ENTRY` | [`ledger-entry`](skills/ledger-entry/SKILL.md) | Ledger Entry Build Standard |
| `AIP-BS-LEDGER-CORE` | [`ledger-core`](skills/ledger-core/SKILL.md) | Ledger Core Build Standard |
| `AIP-BS-LEDGER-WRITE-PREVIEW` | [`ledger-write-preview`](skills/ledger-write-preview/SKILL.md) | Ledger Write Preview Build Standard |
| `AIP-BS-MONTH-END-CLOSE` | [`month-end-close`](skills/month-end-close/SKILL.md) | Month End Close Build Standard |
| `AIP-BS-JUST-SOLD-PACK` | [`just-sold-pack`](skills/just-sold-pack/SKILL.md) | Just Sold Pack Build Standard |
| `AIP-BS-TWO-RECORDS` | [`two-records`](skills/two-records/SKILL.md) | Two Records Build Standard |
| `AIP-BS-TIMESHEET-CHECK` | [`timesheet-check`](skills/timesheet-check/SKILL.md) | Timesheet Check Build Standard |
| `AIP-BS-MATERIAL-ORDER` | [`material-order`](skills/material-order/SKILL.md) | Material Order Build Standard |
| `AIP-BS-RECURRING-REPORT` | [`recurring-report`](skills/recurring-report/SKILL.md) | Recurring Report Build Standard |
| `AIP-BS-DEBTOR-CHASING` | [`debtor-chasing`](skills/debtor-chasing/SKILL.md) | Debtor Chasing Build Standard |
| `AIP-BS-BOOKED-AFTER-HOURS` | [`booked-after-hours`](skills/booked-after-hours/SKILL.md) | Booked After Hours Build Standard |
| `AIP-BS-QUOTE-OUT` | [`quote-out`](skills/quote-out/SKILL.md) | Quote Out Build Standard |
| `AIP-BS-RENT-ARREARS` | [`rent-arrears`](skills/rent-arrears/SKILL.md) | Rent Arrears Build Standard |
| `AIP-BS-FIRE-SERVICE-PACK-STANDARD` | [`fire-service-pack-standard`](skills/fire-service-pack-standard/SKILL.md) | Fire Service Pack Standard |
| `AIP-BS-ADVICE-FILE` | [`advice-file`](skills/advice-file/SKILL.md) | Advice File Build Standard |
| `AIP-BS-MULTI-SITE-CONFORMANCE` | [`multi-site-conformance`](skills/multi-site-conformance/SKILL.md) | Multi Site Conformance Build Standard |
| `AIP-BS-CITED-ANSWER` | [`cited-answer`](skills/cited-answer/SKILL.md) | Cited Answer Build Standard |
| `AIP-BS-COMPLIANCE-CALENDAR` | [`compliance-calendar`](skills/compliance-calendar/SKILL.md) | Compliance Calendar Build Standard |
| `AIP-BS-INVOICE-OUT` | [`invoice-out`](skills/invoice-out/SKILL.md) | Invoice Out Build Standard |
| `AIP-BS-INVOICE-CHECK` | [`invoice-check`](skills/invoice-check/SKILL.md) | Invoice Check Build Standard |
| `AIP-BS-REJECTED-PACK` | [`rejected-pack`](skills/rejected-pack/SKILL.md) | Rejected Pack Build Standard |
| `AIP-BS-KNOWLEDGE-BASE` | [`knowledge-base`](skills/knowledge-base/SKILL.md) | Knowledge Base Build Standard |
| `AIP-BS-KNOWLEDGE-GRAPH` | [`knowledge-graph`](skills/knowledge-graph/SKILL.md) | Knowledge Graph Build Standard |

## What a standard contains

Each one carries the same six things, and a published audit holds every standard
to all of them:

- **The checks, in order.** The order is the claim, not a presentation choice.
- **The objects, with their fields.** The records the workflow turns on.
- **A conformance checklist**, so a DIY build or a vendor can be held to it.
- **A pass test** a stub cannot fake.
- **A provider block**, naming what to stub and what not to hand-roll. Where no
  product covers that step it says `production: none` rather than staying quiet.
- **A boundary**: what stays with a person, and why.

## These are specifications, not marketing

The standards are published because a workflow nobody can audit is worth less
than one anybody can. They name what should not be automated as plainly as what
should, they carry no results claims, and where the honest answer is "there is
no product for this, build it yourself" they say that.

Canonical home, always current: https://aipathway.com.au/explore-ai
Machine-readable: https://aipathway.com.au/llms.txt · https://aipathway.com.au/llms-full.txt · https://aipathway.com.au/AGENTS.md

## Generated, not hand-written

Every file here is generated from the live standards by
`scripts/build-skills.mjs` in the site repo, so a skill cannot drift from the
specification it claims to carry. Send corrections to the standard, not to this
repo: hello@aipathway.com.au.
