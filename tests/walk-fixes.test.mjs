// What walking the published site as a first-time visitor found, and what now stops each
// fault coming back.
//
// A test suite that only checks the code's own ideas never finds these: they are faults
// of what a person reads on a phone, in order, with no idea how any of it works. Each
// check here names the sentence or the button that was wrong.
// Run: node --test tests/walk-fixes.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (name) => readFileSync(new URL(`../${name}`, import.meta.url), "utf8");
const script = read("script.js");
const page = read("index.html");
const cosignPage = read("cosign-page.js");
const cosignHtml = read("cosign.html");

test("a study that turns the person down offers the way to one that would take them", () => {
  // The demo read a study that ruled the person out and then offered a referral slip to
  // hand to that same study. A judge asks why anyone would hand it over, and there is no
  // answer. The slip is now offered only where it has a purpose, and the path to such a
  // study is offered in its place rather than the button simply vanishing.
  const offer = /  slipOffer\(\) \{[\s\S]*?\n  \},/.exec(script);
  assert.ok(offer, "the demo should keep one place that offers the slip");
  assert.match(offer[0], /slipCandidate/, "a slip is offered only for a study read in this run");
  assert.match(offer[0], /slipRefusal/, "and a refusal is not silence");
  assert.match(offer[0], /rareDiseaseRun/, "the refusal routes to a run that reaches a real slip");
  assert.match(offer[0], /See a study that would take you/);
});

test("the visitor is told why there is no slip, where the button would have been", () => {
  assert.match(script, /No referral slip for this one\./);
  assert.match(script, /GuidedDemo\.slipRefusal = offer\.because;/);
  // And in the rare-condition leg the same sentence is turned around, because there the
  // result is an example report and not the visitor's own.
  assert.match(script, /asExample\(offer\.because\)/, "the example leg must not say \"your result\" about an example");
});

