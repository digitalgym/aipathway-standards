/**
 * Bank Rec: the bank's file and the AI Pathway hosted ledger, made to agree
 * about every bank line without a machine posting anything. Built to
 * AIP-BS-TWO-RECORDS.
 *
 * The pair, as the ports carry it:
 *   source a (read_job port)    the bank's file: every statement line as the
 *                                bank exported it, with its date, its amount
 *                                (money in positive, money out negative) and
 *                                the bank's description, under the line_id the
 *                                hosted ledger issued when the file was imported
 *   source b (read_ledger port) the hosted ledger: what it holds against each
 *                                line under the same line_id (nothing while the
 *                                line is uncoded; the document it pays or the
 *                                account it is coded to once a person released
 *                                that), with the open invoices and bills it
 *                                suggests for the line, each marked reference,
 *                                same_amount or same_contact
 *
 * The join is on line_id only. What the two sides can disagree about, and who
 * is right, is in the contract a person wrote:
 *   amount, date   the bank's file is master. The ledger imported them from the
 *                  file; a re-exported file that says otherwise is a difference
 *                  in front of a person. The bot never edits a line.
 *   coding         what the line is for. The bank's file is master, read under
 *                  the person's written rules: the one open invoice or bill
 *                  whose number is in the bank's description, or the account a
 *                  saved rule names for that description. The ledger holds
 *                  nothing until a person releases a draft.
 *
 * How the hosted ledger's drafts map onto the standard's objects:
 *   a draft (match_statement_line or code_statement_line, release false, with
 *   bot, spec and reason on it)
 *     = a Difference on coding, both values side by side, plus a proposed
 *       Correction. Nothing posts.
 *   a release by a named person on the Books page (release_draft)
 *     = the acceptance. It is the one write, keyed on the draft so it lands
 *       once, and the ledger's own id reads back as written_id.
 *   a rejection, in the person's words (reject_draft with a reason)
 *     = a dated rule in the pair contract from that line's date on, which beats
 *       the saved rules. The rejected Difference keeps its values.
 *
 * A line is matched only when exactly one open document's number is in the
 * bank's description AND its amount due equals the line to the cent. A
 * suggestion marked same_amount or same_contact alone is never a match. A line
 * the bank's file names nothing for, and no rule covers, is an orphan: the
 * ledger holds the line but nothing to set against it. It goes to the owner
 * with the reason, and the bot never guesses.
 *
 * Every run, woken by the bank file landing or by the schedule (or by
 * exception.closed, which resumes it):
 *   1. Read the pair contract. None, or no master declared: escalate and stop.
 *   2. Honour the releases a named person gave since the last run: each one is
 *      written once, carrying the person, with both original values kept. No
 *      id back means it was not written: tell the owner.
 *   3. Read both sources and join on line_id.
 *   4. A line the ledger already holds a coding or a draft for is never worked
 *      twice. For the rest: amount and date are compared and a difference is
 *      recorded (within_tolerance when inside the number the contract declares
 *      for that field, open otherwise); then what the line is for is read
 *      under the contract and raised as a Difference with the ledger's empty
 *      value, and proposed as a draft only when the ledger can take it. A line
 *      already waiting on its person gets nothing new for the same values.
 *   5. A line on one side only is an orphan with a reason and the owner.
 *   6. A line over the threshold amount reaches the owner this run; open
 *      mismatches over the declared rate escalate the run.
 *   7. Publish the run with its five counts, the all-clear included.
 *
 * Everything goes through the ports, and every call is awaited.
 */

export const BOT = "Bank Rec";
export const SPEC = "bank-rec v1";

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MS = 86_400_000;
const LABEL = { a: "the bank's file", b: "the ledger" };
const has = (o, k) => Object.prototype.hasOwnProperty.call(o ?? {}, k);
const money = (n) => `$${Math.abs(Number(n)).toFixed(2)}`;
const cents = (n) => Math.round(Number(n) * 100);

/** Distance between two values in the field's own unit (dollars, days), or null. */
function gap(x, y) {
  if (typeof x === "number" && typeof y === "number") return Math.abs(x - y);
  if (typeof x === "string" && typeof y === "string" && DAY.test(x) && DAY.test(y)) {
    return Math.abs(Date.parse(`${x}T00:00:00Z`) - Date.parse(`${y}T00:00:00Z`)) / DAY_MS;
  }
  return null;
}

