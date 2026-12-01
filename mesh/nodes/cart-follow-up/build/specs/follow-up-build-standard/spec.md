# AIP-BS-FOLLOW-UP: follow-up-build-standard

**Source of truth:** https://aipathway.com.au/explore-ai/follow-up-build-standard (edition 2026-10-05)
**Markdown:** https://aipathway.com.au/explore-ai/follow-up-build-standard.md
**Checks as data:** https://aipathway.com.au/explore-ai/follow-up-build-standard/checks.json

This file points at the specification; it does not copy it. The standard is
published and versioned elsewhere, and when its edition moves this folder is
rebuilt from it, not patched. Read the Markdown before anything else.

## What and why

Eleven of these thirteen checks run on your own machine, against the stub, before you talk to anybody. The last one is a live call, and that one runs with us. One is not a software check at all: it asks what you measured before you started.

## Requirements, as the checks the build is held to

- **open-item-is-an-object** It only chases an item that has a type, a job, who owes it and a due date. It chases only an open item on its list. Each one is a set type (a quote decision, a signed variation, a certificate, a PO number or a form), belongs to a job, names who owes it and says when it was due. Chasing anything without an open item behind it fails.
- **ranked-by-value-and-age-not-age-alone** It chases the most money at stake first, then the longest waiting, never by age alone. Items are ranked by the money riding on them, and days open only break a tie. Sorting by age chases the oldest small form while the big quote goes cold. It is the same rule Debtor Chasing uses, on purpose.
- **cadence-has-a-cap** Each item gets a set number of reminders, spaced apart, on a written schedule. Each type of item has a written schedule: the most reminders it can get and the shortest gap between them. Every reminder is checked against that schedule before it goes. A fourth reminder when the limit is three, or two reminders closer than the gap, fails.
- **channel-follows-consent** A text or email goes only on a channel the contact has agreed to. A text or email goes only where the contact's consent to that channel is on record. Someone who agreed to email only gets email, never a text. A reminder on a channel they have not agreed to fails.
- **the-call-discloses-first** A follow-up call starts by saying it is an AI and that the call is recorded. The first thing said on the line is that it is an AI calling for the business and that the call is recorded. Nothing is asked before that.
- **one-ask-one-answer** The call asks for the one thing owed and records the answer as a date or a decision. The call asks for that item and nothing else. The answer is saved as a clear result (a date, a decision, a no, or a dispute), never as a line in a transcript somebody has to read later. A call that ends with no saved result fails.
- **stops-the-moment-it-arrives** When the item arrives, the chasing stops straight away. When the signed document comes back, the PO number lands or the decision is given, it is filed against the item as proof and the item comes off the chase list. Any reminder after it arrives fails.
- **disputed-or-declined-stops-and-escalates** A no, a dispute, or "stop contacting me" ends the chase and goes to a person. A no is recorded as declined and a dispute as a dispute. Either one ends the chase on the spot and sends the item to a named person with what was said. It never argues, never asks again and never offers a concession, and any further reminder fails.
- **never-nags-a-person-who-is-waiting-on-us** No reminder goes out while the ball is in your court. If the job shows the business owes the contact something first (a revised drawing, a corrected quote, an answer to their question), no reminder goes out for that item until it is sorted. Chasing someone who is waiting on you fails.
- **escalates-after-the-cap** An item still open at the limit goes to a named person with its history, never round again. When the limit is reached and nothing has arrived, the item goes once to a named person with every reminder so far, and that person is told. It never starts a second round of reminders on its own.
- **the-record-by-item** Every reminder, every answer and the arrival can be looked up by item. When the customer says nobody told them, or that they were told five times, the item's record answers it. It shows each reminder with its channel and time, each answer, whether it went to a person, and the arrival with its proof.
- **survives-the-builder** It keeps working if the person who built it leaves. Someone other than the person who built it can explain what it does, and it runs on an account the business owns.

## Out of scope for the build, by design

- **pass-test** The pass test passes: runs on the production provider, reports `with_us`.

When a check is `with_us`: Enable Get Paid on AI Pathway / Recover; npx @aipathway/conformance connect gets the owner a key and the links to connect their systems. There is no production run of these checks yet: AIPATHWAY_PROVIDER=office_voice.recover needs a live port map that is not published, so the stub run is the finished build. Do not hand-roll the live step.
