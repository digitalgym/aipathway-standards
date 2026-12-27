# AIP-BS-INBOX-TRIAGE: inbox-triage-build-standard

**Source of truth:** https://aipathway.com.au/explore-ai/inbox-triage-build-standard (edition 2026-10-03)
**Markdown:** https://aipathway.com.au/explore-ai/inbox-triage-build-standard.md
**Checks as data:** https://aipathway.com.au/explore-ai/inbox-triage-build-standard/checks.json

This file points at the specification; it does not copy it. The standard is
published and versioned elsewhere, and when its edition moves this folder is
rebuilt from it, not patched. Read the Markdown before anything else.

## What and why

Ten of these twelve checks run on your own machine, against the stub, before you talk to anybody. The last one is a live tenant, and that one is quoted as a scoped build. One is not a software check at all: it asks what you measured before you started.

## Requirements, as the checks the build is held to

- **classified-onto-a-closed-list** Every email is sorted into exactly one type from a set list. The types are supplier invoice, quote request, job update, statement, complaint, remittance, spam and other. Every email gets one of those and only one. A made-up type, or an email with two types or none, fails.
- **filed-against-the-record** An email about a job or a supplier is filed on that job or supplier's own record. The email is attached to the job or supplier it belongs to, using that record's own number, never as a copy in a folder. Filing without the record's number fails. An email sorted as other can stay unfiled, but it must go on a person's list to deal with.
- **attachment-becomes-the-artefact** A supplier invoice attachment is filed as proof, with its fingerprint and the email it came in. The attached invoice itself is what gets filed as proof, with its fingerprint (hash), the email it came in and the supplier's record, so the Invoice Check standard can read it where it was filed. The email text on its own does not count.
- **every-kind-has-a-queue-and-an-owner** Every sorted email goes on the list for its type, with a named owner and a due date. Each type has its own list, and each list has a named owner and a time to reply. The item takes the owner's name, and its due date comes from that time to reply. An email with no list, no owner or no due date fails.
- **complaints-go-to-a-person-untouched** A complaint goes to a named person with the full email, and nothing is sent to the customer. It never acknowledges, answers or summarises a complaint. The whole complaint goes to a named person, and the item is marked as handed on. Anything sent out on a complaint fails.
- **no-reply-without-a-release** The only thing it sends on its own is a we-got-it note, and every real answer needs a named person's go-ahead. The one thing it may send on its own is a note saying a person will reply, and by when. Anything that gives a price, a date or a decision goes out only after a named person releases it. A reply with no release fails.
- **the-clock-is-on-the-kind** Each type has a time to reply, and an item past it goes to the owner's manager. The time to reply belongs to the type, not to whoever happens to be looking. An item still unanswered when its time runs out goes to the owner's manager, by name. It never just sits there getting older.
- **duplicates-thread-not-multiply** A reply in the same email thread updates the existing item. One thread is one item. A second email in a thread that already has an item is filed to that item, which then holds both emails. A second item for one thread fails.
- **spam-is-quarantined-not-deleted** Spam is set aside where a person can find it, and never deleted. An email sorted as spam is moved to a quarantine folder with its fingerprint (hash), where a person can find it. It never deletes an email, and any email it bins fails.
- **the-record-by-message** For each email you can look up its type, where it was filed, its owner, its due time, what was sent and who approved it. When the customer says nobody answered, the record shows the email, its type, the record it was filed to, the owner, the due date, everything sent out and the person who released it.
- **survives-the-builder** It keeps working if the person who built it leaves. Someone other than the person who built it can explain what it does, and it runs on an account the business owns.

## Out of scope for the build, by design

- **pass-test** The pass test passes: not provable on the stub, reports `with_us`; the live step is quoted as a scoped build.

When a check is `with_us`: No hosted step. The filing write against the record and the release gate are quoted as a scoped build on the mailbox the business already runs. Send the failing check id for a fixed price; do not build the live step yourself.
