# Payout Split

Card and online sales platforms (Square, Stripe, Shopify, PayPal, Tyro) pay one
net amount into the bank. Each weekday Payout Split reads the platform's payout
report (gross sales, refunds, fees, GST on fees, chargebacks) and the matching
bank line in the client's Xero file, and prepares the split: a receive money
entry with a line for sales, refunds, fees and chargebacks, the GST on each
worked out from the ledger's own rates, and the journal it will post. Its total
has to come to the bank deposit to the cent.

A payout whose parts do not sum to the deposit, a part coded to a tax type the
ledger does not hold, or a journal that does not balance is held for the
bookkeeper with both sets of figures. It is never forced to fit.

Nothing is written until a named person releases the preview. Then the split is
written once, with the key `preview:<tenant>:<draft>:<preview>`, and read back
so the totals Xero stored can be compared to the cent. A dry run previews and
holds as usual and writes nothing. The tax type on each part is the practice's
own coding; anything the bot cannot code goes to a person or the accountant.

Built to AIP-BS-LEDGER-WRITE-PREVIEW. In production the bank line comes from
list_bank_transactions and the preview from preview_draft on the AI Pathway
connector (connect.aipathway.com.au).

    node run.mjs       the conformance run
    node mutants.mjs   proof every scenario goes red for a do-nothing build and a broken one
