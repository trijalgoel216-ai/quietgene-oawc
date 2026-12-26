// The one thing that leaves this site with a result in it.
//
// Everything else QuietGene sends out is a gene name and a country. A second signature on
// that would be theatre: a registry learning that somebody in India is interested in
// CYP2C19 has learned almost nothing, and a judge would say so within a minute.
//
// A referral slip is different. It is made only when the visitor asks for one, it names
// one study, and it says whether they meet that study's gene rule. That study's rule is
// public, so anyone holding both can work out roughly what the result is. That is a real
// disclosure, it is the one the visitor actually needs in order to get anywhere with a
// study, and it is partly their family's to make. So it is the slip that carries two
// signatures, and the page says all of that in those words.
//
// Nothing here asserts that any study asks for a slip. None does. The NIH's own guidance
// on pre-screening says investigators collect the minimal information needed to check the
// inclusion criteria, from the prospective subject or their legally authorised
// representative, and says nothing about genetic results or a relative signing. This is a
// step the entry proposes, not a requirement it meets, and no wording may blur the two.
//
// Nor is the idea new, and nothing here may say it is. After a research team published
// Henrietta Lacks's genome in March 2013 without asking her family, the data was taken
// down, and on 7 August 2013 the NIH agreed that two of the six people on the working
// group reviewing every request for that data would be Lacks family representatives. One
// family has had a second approver ever since, by federal agreement and standing
// committee. What is new is that here any two people can take the same step in two
// presses, with no committee and nobody's permission.
import { approvalsNeeded } from "./cosign.js?v=28";

/**
 * The verdict a slip can be made from.
 *
 * Only a study that would take this person. A slip saying "does not meet the gene rule",
 * handed to the study that just said so, gives its holder nothing and its reader nothing
 * they did not already know, and it still gives away roughly what the result is. It costs
 * privacy and buys nothing, which is the worst trade on this page. So a verdict that turns
 * the person down makes no slip, and the page says why rather than offering one anyway.
 */
export const DECIDED = ["gene_rules_met"];

/** Said to anyone turned down, in place of a slip. It is the honest half of the feature. */
export const NOTHING_TO_CARRY = "This study's own rule rules you out, so there is nothing "
  + "worth handing anyone. A slip that says you do not fit gives the person holding it "
  + "nothing to act on, and it would still give away roughly what your result is, because "
  + "the study's rule is public. A slip is made only for a study that would take you.";

/**
 * What two approvals do not reach. Every one of these is on the page, not only in a file.
 *
 * The genre this project sits in fails by claiming more than it holds, so the limits are
 * part of the feature and are exported beside it rather than written once in prose and
 * forgotten.
 */
export const LIMITS = [
  "It proves two keys, not two people. A second browser profile, a second device, or clearing this site's storage between the two signatures all give a second key, and a browser cannot tell who is holding it.",
  "It does not show that either person is related to the other, because nothing here knows who either of them is.",
  "It asks one person, not a family. A cousin two steps away never sees the request and never learns it was made.",
  "It does nothing about a result a relative put into a database themselves, because their choice is theirs and no rule on this page can reach it.",
  "It does nothing about a disclosure already made. There is no taking one back.",
];

/** Whether a slip can be made from this study's verdict, and why not when it cannot. */
export function canMakeSlip(check) {
  if (!check || !check.ok) return { can: false, because: "This study could not be read in this browser, so there is nothing to put on a slip." };
  if (check.verdict === "no_gene_rule") return { can: false, because: "This study states no rule about a gene result, so a slip would say nothing about you that it asked for." };
  if (check.verdict === "gene_rules_not_met") return { can: false, because: NOTHING_TO_CARRY };
  if (!DECIDED.includes(check.verdict)) return { can: false, because: "This study's rule could not be answered for certain from what this browser read, so a slip would be a guess." };
  return { can: true, because: "" };
}

/**
 * Build the slip both people sign.
 *
 * Every field here is read by the second person before they decide, so each one is a
 * sentence rather than a code. The raw result never goes in: a slip says met or not met,
 * which is the least that is any use, and the page says what that still gives away.
 *
 * :param study: The study's public ID, e.g. NCT05926271.
 * :param gene: The gene the study writes a rule about.
 * :param verdict: One of DECIDED.
 * :param at: The time string, passed in so tests are not at the mercy of the clock.
 * :param id: The slip's own id, passed in for the same reason.
 */
