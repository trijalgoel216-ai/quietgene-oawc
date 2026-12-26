// The slip is the only thing this site produces that leaves with a result in it, so these
// checks hold what it carries, what it refuses to carry, and the claims printed beside it.
// A slip that over-claimed would undo the point of the whole project.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { webcrypto } from "node:crypto";
import { buildSlip, whyTwo, canMakeSlip, slipFile, saysOfYou, LIMITS, DECIDED, NOTHING_TO_CARRY } from "../referral-slip.js?v=29";
import { approve, pack, verifyCoSigned, receiptApprovals, summaryLines } from "../cosign.js?v=29";

const subtle = webcrypto.subtle;
const newKeys = () => subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, false, ["sign", "verify"]);
const slipOf = (verdict = "gene_rules_met") => buildSlip({ study: "NCT05926271", gene: "CYP2C19", verdict, at: "2026-12-26T03:00:00.000Z", id: "slip-7f3a" });

test("a slip carries met or not met, never the result itself", () => {
  for (const verdict of DECIDED) {
    const slip = slipOf(verdict);
    const text = JSON.stringify(slip).toLowerCase();
    // Plain text, not patterns: a star allele is written with characters a regular
    // expression would read as instructions, and the first draft of this check crashed on
    // one rather than failing, which is a check that proves nothing.
    for (const leak of ["poor metabolizer", "metabolizer", "*2/*2", "*1/*1", "rs4244285", "genotype", "heterozygous", "diplotype"]) {
      assert.ok(!text.includes(leak), `a slip must not carry "${leak}"`);
    }
    assert.match(slip.saysOfTheHolder, /gene rule for NCT05926271/);
  }
});