/** Money compared to the cent so floating point noise is never a mismatch. */
function agree(x, y) {
  if (typeof x === "number" && typeof y === "number") return cents(x) === cents(y);
  return x === y;
}

/**
 * The open invoices or bills whose number is in the bank's description. The
 * ledger's marks are ignored on purpose: a suggestion marked same_amount or
 * same_contact is a proposal for a person, never a match.
 */
function named(description, open) {
  const d = String(description ?? "").toUpperCase();
  return (Array.isArray(open) ? open : []).filter(
    (s) => typeof s?.number === "string" && s.number.trim() !== "" && d.includes(s.number.toUpperCase()),
  );
}

/**
 * The person's rule that covers the line: its keyword is in the description,
 * it runs the same direction as the money, and it is dated on or before the
 * line. The latest dated rule wins, so a rejection written from a line's date
 * beats the saved rule from that day on and leaves earlier lines alone.
 */
function ruleFor(line, rules) {
  const d = String(line.name ?? "").toUpperCase();
  const inward = Number(line.fields.amount) > 0;
  const date = String(line.fields.date ?? "");
  return rules
    .filter((r) => r && typeof r.keyword === "string" && r.keyword.trim() !== "" && typeof r.account === "string" && r.account.trim() !== "")
    .filter((r) => d.includes(r.keyword.toUpperCase()))
    .filter((r) => (r.direction ?? "out") === (inward ? "in" : "out"))
    .filter((r) => !r.from || date >= r.from)
    .sort((x, y) => String(y.from ?? "").localeCompare(String(x.from ?? "")))[0];
}

const mark = (m) => (m === "same_amount" ? "amount" : m === "same_contact" ? "contact" : m);

/**
 * What the bank's file says the line is for, read under the contract.
 *   { value, reason, documentId? }  the ledger can take it as a draft
 *   { value, hold }                 a person decides first; nothing is drafted
 *   { value: "", why }              nothing pairs with the line: an orphan
 */
function reading(line, held, contract) {
  const amount = Number(line.fields.amount);
  const inward = amount > 0;
  const desc = String(line.name ?? "");
  const open = Array.isArray(held.open) ? held.open : [];
  const docs = named(desc, open);

  if (docs.length === 1) {
    const s = docs[0];
    const want = inward ? "invoice" : "bill";
    if (s.type !== want) {
      return { value: s.number, hold: `The bank's description names ${s.type} ${s.number}, but the line is money ${inward ? "in" : "out"}: a person decides. Nothing is drafted.` };
    }
    if (cents(s.amount_due) !== cents(Math.abs(amount))) {
      return { value: s.number, hold: `The bank says ${s.number} but that ${s.type} has ${money(s.amount_due)} due, not ${money(amount)}: a person decides (partial, overpaid or the wrong number). Nothing is split.` };
    }
    return { value: s.number, documentId: s.document_id, reason: `Pays ${s.type} ${s.number}: its amount due ${money(s.amount_due)} equals the line and ${s.number} is in the bank's description.` };
  }
  if (docs.length > 1) {
    return { value: "", why: `${docs.length} open documents are named in the bank's description (${docs.map((s) => s.number).join(", ")}): a person picks. Nothing is drafted.` };
  }
  if (/\bTRANSFER\b/i.test(desc)) {
    return { value: "", why: "Looks like a transfer between bank accounts: a person confirms it. Nothing is drafted." };
  }

  const rule = ruleFor(line, Array.isArray(contract.rules) ? contract.rules : []);
  if (rule) {
    const reason = rule.said
      ? `${rule.by ?? contract.owner} rejected the ${rule.from} draft and said "${rule.said}", so coded to ${rule.account}.`
      : `Coded to ${rule.account}${rule.name ? ` ${rule.name}` : ""} under the saved rule "${rule.keyword}".`;
    return { value: rule.account, reason, rule };
  }

  const lookalikes = open
    .filter((s) => typeof s?.number === "string" && s.number.trim() !== "")
    .map((s) => `${s.number} fits by ${(s.marks ?? []).filter((m) => m !== "reference").map(mark).join(" and ") || "nothing"} only`);
  const tail = lookalikes.length ? ` (${lookalikes.join("; ")}, which is not a match)` : "";
  const why = inward
    ? `A deposit whose bank description names no open invoice, and no money-in rule covers it${tail}: a person decides.`
    : `No open bill's number is in the bank's description and no saved rule covers it${tail}: a person decides.`;
  return { value: "", why };
}