export function buildSlip({ study, gene, verdict, at, id }) {
  if (!DECIDED.includes(verdict)) throw new Error(`a slip is made from ${DECIDED.join(" or ")}, not ${JSON.stringify(verdict)}`);
  const meets = verdict === "gene_rules_met";
  return {
    kind: "referral-slip",
    slipId: id,
    madeAt: at,
    study,
    gene,
    // The four lines the second person reads, in the order summaryLines puts them.
    inPlainWords: meets
      ? `That the person who made it meets this study's gene rule for ${gene}. The rule is on the study's own public page, so anyone holding both can work out roughly what their result is.`
      : `That the person who made it does not meet this study's gene rule for ${gene}. The rule is on the study's own public page, so anyone holding both can work out roughly what their result is.`,
    goesTo: `Whoever they hand it to, usually the team running ${study}. Nothing sends it from here.`,
    asks: "Nothing. This is a slip they hand over, not a question, so no answer comes back.",
    // Kept out of what the second person reads and in what the slip says, because this is
    // the sentence the person receiving the slip needs and the signers have already read.
    saysOfTheHolder: meets ? `meets the gene rule for ${study}` : `does not meet the gene rule for ${study}`,
    // The same fact as a value rather than a sentence, so a second wording of it is
    // derived rather than spliced. The page once wrote "It says you " in front of the
    // third-person sentence above and showed a visitor "It says you does not meet".
    meetsRule: meets,
  };
}

/** The same fact said to the person whose result it is. */
export function saysOfYou(slip) {
  return slip?.meetsRule
    ? `you meet the gene rule for ${slip.study}`
    : `you do not meet the gene rule for ${slip?.study}`;
}

/** The sentence the first person reads before they start, in their own terms. */
export function whyTwo(slip) {
  const need = approvalsNeeded(slip);
  return need.needsTwo
    ? `${need.because} So this slip needs a second approval, from ${need.shares}, before it is worth anything to anyone.`
    : "This slip carries no inherited result, so it speaks for you alone and one approval is enough.";
}

/**
 * The slip as it is handed over: the words, both signatures, and how to check them.
 *
 * Whoever receives this has no reason to trust the browser it came from, so everything
 * they would need to check it themselves is in the file: the exact bytes that were
 * signed, both public keys, and the claim with its limits beside it.
 */
export function slipFile(signed, result, receiptPart) {
  return {
    what: "A QuietGene referral slip. One study, one gene rule, two approvals.",
    slip: signed?.request || null,
    approvals: receiptPart?.approvals || [],
    checkedHere: {
      bothSignaturesValid: Boolean(result?.ok),
      differentKeys: result?.distinctKeys ?? 0,
      inWords: result?.reason || "",
    },
    howToCheckItYourself: [
      "Take the slip below exactly as it is and write it as JSON with the keys sorted at every level.",
      "Put quietgene.cosign.v1 and a unit separator (hex 1f) in front of it.",
      "Check each signature over those bytes with its own public key: ECDSA P-256, SHA-256.",
      "Both have to check out, and the two public keys have to differ.",
    ],
    proves: receiptPart?.proves || "",
    doesNotProve: receiptPart?.doesNotProve || "",
    limits: LIMITS,
    notRequiredByAnyone: "No study asks for a slip like this. The NIH's guidance on pre-screening says investigators collect the minimal information needed to check the inclusion criteria, from the prospective subject or their legally authorised representative, and says nothing about a relative signing. This is a step QuietGene proposes, not a requirement it meets.",
    whereThisAlreadyExists: "The idea is not new. After a research team published Henrietta Lacks's genome in March 2013 without asking her family, the data was taken down, and on 7 August 2013 the NIH agreed that two of the six people on the working group reviewing every request for that data would be Lacks family representatives. One family has had a second approver since then, by federal agreement and committee. What is new here is that any two people can take the same step in two presses, with no committee and nobody's permission.",
  };
}
