// The badge is meant to be dropped onto someone else's page, so what it claims about
// what leaves the browser has to be exactly true in each case, and the host page's own
// text has to be unable to reach innerHTML as markup.
import test from "node:test";
import assert from "node:assert/strict";
import { esc, plan, questionsFor, markersFrom, badgeHtml, codeFromRegistry } from "../prescreen-badge.js";

const el = (attrs) => ({
  attrs,
  getAttribute(name) { return name in this.attrs ? this.attrs[name] : null; },
});

test("a prescreenCode on the page means nothing leaves at all", () => {
  const intent = plan(el({ "data-prescreen-code": "NCT07627971 GJB2 var-in:biallelic,pathogenic" }));
  assert.equal(intent.source, "code");
  assert.match(intent.leaves, /Nothing leaves this browser/);
});

test("an NCT id says plainly that ClinicalTrials.gov learns which study is shown", () => {
  const intent = plan(el({ "data-prescreen-nct": "NCT05926271" }));
  assert.equal(intent.source, "registry");
  assert.match(intent.leaves, /tells it which study/);
  // The claim that matters most: the visitor's own answers are not in that request.
  assert.match(intent.leaves, /not sent anywhere/);
});

test("a code that parses wins over an id, so the quieter route is preferred", () => {
  const intent = plan(el({
    "data-prescreen-code": "NCT07627971 GJB2 var-in:biallelic,pathogenic",
    "data-prescreen-nct": "NCT05926271",
  }));
  assert.equal(intent.source, "code");
});

test("rubbish in the attributes names no study rather than guessing one", () => {
  assert.equal(plan(el({ "data-prescreen-nct": "NCT123" })), null);
  assert.equal(plan(el({ "data-prescreen-code": "hello" })), null);
  assert.equal(plan(el({})), null);
});

test("a code with a bad id still falls back to the valid NCT attribute", () => {
  const intent = plan(el({ "data-prescreen-code": "not a code", "data-prescreen-nct": "NCT05926271" }));
  assert.equal(intent.source, "registry");
});

test("the questions follow the kind of rule the study actually wrote", () => {
  assert.deepEqual(
    questionsFor("NCT05926271 CYP2C19 in:normal,rapid ex:poor"),
    [{ gene: "CYP2C19", kind: "phenotype" }]
  );
  assert.deepEqual(
    questionsFor("NCT07627971 GJB2 var-in:biallelic,pathogenic"),
    [{ gene: "GJB2", kind: "report" }]
  );
});

test("unanswered questions become no marker, not a guessed one", () => {
  const questions = [{ gene: "CYP2C19", kind: "phenotype" }, { gene: "GJB2", kind: "report" }];
  assert.deepEqual(markersFrom(questions, ["", ""]), []);
  assert.deepEqual(markersFrom(questions, ["Poor Metabolizer", ""]), [
    { gene: "CYP2C19", phenotype: "Poor Metabolizer", genotype: "" },
  ]);
});

test("the host page's text cannot smuggle markup into the badge", () => {
  const html = badgeHtml({
    heading: '<img src=x onerror="alert(1)">',
    leaves: "x",
    questions: [{ gene: "<script>bad()</script>", kind: "report" }],
  });
  assert.doesNotMatch(html, /<img src=x/);
  assert.doesNotMatch(html, /<script>bad/);
  assert.match(html, /&lt;script&gt;bad/);
  assert.equal(esc('<a href="x">'), "&lt;a href=&quot;x&quot;&gt;");
});

test("the verdict is shown with the sentence that it was checked here", () => {
  const html = badgeHtml({
    heading: "h", leaves: "l", questions: [],
    result: { verdict: "gene_rules_not_met", genes: [{ says: "Your GJB2 report does not say that." }] },
  });
  assert.match(html, /do not fit this study/);
  assert.match(html, /Your answers were not sent anywhere/);
});

test("a registry failure says nothing about the visitor was sent", async () => {
  await assert.rejects(
    () => codeFromRegistry("NCT05926271", async () => ({ ok: false, status: 503 })),
    /503/
  );
});

test("a study with no gene rule asks nothing and claims nothing", () => {
  assert.deepEqual(questionsFor("NCT05926271"), []);
  const html = badgeHtml({ heading: "h", leaves: "l", questions: [], result: { verdict: "no_gene_rule", genes: [] } });
  assert.match(html, /names no gene rule to check/);
});

test("a bar the check cannot answer is shown, not swallowed by a clean verdict", () => {
  const html = badgeHtml({
    heading: "h", leaves: "l", questions: [],
    result: {
      verdict: "gene_rules_met",
      summary: "Your gene results fit NCT07627971's gene rules.",
      genes: [{ says: "Your GJB2 report says biallelic and pathogenic." }],
      barsToAsk: [{ bar: "a gene therapy already received", means: "People who have had a gene therapy before cannot usually join this study." }],
      stillToCheck: "This study also sets 1 bar that nothing in this browser can answer.",
      eligibilityUrl: "https://clinicaltrials.gov/study/NCT07627971#participation-criteria",
    },
  });
  assert.match(html, /a bar this check cannot answer/);
  assert.match(html, /gene therapy already received/);
  assert.match(html, /nothing in this browser can answer/);
  assert.match(html, /clinicaltrials\.gov\/study\/NCT07627971/);
});

test("the verdict names the study, so a badge on another page is not anonymous", () => {
  const html = badgeHtml({
    heading: "h", leaves: "l", questions: [],
    result: { verdict: "gene_rules_met", summary: "Your gene results fit NCT07627971's gene rules.", genes: [] },
  });
  assert.match(html, /NCT07627971/);
});
