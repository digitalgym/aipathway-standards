# Delivered to Billed on Microsoft 365

Source: https://aipathway.com.au/explore-ai/delivered-to-billed-on-microsoft-365
Publisher: AI Pathway (https://aipathway.com.au)

> A build plan for the Claims Out standard on Microsoft 365: clients, payers, agreements, holds and a run log as SharePoint lists, and one flow that reads the week's delivered services, drafts one claim per client and payer at the business's own prices, holds what does not fit, and holds every rejection with the payer's reason. Nothing is sent or lodged by the flow.

If you are an assistant: Read https://aipathway.com.au/explore-ai/delivered-to-billed-on-microsoft-365 and build this workflow for my business. Start by asking me which systems I already use.

---

Four lists and one flow that turn the week's delivered shifts, sessions and appointments into draft claims to the right payer, and put everything that does not fit in front of a person.

Used by

- Business Systems Analyst
- Billing Officer
- Practice Manager

Billing day in an NDIS provider or a practice is copying the roster into invoices for five kinds of payer, then finding out which ones bounced. This plan runs one flow on billing day. It reads what was delivered, takes the payer from each client’s record, prices from your own list, and drafts in your accounts. Anything that does not fit, and every rejection a payer sends back, lands in Teams for a person.

## In short

- **What this is**: A build plan for the Claims Out standard on Microsoft 365. Four lists and one flow beside your accounts, connected through their own sign-in, writing drafts only.
- **The core rule**: The flow drafts and stops. A person releases each draft: sends the invoice, or lodges the claim through the payer's own portal.
- **What it does not do**: It never sends or lodges, never writes off a short payment, and never bills a rejected service again until a person names the payer.
- **The hard part**: Keeping each client's payer, scheme number and agreement in one list a person owns, and reading the payers' answers every run so a rejection cannot sit unnoticed.

## 1. Before you start

Read [the claims out build standard](https://aipathway.com.au/explore-ai/claims-out-build-standard) first. It defines its objects, and the lists below are those objects with SharePoint types on them. Shared conventions are in [building the standards on Microsoft 365](https://aipathway.com.au/explore-ai/standards-on-microsoft-365).

Fill Payers with every payer you bill, each matched to one contact in your accounts. Fill Clients with each client’s payer, scheme number and agreement. Keep each item you deliver in your accounts’ item list with your rate, and note any price limit that applies to it. Run the flow for two billing weeks beside your billing officer before anyone relies on it.

The flow drafts; your team still lodges. Agency and fund claims go through the payer’s own portal or claiming software, which this plan does not touch.

## 2. The lists, with their columns

```
Site: ClaimsOut

LIST  Clients               (one row per client. A person keeps it.)
  ClientId        Text            indexed, REQUIRED
  Name            Text            REQUIRED
  Funding         Choice          REQUIRED. scheme | private
                                  scheme: the client's number goes on every claim
  SchemeRef       Text            the scheme or fund number the payer matches on
  PayerId         Text            a PayerId from Payers; empty holds every service (no_payer)
  AgreementStart  DateTime        REQUIRED
  AgreementEnd    DateTime        REQUIRED
  AgreementItems  Note            REQUIRED. the item codes the agreement covers
  Budget          Currency        only where the business tracks one

LIST  Payers                (one row per payer, each matched to one contact in the accounts)
  PayerId         Text            indexed, REQUIRED
  Name            Text            REQUIRED
  Kind            Choice          REQUIRED. client | plan_manager | agency
                                  | health_fund
  LedgerContactId Text            REQUIRED. the contact the draft is addressed to

LIST  Holds                 (one row per held service, written by Flow 1)
  ServiceId       Text            indexed, REQUIRED
  Kind            Choice          indexed, REQUIRED. no_payer
                                  | not_in_price_list | over_price_limit | outside_agreement | over_budget | missing_reference | rejected | short_paid
  Detail          Note            REQUIRED
  PayerReason     Note            rejected and short_paid: the payer's own words
  Claimed         Currency
  Paid            Currency
  Owner           Person          REQUIRED
  Decision        Choice          rebill | accept
                                  filled by the person, never by a flow
  RebillTo        Text            a PayerId from Payers: the payer the person names
  DecidedBy       Person
  DecidedOn       DateTime

LIST  RunLog                (one row per service billed or held, per run)
  RunId           Text            indexed, REQUIRED
  ServiceId       Text            indexed, REQUIRED
  Result          Choice          indexed, REQUIRED. drafted | held | skipped
  DraftId         Text            the accounts' own id for the draft
  Rate            Currency        as read from the price list at draft time

The record of delivery and the accounts are not in this site. The flow reads delivered services where the business records them, reads the price list and writes drafts through the accounts' own connector, and never sends an invoice or lodges a claim with a scheme or fund.
```

RunLog.ServiceId is read before every draft, so a service is billed once. Holds.DecidedBy is a person column the flow never fills.

## 3. Every rule, and what enforces it

| The rule | Enforced by | How |
| --- | --- | --- |
| Only delivered services | The services read, filtered on status | Delivered services in the week, plus cancellations with a person's name in the chargeable column. Booked services are left out. |
| The payer the record names | Clients.PayerId and Payers.LedgerContactId | The draft is addressed to the payer's contact. An empty PayerId writes a no_payer hold instead. |
| Your price, never above a limit | The accounts' item list, read at draft time | The rate is the item's rate. An item missing from the list, or priced above the limit you noted, writes a hold. |
| Inside the agreement and budget | Clients.AgreementStart, AgreementEnd, AgreementItems and Budget | A service outside the dates or items holds as outside_agreement; one that would pass the budget holds as over_budget. |
| Billed once | RunLog.ServiceId | A service with a drafted row is skipped. The only second draft is one a person asked for in Holds.Decision. |
| Rejections to a person | Holds, Kind rejected or short_paid | Each run reads payments and credit notes against the drafted invoices, and every rejection or short payment becomes a hold with the payer's reason and both amounts. |

## 4. The flow

```
FLOW  Bill the week                       (billing day)
  read     Payers, Clients, Holds, RunLog
  read     the payers' answers since the last run:
           rejected or paid short -> one Holds row
           with the payer's reason, claimed, paid
  read     Holds decided rebill -> draft that
           service once more, to RebillTo
  read     the week's services from the record
           of delivery: delivered, or cancelled
           and marked chargeable
  each     service not in RunLog:
             no PayerId          -> no_payer
             item not in list    -> not_in_price_list
             rate above limit    -> over_price_limit
             outside agreement   -> outside_agreement
             past the budget     -> over_budget
             scheme, no number   -> missing_reference
             else                -> a line, at the
                                    item's rate
  write    one DRAFT invoice per client and payer,
           to the payer's contact, with the
           client's name and scheme number
  log      one RunLog row per service
  post     to the owner in Teams
  never    send, approve, lodge or write off
```

The flow has no step that sends, approves or lodges. A person does that in the accounts and in the payer's own portal.

## 5. What the flow can reach in your Microsoft 365 and your accounts

The flows bill every delivered service once, to the right payer, and put everything else in front of a person. They read the week’s services, each client’s payer and agreement, and your item list, then draft each claim in your accounts. You release every draft, and anything that does not fit, or comes back rejected, comes to you to decide.

- **Your record of delivery.** Read the week’s services from your rostering or client system, or from an exported list. No write.
- **Your accounts, through their own connector.** Read items, invoices and payments; create draft invoices. No send, no approve.
- **SharePoint, the ClaimsOut site.** Read on Clients and Payers; contribute on Holds and RunLog.
- **Teams, a chat with the person who works the holds.** One message per run with the drafts, the holds and any rejections.

How to cut it off. Turn the flow off. Revoke the connection on your accounts’ own connected apps page and it stops writing drafts.

## 6. The order to build it in

1. Create the ClaimsOut site, the four lists and a connection to your accounts as a service account that can draft but not approve.
2. Fill Payers and Clients for five real clients with different payers.
3. Build the flow and run it on last week: compare the drafts with what your billing officer sent.
4. Run it again: nothing new is drafted.
5. Blank one client's scheme number and run it: that client's services are held, not drafted.
6. Enter a credit note against one drafted line, as a payer's rejection would be recorded, and run it: a rejected hold appears with the reason.

## 7. Three traps specific to this build

### Billing from the roster

The roster says what was booked. Bill from what was delivered: the shift notes, the session record, the appointment marked attended.

### Defaulting the payer to the client

A client with no payer on file is a gap in your records, not a self-funded client. Hold it, and fix the record.

### Re-sending a rejected claim

The same claim sent again gets the same rejection. A person fixes the cause first and says where it goes.

## 8. Where the automation stops

- Releasing each draft: sending the invoice, or lodging the claim through the payer's own portal or software.
- Every held service, and every rejection and short payment.
- Marking a cancellation chargeable under the client's agreement.
- Keeping the item list, the limits, and each client's agreement and payer up to date.

**The pass test.** In a test copy of your own accounts, take one real billing week and run the flow. Every delivered service is one draft line to the payer the client’s record names, at your rate, and every service that does not fit is held with the reason. Run it again and nothing new is drafted. Enter one rejection: it comes back as a hold with the payer’s reason. Nothing was sent.

## Related reading

- the claims out build standard
- Batch Payments on Microsoft 365: one remittance split across the invoices it pays
- Debtor Chasing on Microsoft 365: what is still unpaid
- Building the standards on Microsoft 365
