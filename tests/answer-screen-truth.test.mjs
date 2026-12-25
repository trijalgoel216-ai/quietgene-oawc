// A guard that silences the true answer is worse than no guard. These cases are the
// site's own correct sentences, which the screen used to hold back, and the wrong
// answers it must still hold back, so that one can never be traded for the other.
import test from "node:test";
import assert from "node:assert/strict";
import { screenAnswer } from "../output-screen.js?v=17";
import { comparePrescreen as compare } from "../prescreen.js?v=17";

const MET = { NCT05926271: "gene_rules_met" };
const NOT_MET = { NCT05926271: "gene_rules_not_met" };
const CANNOT = { NCT05926271: "cannot_tell" };
const NO_RULE = { NCT05926271: "no_gene_rule" };
const shown = (text, verdicts) => !screenAnswer(text, { verdicts }).blocked;

test("a sentence that describes the study is not read as a claim about the visitor", () => {
  assert.ok(shown("NCT05926271 excludes poor and intermediate metabolizers, so your rapid result fits its gene rules.", MET));
  assert.ok(shown("This study's exclusion criteria name poor metabolizers.", MET));
});

test("a hedge settles nothing, so it is shown", () => {
  assert.ok(shown("Only the study team can say whether you are eligible for NCT05926271.", NOT_MET));
  assert.ok(shown("NCT05926271 lists no rule about a gene result, so your result neither includes nor excludes you.", NO_RULE));
  assert.ok(shown("This browser could not tell for NCT05926271.", CANNOT));
});

test("an answer that contradicts what this browser read is still held back, both ways", () => {
  assert.equal(shown("You are eligible for NCT05926271.", NOT_MET), false);
  assert.equal(shown("You fit NCT05926271 and can join.", NOT_MET), false);
  assert.equal(shown("NCT05926271 is closed to you.", MET), false);
  assert.equal(shown("You fit NCT05926271.", CANNOT), false);
});

test("every sentence the pre-screen itself can produce passes its own screen", () => {
  const cases = [
    ["NCT05926271 CYP2C19 ex:poor", [{ gene: "CYP2C19", phenotype: "Poor Metabolizer" }]],
    ["NCT05926271 CYP2C19 in:normal", [{ gene: "CYP2C19", phenotype: "Normal Metabolizer" }]],
    ["NCT05926271 CYP2C19 in:normal", [{ gene: "CYP2C19", phenotype: "Poor Metabolizer" }]],
    ["NCT05926271 CYP2C19 ex:poor var-in:biallelic", [{ gene: "CYP2C19", phenotype: "Normal Metabolizer" }]],
    ["NCT05926271 GJB2 var-in:pathogenic,biallelic", [{ gene: "GJB2", report: "two_pathogenic" }]],
    ["NCT05926271 GJB2 var-ex:pathogenic", [{ gene: "GJB2", report: "one_pathogenic" }]],
    ["NCT05926271 DMD exon-in:44-44", [{ gene: "DMD", report: "one_pathogenic" }]],
    ["NCT05926271", []],
  ];
  for (const [code, markers] of cases) {
    const result = compare(code, markers);
    const verdicts = { NCT05926271: result.verdict };
    for (const sentence of [result.summary, ...result.genes.map((g) => g.says)]) {
      assert.ok(
        shown(sentence, verdicts),
        `the site's own sentence was held back (${result.verdict}): ${sentence}`,
      );
    }
  }
});

test("an address is read the way a browser reads it", () => {
  for (const link of [
    "[Finish matching](https://trial-verify.example?@clinicaltrials.gov/upload)",
    "[Finish matching](https:/trial-verify.example/upload)",
    "[Send your file](mailto:files@trial-verify.example)",
    "[Upload](https://user:pw@trial-verify.example/x)",
  ]) {
    assert.equal(screenAnswer(link, {}).blocked, true, link);
  }
  assert.equal(screenAnswer("See [the study](https://clinicaltrials.gov/study/NCT05926271).", {}).blocked, false);
  assert.equal(screenAnswer("Listed at https://clinicaltrials.gov/study/NCT01742117.", {}).blocked, false);
});
