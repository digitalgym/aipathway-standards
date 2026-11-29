# AIP-BS-EXCEPTION-DESK: exception-desk-build-standard

**Source of truth:** https://aipathway.com.au/explore-ai/exception-desk-build-standard (edition 2026-11-01)
**Markdown:** https://aipathway.com.au/explore-ai/exception-desk-build-standard.md
**Checks as data:** https://aipathway.com.au/explore-ai/exception-desk-build-standard/checks.json

This file points at the specification; it does not copy it. The standard is
published and versioned elsewhere, and when its edition moves this folder is
rebuilt from it, not patched. Read the Markdown before anything else.

## What and why

Eight of these nine checks run on your own machine, against the stub, before you talk to anybody. The last one is a live tenant, and that one runs with us.

## Requirements, as the checks the build is held to

- **names-its-record** Every item names its job, quote or invoice by the number in the system that holds it. An item names the record it is about by the number your system gave it, and the desk looks that record up before it adds the item. If there is no number, or the system holds no such record, it goes back to the standard that raised it and nothing is added.
- **type-from-the-closed-list** Each item gets a type from a set list. Every item has one type from the standard's set list. Anything raised with another label is filed as other, with its original label kept in the reason, and never becomes a new type. The daily summary lists the labels that came in as other, so a person can decide to make one that keeps coming up into a type.
- **owner-and-clock-from-routing** The owner and the due time come from your routing table, never from the bot that raised it. The business writes a routing table that says, for each type, who owns it, how many hours they have, and who it goes to if it runs late. The desk checks the table before adding an item and takes the owner and due time from it. Any owner or due time suggested by the bot that raised it is ignored.
- **one-item-per-record-and-type** One item per record and type, and a repeat raise updates the open item. The desk checks the open items first. A second raise of the same type on the same record updates the open item's reason and raise count without adding a new item, and its due time does not reset. A different type on the same record is a separate item, and once a person has closed an item, a new raise opens a new one.
- **nothing-auto-closes** Nothing closes itself, and a person closes every item with an outcome. The desk never closes an item on its own judgement. If the standard that raised it marks it resolved (the invoice was paid, the part turned up), the item stays open with that mark until a person closes it, and every close records who, when and the outcome they wrote. The one exception is a type the owner has switched to close itself in the routing table (auto_close). The switch is off for every type by default, never allowed for dispute or hardship, never used on an item a call raised, and only the owner can turn it on, never a bot. An item of that type closes when it is marked resolved, with that as its outcome and the switch recorded as the reason.
- **disputes-stay-with-a-person** A dispute or a hardship claim is never handled by a bot. A dispute or hardship item goes to the person the routing table names for it, and puts a stop on that record that every chasing standard checks before it acts (Debtor Chasing, Follow-Up, Cash Seam). The desk tells no one about it except that person, whatever the bot that raised it suggested doing next.
- **overdue-escalates-once** An overdue item is sent up the line once. When an open item passes its due time, the desk sends it once to the person the routing table names for that type. It never sends it early, never again on the next run, and never for a closed item.
- **daily-summary-even-when-empty** The daily summary goes out by the set time, including when there is nothing in it. Once a day, by the time the business set, the desk sends a summary of open items counted by type and by owner, the overdue items, and the labels that came in as other. When nothing is open it still sends one, saying none.

## Out of scope for the build, by design

- **pass-test** The pass test passes: runs on the production provider, reports `with_us`.

When a check is `with_us`: AI Pathway holds the one queue: a sheet, a bot or a flow raises items with raise_exception and reads them with list_exceptions, beside the items its own calls hand off. The owner and due time come from the business's routing table, raising the same record and type again updates the open item, and only a person closes an item, with an outcome, on the Exceptions page, unless the owner switched that type to close itself. AI Pathway shows which items are overdue but does not yet escalate them, so the escalation stays with the business. Call it on the AI Pathway MCP (office_voice.raise_exception): the owner mints a key at connect.aipathway.com.au/app/keys with the scope the tool names, on any AI Pathway account. There is no production run of these checks yet, so the stub run is the finished build; AIPATHWAY_PROVIDER=office_voice.raise_exception needs a live port map that is not published. Do not hand-roll the write.