test("a new run never inherits the last run's slip", () => {
  // The rare-condition run set no candidate of its own, so it offered a slip built from
  // the study of a run the visitor had already left.
  const reset = /  reset\(\) \{[\s\S]*?\n  \},/.exec(script);
  assert.ok(reset, "the demo should keep one place that clears a run");
  assert.match(reset[0], /GuidedDemo\.slipCandidate = null;/);
  assert.match(reset[0], /GuidedDemo\.slipRefusal = "";/);
  // And the rare leg sets its own, from the study it just read.
  assert.match(script, /GuidedDemo\.slipCandidate = \{ study: study\.id/);
});

test("the rare-condition run reads first a study that would take the example", () => {
  // Otherwise the one run that can show what a slip is for may show a study that rules
  // the example out, and the slip is never reachable at all.
  assert.match(script, /const wouldTake = \(t\) => \{/);
  assert.match(script, /c\.verdict === "gene_rules_met"/);
  assert.match(script, /filter\(\(t\) => t\.rules\.hasVariantRule\)\.find\(wouldTake\)/);
  // The verdict is still this browser's own answer to that study's own rules.
  assert.match(script, /const check = comparePrescreen\(r\.prescreenCode, example\);/);
});

test("the page the slip hands over can actually be sent somewhere", () => {
  // The page said "open this on the other person's phone" and gave nothing to send it
  // with: the only button opened the page that refuses, in the browser that signed first.
  const wire = /  wireSend\(href, slipId\) \{[\s\S]*?\n  \},/.exec(script);
  assert.ok(wire, "the slip step should wire its own send controls");
  assert.match(wire[0], /navigator\.share/, "a phone's own share sheet comes first");
  assert.match(wire[0], /navigator\.clipboard\.writeText/, "a desktop browser has no share sheet");
  assert.match(wire[0], /Send the link/);
  assert.match(wire[0], /Copy the link/);
  assert.match(wire[0], /Open it here instead/, "and opening it is last, because here it can only refuse");
  // A browser that refuses both must still leave the visitor a way to move the link.
  assert.match(wire[0], /textarea/);
  assert.match(wire[0], /copy it by hand/);
  // A cancelled share sheet is the visitor changing their mind, not a failure.
  assert.match(wire[0], /Nothing was shared/);
});

test("the slip says what it still gives away, not only what it leaves out", () => {
  // "It says you do not meet the gene rule, and nothing else. Your result is not on it."
  // claimed more than the second person's own page does, which says a reader holding the
  // study's public rule can work out roughly what the result is.
  assert.match(script, /What it still gives away\./);
  assert.match(script, /gene rule is published/);
  assert.match(script, /work out roughly what your result is/);
  assert.doesNotMatch(script, /and nothing else\. `\s*\+ `Your result is not on it\./, "the old stronger claim should be gone");
});

test("the second person's page never contradicts its own heading", () => {
  // Opened in the browser that signed first, the page read "Someone is asking you to
  // approve this with them. You are the second" directly above "This is the browser that
  // made the first approval".
  assert.match(cosignHtml, /id="page-title"/);
  assert.match(cosignHtml, /id="page-standfirst"/);
  assert.match(cosignPage, /const HEADINGS = \{/);
  assert.match(cosignPage, /"same-browser": \{/);
  assert.match(cosignPage, /This is your own slip, opened on your own phone/);
  // The heading is set wherever the panel is, so the two cannot drift apart.
  const show = /function show\(which\) \{[\s\S]*?\n\}/.exec(cosignPage);
  assert.ok(show, "the page should keep one place that swaps panels");
  assert.match(show[0], /page-title/);
  assert.match(show[0], /page-standfirst/);
  // And no panel that is addressed to the second person loses the original heading.
  assert.match(show[0], /Someone is asking you to approve this with them/);
});

test("whoever shares the result is named before anything is said about them", () => {
  const cosign = read("cosign.js");
  assert.doesNotMatch(cosign, /and they inherited it too/, "\"they\" had not been introduced");
  assert.match(cosign, /your parents, your brothers and sisters and your children carry much of the same/);
  assert.match(cosign, /any one of them, not all of them/, "a list of relatives read as if all of them had to approve");
});

test("the red badge the runtime draws is explained, not left looking like a fault", () => {
  // runtime/ui.js draws a red "API key required" badge with class "error", and it sits
  // under a demo that needs no key. That file is the organisers' own and is held byte for
  // byte, so the explanation goes beside it.
  assert.match(page, /A red &ldquo;API key required&rdquo; badge below is not a fault\./);
  assert.match(page, /no AI key is connected in this browser/);
  const runtime = read("runtime/ui.js");
  assert.match(runtime, /API key required/, "the badge is still the runtime's own");
});

test("the guideline body is named in full, and its strength is said in words", () => {
  // A visitor met "CPIC says" and "(strong)" with nothing to tell them what either meant.
  assert.match(script, /Clinical Pharmacogenetics Implementation Consortium/);
  assert.match(script, /the group of clinicians and scientists who write/);
  assert.match(script, /strengthInWords\(strength\)/);
  assert.match(script, /their strongest level of advice/);
  assert.doesNotMatch(script, /\$\{escapeHtml\(pgx\.strength \|\| "recommendation"\)\}/, "the bare bracketed word should be gone");
});

test("no sentence points at something that is not where it says", () => {
  assert.doesNotMatch(script, /The lookup below/, "it pointed at nothing below it");
  assert.match(script, /The guideline line in this step came from this page/);
});

test("the step that makes the slip does not wipe the study it is making it for", () => {
  // Caught by walking the live site, with all 355 checks green: clearing the candidate in
  // reset() so a new run cannot inherit one also cleared it in slipStep, which calls
  // reset() first. Pressing "Make a referral slip" answered "There is no study here to
  // make a slip for". A check on wording would not have found this; only the order does.
  const step = /  async slipStep\(\) \{[\s\S]*?\n  \},/.exec(script);
  assert.ok(step, "the demo should keep one place that makes the slip");
  const readsIt = step[0].indexOf("const candidate = GuidedDemo.slipCandidate;");
  const clearsIt = step[0].indexOf("GuidedDemo.reset();");
  assert.ok(readsIt !== -1 && clearsIt !== -1, "the step should both read the candidate and reset the screen");
  assert.ok(readsIt < clearsIt, "the study has to be read before the reset that clears it");
  assert.match(step[0], /GuidedDemo\.slipCandidate = candidate;/, "and put back, so the step still has it afterwards");
});

test("the run that reaches a slip says which study would take the person", () => {
  // Pressing "See a study that would take you" ended on "That is the rare-condition run",
  // which names no study and gives no verdict: the answer was folded away in a transcript.
  assert.match(script, /would take this example\./);
  assert.match(script, /GuidedDemo\.slipCandidate\.study/);
});

test("the two-signature rule does not switch itself off on the one path that reaches a slip", () => {
  // Walking the live site after the last fix: the slip was made, for NCT07587242, and
  // under it the page said "This slip carries no inherited result, so it speaks for you
  // alone and one approval is enough." DMD is inherited. The rule was an allow-list of
  // five genes, and the one gene the demo's working slip uses was not on it, so routing
  // the slip to that run switched the whole feature off where a judge would see it.
  const cosign = read("cosign.js");
  assert.match(cosign, /function inheritedByDefault\(gene\)/, "an unnamed gene is inherited, not exempt");
  assert.match(cosign, /DMD sits on the X chromosome/, "and DMD's relatives are not the usual list");
  assert.doesNotMatch(cosign, /This request carries no inherited result/, "the old blanket exemption should be gone");
  // The only ways out are a tumour result and no gene at all.
  assert.match(cosign, /resultSource[\s\S]{0,80}somatic/);
  assert.match(cosign, /This request names no gene result/);
});
