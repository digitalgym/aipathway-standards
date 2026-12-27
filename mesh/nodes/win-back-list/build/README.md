# Win-Back List: build and conformance harness

Every Monday at 7:00 am AEST, Win-Back List looks through an online store's
order history for the regular customers who have gone quiet, ranks them by
what they used to spend, and drafts one short "we haven't seen you in a
while" email for each. Nothing goes out until a named person releases the
batch.

Sales come from the store platform (Shopify, WooCommerce or BigCommerce).
For a store that also sells wholesale, the wholesale accounts come from its
Xero sales invoices.

Built to AIP-BS-RECURRING-REPORT 2026-10-03, AI Pathway,
https://aipathway.com.au/explore-ai/recurring-report-build-standard

## What it does each Monday

- **Works out who has gone quiet from their own orders.** A customer's usual
  gap is the middle gap between their real order dates. Once the time since
  their last order is more than twice that gap, they have gone quiet. Someone
  who has ordered fewer than three times never bought regularly and is not
  listed. Cancelled and fully refunded orders don't count. Nothing is guessed.
- **Ranks by what they used to spend:** their order totals less refunds.
- **Drafts one short email each,** from the store, by name, with the store's
  unsubscribe link at the bottom.
- **Publishes the Monday report** for the owner, and a retail-only view for the
  agency if one runs it: how many are on the list, what they used to spend, how
  many were left out and why, and the same for wholesale accounts. Every figure
  carries the definition it came from, the system it was read from and the
  time it was read. If Shopify or Xero can't be read, that figure says
  unavailable and why, and last week's list is never passed off as this week's.

## Who is left out

- Anyone without email marketing consent (Shopify's
  `email_marketing_consent` must be `subscribed`, or the store's equivalent on
  WooCommerce, BigCommerce or its own consent list for Xero contacts).
- Anyone who has unsubscribed.
- Anyone with a refund or a complaint still open.
- Anyone already emailed in this quiet spell. One email per customer per
  spell; a new order starts a new spell.
- Anyone with an open exception, until the person who owns it closes it.
- At release, anyone who has ordered, unsubscribed or opened a refund or
  complaint since Monday's list was built. Each customer is read again by id
  before their email goes.

## What it never does

- It never offers a discount, a code or free shipping. Every draft is checked
  for one and refused if it has one. An offer is a person's call.
- It never sends anything a named person did not release.
- It never edits an order, a customer or an invoice, and never sets the
  threshold that alerts the owner.

## Who releases a batch

The store keeps a short settings list of named people: who may release a
batch, and who owns the exceptions. That can be someone at the store or
someone at the agency acting for it. An ecommerce or digital agency can run
Win-Back List for a client store this way: its account manager goes on the
store's list, releases the batch for the store, and every release records the
person's name and organisation. A person who is not on the list, or is on it
without release rights, can't release anything.

A send counts only when the mail system's `message_id` reads back. No id back
means it was not sent: the customer is not marked emailed, and an exception
goes to the named owner from the settings list.

## Spam Act

A win-back email is a commercial electronic message under the Spam Act 2003
(Cth). It needs consent, has to identify the sender, and has to carry a
working unsubscribe. Win-Back List drafts only for consented customers, names
the store on every email and puts the store's unsubscribe link at the foot.
If the store name or the unsubscribe link is missing from the settings, the
run stops and raises an exception instead of building a batch. Check the Act
before relying on this; it is not legal advice.

## The files

| file | what |
|---|---|
| `build.mjs` | the Monday report, to the Recurring Report standard |
| `scenarios.mjs` | one scenario per check of that standard |
| `winback.mjs` | the list itself: who has gone quiet, the drafts, the release and the sends |
| `winback.test.mjs` | the win-back rules above, proved against a recorded fake store |
| `run.mjs` | fetches the checks, runs, writes `manifest.json` and `envelope.json` |

The Recurring Report standard's world has no port for a customer row, a draft
or a send, so the list, the drafts and the release are proved by
`winback.test.mjs` rather than by the conformance run.

    npm install
    node --test winback.test.mjs   # the win-back rules
    node run.mjs                   # the conformance run

The committed evidence is in `../evidence/recurring-report/`.

## Survives the builder (check 11)

Declared, not scored: the store owner and the agency's account manager can
each explain the list from this README, and it runs on the store's own
Shopify (or WooCommerce or BigCommerce), Xero and mail accounts, on the
store's own schedule.

## Handing this to a coding agent

`AGENTS.md` in this folder is written for one.

CC BY 4.0