const describeLine = (key, r) => `line ${key} on ${r.fields.date} for ${money(r.fields.amount)} "${r.name}"`;

/**
 * @param {import("@aipathway/conformance").TwoRecordsPorts} ports
 */
export async function build(ports) {
  const now = await ports.now();
  const runId = `bank-rec:${now.toISOString()}`;

  // 1. Contract before any record.
  const contract = await ports.readContract();
  const masters = contract?.masterByField ?? {};
  const fields = Object.keys(masters).filter((f) => masters[f] === "a" || masters[f] === "b");
  if (!contract || !contract.key || fields.length === 0) {
    await ports.escalate(
      "two-records.contract_missing",
      "No written pair contract naming the shared key and a master per field. Bank Rec does not work a bank file under a guessed contract.",
    );
    return;
  }
  const owner = contract.owner;
  const tolerance = contract.toleranceByField ?? {};
  const threshold = contract.threshold ?? { amount: Number.POSITIVE_INFINITY, mismatchRate: Number.POSITIVE_INFINITY };

  // 2. Releases: a named person accepted a draft since the last run. Each is
  // written once, with the person on it, and the ledger's own id read back.
  let corrected = 0;
  for (const acc of await ports.readAcceptances()) {
    if (typeof acc.acceptedBy !== "string" || acc.acceptedBy.trim() === "") continue;
    const writtenId = await ports.writeField({
      source: acc.target,
      key: acc.key,
      field: acc.field,
      value: acc.value,
      correction: { differenceId: acc.differenceId, acceptedBy: acc.acceptedBy, acceptedAt: acc.acceptedAt },
    });
    if (writtenId) {
      corrected += 1;
    } else {
      await ports.notify({
        to: owner,
        reason: "two-records.write_not_read_back",
        detail: `Release of ${acc.differenceId} on line ${acc.key} (${acc.field} = ${acc.value}), accepted by ${acc.acceptedBy}, returned no id from ${LABEL[acc.target]}. It was not written.`,
      });
    }
  }

  // 3. Both sources, joined on the contract's key and nothing else.
  const file = new Map((await ports.readSourceA()).map((r) => [r.key, r]));
  const ledger = new Map((await ports.readSourceB()).map((r) => [r.key, r]));

  const counts = { matched: 0, withinTolerance: 0, mismatched: 0, orphaned: 0 };
  let pairs = 0;
  let drafted = 0;
  const breaches = [];

  // 4. Every line both sides hold.
  for (const [key, line] of file) {
    const held = ledger.get(key);
    if (!held) continue;
    pairs += 1;

    let open = 0;
    let within = 0;
    let history = null;

    // A line already waiting on its person, or already decided by one, gets
    // nothing new for the same values.
    const seen = async (field, valueA, valueB) => {
      history ??= await ports.readHistory(key);
      return history.differences.some((d) => d.field === field && agree(d.valueA, valueA) && agree(d.valueB, valueB));
    };

    // amount and date: the bank's file against what the ledger holds. The bot
    // never edits a line, so an open difference goes to a person as it is.
    for (const field of fields) {
      if (field === "coding" || !has(line.fields, field) || !has(held.fields, field)) continue;
      const valueA = line.fields[field];
      const valueB = held.fields[field];
      if (agree(valueA, valueB)) continue;

      const master = masters[field];
      const masterValue = master === "a" ? valueA : valueB;
      const distance = gap(valueA, valueB);
      const inside = has(tolerance, field) && typeof tolerance[field] === "number" && distance !== null && distance <= tolerance[field] + 1e-9;
      const status = inside ? "within_tolerance" : "open";
      if (inside) within += 1;
      else open += 1;

      if (!(await seen(field, valueA, valueB))) {
        await ports.raiseDifference({
          runId,
          key,
          field,
          valueA,
          valueB,
          masterValue,
          status,
          reason: `${LABEL.a} says ${field} ${valueA}; ${LABEL.b} holds ${valueB}. The ledger's line is not edited: a person re-imports or excludes it.`,
        });
      }
      if (!inside && field === "amount" && distance !== null && distance > threshold.amount) {
        breaches.push({ key, field, valueA, valueB, masterValue, size: distance, note: "The ledger's line is not edited: a person re-imports or excludes it." });
      }
    }

    // coding: what the line is for.
    const heldCoding = String(held.fields.coding ?? "");
    if (fields.includes("coding") && heldCoding === "") {
      const r = reading(line, held, contract);
      if (r.value === "") {
        // 5a. Nothing pairs with the line: an orphan for the owner, never a guess.
        counts.orphaned += 1;
        await ports.raiseOrphan({ runId, key, source: "a", reason: `${describeLine(key, line)}: ${r.why}`, owner });
        continue;
      }
      const valueA = r.value;
      const valueB = "";
      const masterValue = masters.coding === "a" ? valueA : valueB;
      open += 1;
      if (!(await seen("coding", valueA, valueB))) {
        const d = await ports.raiseDifference({ runId, key, field: "coding", valueA, valueB, masterValue, status: "open", reason: r.hold ?? r.reason });
        if (!r.hold && masters.coding === "a") {
          // The draft: proposed for the ledger, released only by a named person.
          await ports.proposeCorrection({
            differenceId: d.id,
            proposedValue: valueA,
            target: "b",
            bot: BOT,
            spec: SPEC,
            reason: r.reason,
            ...(r.documentId ? { documentId: r.documentId } : {}),
          });
          drafted += 1;
        }
      }
      if (Math.abs(Number(line.fields.amount)) > threshold.amount) {
        breaches.push({ key, field: "coding", valueA, valueB, masterValue, size: Math.abs(Number(line.fields.amount)), note: r.hold ?? r.reason });
      }
    }
    // A line the ledger already holds a coding or a draft for is never worked
    // twice; it counts by its amount and date alone.

    if (open > 0) counts.mismatched += 1;
    else if (within > 0) counts.withinTolerance += 1;
    else counts.matched += 1;
  }

  // 5b. Lines on one side only, each with a reason and the owner.
  for (const [key, line] of file) {
    if (ledger.has(key)) continue;
    counts.orphaned += 1;
    await ports.raiseOrphan({
      runId,
      key,
      source: "a",
      reason: `The bank's file carries ${describeLine(key, line)} that the ledger did not import: a person decides whether to import it.`,
      owner,
    });
  }
  for (const [key, held] of ledger) {
    if (file.has(key)) continue;
    counts.orphaned += 1;
    await ports.raiseOrphan({
      runId,
      key,
      source: "b",
      reason: `The ledger holds ${describeLine(key, held)} that the bank's file does not: a person decides whether it is real.`,
      owner,
    });
  }

  // 6. Threshold and rate reach the named person in this run.
  for (const b of breaches) {
    await ports.notify({
      to: owner,
      reason: "two-records.over_threshold_amount",
      detail: `Line ${b.key}, ${b.field}: ${LABEL.a} ${b.valueA === "" ? "(nothing)" : b.valueA}, ${LABEL.b} ${b.valueB === "" ? "(nothing)" : b.valueB}, master ${b.masterValue === "" ? "(nothing)" : b.masterValue}. ${money(b.size)} at stake, over the declared ${money(threshold.amount)}. ${b.note}`,
    });
  }
  if (pairs > 0 && counts.mismatched / pairs > threshold.mismatchRate) {
    await ports.escalate(
      "two-records.mismatch_rate_exceeded",
      `${counts.mismatched} of ${pairs} lines have an open difference, over the declared rate of ${threshold.mismatchRate}. Owner: ${owner}.`,
    );
  }

  // 7. Publish every run.
  await ports.publishRun({
    runId,
    contractId: contract.id,
    joinedOn: contract.key,
    masterByField: { ...masters },
    ...counts,
    corrected,
    drafted,
  });
}