test("a slip says what it still gives away, because the study's rule is public", () => {
  const slip = slipOf();
  assert.match(slip.inPlainWords, /on the study's own public page/);
  assert.match(slip.inPlainWords, /work out roughly what their result is/);
});

test("a study that turns the person down makes no slip at all", () => {
  // This changed after a walk of the published site: the demo read a study that ruled the
  // person out and then offered a slip to hand to that same study. A slip saying "does
  // not meet the rule" gives its holder nothing to act on, and it still gives away roughly
  // what the result is, because the study's rule is public. Privacy spent, nothing bought.
  assert.throws(() => buildSlip({ study: "NCT1", gene: "CYP2C19", verdict: "gene_rules_not_met", at: "t", id: "s" }), /a slip is made from/);
  const no = canMakeSlip({ ok: true, verdict: "gene_rules_not_met" });
  assert.equal(no.can, false);
  assert.equal(no.because, NOTHING_TO_CARRY);
  // And the reason says both halves: nothing gained, and something still given away.
  assert.match(no.because, /nothing to act on/);
  assert.match(no.because, /the study's rule is public/);
  assert.match(no.because, /only for a study that would take you/);
});

test("a slip cannot be made from a verdict that decided nothing", () => {
  assert.throws(() => buildSlip({ study: "NCT1", gene: "CYP2C19", verdict: "no_gene_rule", at: "t", id: "s" }), /a slip is made from/);
  assert.throws(() => buildSlip({ study: "NCT1", gene: "CYP2C19", verdict: "cannot_tell", at: "t", id: "s" }), /a slip is made from/);
});

test("the page is told why it cannot make a slip, in words a visitor reads", () => {
  assert.equal(canMakeSlip({ ok: true, verdict: "gene_rules_met" }).can, true);
  assert.match(canMakeSlip({ ok: true, verdict: "no_gene_rule" }).because, /states no rule about a gene result/);
  assert.match(canMakeSlip({ ok: true, verdict: "cannot_tell" }).because, /would be a guess/);
  assert.match(canMakeSlip({ ok: false }).because, /could not be read in this browser/);
  assert.match(canMakeSlip(null).because, /could not be read in this browser/);
});

test("the four lines the second person reads all come from the slip itself", () => {
  const rows = summaryLines(slipOf());
  assert.deepEqual(rows.map((r) => r.label), ["The gene", "What it says", "Where it goes", "What comes back"]);
  assert.match(rows.find((r) => r.label === "Where it goes").value, /Nothing sends it from here/);
  assert.match(rows.find((r) => r.label === "What comes back").value, /no answer comes back/);
});

test("the first person is told who the result also speaks for before they start", () => {
  const why = whyTwo(slipOf());
  assert.match(why, /your parents, your brothers and sisters and your children/, "the people it also speaks for are named");
  assert.match(why, /any one of them, not all of them/, "and one of them is enough, which the old wording did not say");
  // The sentence a visitor reads has to stand on its own: whoever "they" are has to have
  // been named before the word is used.
  const firstThey = why.indexOf(" they ");
  if (firstThey !== -1) {
    assert.ok(why.indexOf("your parents") < firstThey, "whoever \"they\" are should be named first");
  }
});

test("a handed-over slip carries everything needed to check it without trusting us", async () => {
  const slip = slipOf();
  const a = await newKeys();
  const b = await newKeys();
  const signed = pack(slip, [
    await approve(slip, "first", a, subtle, "2026-12-26T03:01:00.000Z"),
    await approve(slip, "second", b, subtle, "2026-12-26T03:06:00.000Z"),
  ]);
  const result = await verifyCoSigned(signed, subtle, null);
  const file = slipFile(signed, result, receiptApprovals(signed, result));
  assert.equal(file.checkedHere.bothSignaturesValid, true);
  assert.equal(file.checkedHere.differentKeys, 2);
  assert.equal(file.approvals.length, 2);
  assert.ok(file.approvals.every((one) => one.publicKey && one.signature), "both keys and both signatures");
  assert.deepEqual(file.slip, slip);
  assert.equal(file.howToCheckItYourself.length, 4);
  assert.match(file.howToCheckItYourself.join(" "), /keys sorted at every level/);
  assert.match(file.howToCheckItYourself.join(" "), /ECDSA P-256, SHA-256/);
});

test("the slip carries its limits, not only the claim", () => {
  const file = slipFile(null, null, null);
  assert.equal(file.limits.length, 5);
  assert.match(file.limits.join(" "), /two keys, not two people/);
  assert.match(file.limits.join(" "), /never sees the request/);
  assert.match(file.limits.join(" "), /no taking one back/);
});

test("the slip says plainly that no study asks for it", () => {
  const file = slipFile(null, null, null);
  assert.match(file.notRequiredByAnyone, /No study asks for a slip like this/);
  assert.match(file.notRequiredByAnyone, /minimal information needed to check the inclusion criteria/);
  assert.match(file.notRequiredByAnyone, /proposes, not a requirement it meets/);
});

test("the slip says where this already exists, so the entry never claims the idea is new", () => {
  // One family has had a second approver since 2013, by federal agreement and committee.
  // Claiming to have invented it is the one mistake a judge would check in a minute.
  const file = slipFile(null, null, null);
  assert.match(file.whereThisAlreadyExists, /The idea is not new/);
  assert.match(file.whereThisAlreadyExists, /Henrietta Lacks/);
  assert.match(file.whereThisAlreadyExists, /two of the six/);
  assert.match(file.whereThisAlreadyExists, /7 August 2013/);
  assert.match(file.whereThisAlreadyExists, /no committee/);
});

test("nothing in this project claims a study asks for a slip, or that this is the first of its kind", () => {
  // The claim "what a study asks for before it will talk to you" was made once, in the
  // build thread, and withdrawn against the NIH's own guidance. It stays withdrawn.
  const read = (name) => readFileSync(new URL(`../${name}`, import.meta.url), "utf8");
  for (const name of ["referral-slip.js", "cosign.js", "cosign.html", "index.html", "README.md"]) {
    const text = read(name);
    // The denial has to be allowed and the claim refused, and they share most of their
    // words, so what is excluded is the form that follows a "no".
    for (const claim of [/(?<!\bno )stud(?:y|ies) (?:asks?|requires?|wants?|needs?) (?:a |this |the )?(?:referral )?slip/i, /first of its kind/i, /nobody has (?:ever )?(?:done|built) this/i, /no one else has/i]) {
      assert.ok(!claim.test(text), `${name} makes a claim this project cannot stand behind: ${claim}`);
    }
  }
});

test("the slip is said to the person whose result it is without mangling the sentence", () => {
  // A live walk showed a visitor "It says you does not meet the gene rule for
  // NCT05926271", because a page wrote "It says you " in front of a third-person
  // sentence. One fact, two wordings, neither spliced from the other.
  const yes = slipOf("gene_rules_met");
  // This page builds no not-met slip any more, but one can still arrive from elsewhere,
  // so the wording is held to reading right for both.
  const no = { ...yes, saysOfTheHolder: "does not meet the gene rule for NCT05926271", meetsRule: false };
  assert.equal(saysOfYou(yes), "you meet the gene rule for NCT05926271");
  assert.equal(saysOfYou(no), "you do not meet the gene rule for NCT05926271");
  assert.equal(yes.meetsRule, true);
  assert.equal(no.meetsRule, false);
  // And both read as whole sentences after the words the page puts in front of them.
  for (const slip of [yes, no]) {
    const sentence = `It says ${saysOfYou(slip)}, and nothing else.`;
    assert.doesNotMatch(sentence, /\byou does\b|\byou meets\b|\byou says\b/);
  }
});

test("the page never puts its own subject in front of the slip's third-person sentence", () => {
  const code = readFileSync(new URL("../script.js", import.meta.url), "utf8");
  assert.doesNotMatch(code, /It says you \$\{/, "that splice is what produced \"you does not meet\"");
  assert.match(code, /It says \$\{escapeHtml\(saysOfYou\(slip\)\)\}/);
});

test("the end of a run marks its lead button, so the slip is not the least of three", () => {
  // Every button on the end screen was drawn grey, so "Make a referral slip" sat beside
  // "How to check this page yourself" looking like the smaller of the two.
  const code = readFileSync(new URL("../script.js", import.meta.url), "utf8");
  // finish gained a third parameter when the slip needed Share and Copy buttons that
  // survive being pressed; what this check is about, the lead button, is unchanged.
  const finish = /  finish\(html, extra = \[\][^)]*\) \{[\s\S]*?\n  \},/.exec(code);
  assert.ok(finish, "the demo should keep one place that ends a run");
  assert.match(finish[0], /choice\.primary \? "btn-primary" : "btn-reset"/);
  const offer = /  slipOffer\(\) \{[\s\S]*?\n  \},/.exec(code);
  assert.match(offer[0], /primary: true/, "and the slip should be the one marked");
});
