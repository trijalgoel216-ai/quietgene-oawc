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

// ClinicalTrials.gov files genotyping under the same intervention type as gene therapy,
// so these cases come from real recruiting studies read on 24 Dec 2026.
test("a genotyping study is not called a gene therapy", async () => {
  const { geneticKind } = await import("../prescreen.js");
  // NCT06943586, "Pharmacogenomics in Stroke: Feasibility of CYP2C19 Testing".
  const guided = geneticKind([{ type: "GENETIC", name: "CYP2C19 Genotype Guided DAPT (dual antiplatelet therapy)" }]);
  assert.equal(guided.geneticKind, "genetic_test");
  assert.equal(guided.isGeneTherapy, false);
  // NCT05262803 lists the genotype itself as the intervention.
  assert.equal(geneticKind([{ type: "GENETIC", name: "CYP2C19*2/*3" }]).geneticKind, "genetic_test");
});

test("a real gene therapy is still called one, even beside a genotype", async () => {
  const { geneticKind } = await import("../prescreen.js");
  assert.equal(geneticKind([{ type: "GENETIC", name: "AAV9 gene transfer" }]).isGeneTherapy, true);
  assert.equal(geneticKind([{ type: "GENETIC", name: "Genotype-selected AAV gene therapy" }]).isGeneTherapy, true);
  assert.equal(geneticKind([{ type: "GENETIC", name: "Autologous CAR-T cells" }]).isGeneTherapy, true);
});

test("a product code alone is unclear, but the study's own title decides it", async () => {
  const { geneticKind } = await import("../prescreen.js");
  const bare = geneticKind([{ type: "GENETIC", name: "SRP-9001" }]);
  assert.equal(bare.geneticKind, "unclear");
  assert.equal(bare.isGeneTherapy, false);
  // NCT06138639, whose intervention is a product code and whose title says what it is.
  const titled = geneticKind([{ type: "GENETIC", name: "SGT-003" }], "A Study of SGT-003 Gene Therapy in Duchenne Muscular Dystrophy");
  assert.equal(titled.isGeneTherapy, true);
});

test("a title about testing does not turn a test into a therapy", async () => {
  const { geneticKind } = await import("../prescreen.js");
  const r = geneticKind(
    [{ type: "GENETIC", name: "CYP2C19 Genotype Guided DAPT (dual antiplatelet therapy)" }],
    "Pharmacogenomics in Stroke: Feasibility of CYP2C19 Testing"
  );
  assert.equal(r.geneticKind, "genetic_test");
});

test("a study with no GENETIC intervention claims nothing", async () => {
  const { geneticKind } = await import("../prescreen.js");
  assert.deepEqual(geneticKind([{ type: "DRUG", name: "Clopidogrel" }]), { isGeneTherapy: false, geneticKind: "" });
  assert.deepEqual(geneticKind(), { isGeneTherapy: false, geneticKind: "" });
});

test("a gene therapy filed as an ordinary drug is still called one", async () => {
  // ELEVIDYS (delandistrogene moxeparvovec) for Duchenne is filed as DRUG, not GENETIC,
  // so reading only the GENETIC interventions missed it entirely. The USAN stems are
  // assigned names, not a guess: a gene therapy ends in -gene, its vector in -vec, a
  // cell therapy in -cel. Found by the TrialNode side on 24 Dec 2026.
  const { geneticKind } = await import("../prescreen.js");
  const elevidys = geneticKind([{ type: "DRUG", name: "ELEVIDYS", otherNames: ["delandistrogene moxeparvovec"] }]);
  assert.equal(elevidys.isGeneTherapy, true);
  assert.equal(elevidys.geneticKind, "gene_or_cell_therapy");
  assert.equal(geneticKind([{ type: "BIOLOGICAL", name: "lisocabtagene maraleucel" }]).isGeneTherapy, true);
  assert.equal(geneticKind([{ type: "GENETIC", name: "onasemnogene abeparvovec" }]).isGeneTherapy, true);
});

test("an ordinary medicine is not turned into a gene therapy by the stem rule", async () => {
  const { geneticKind } = await import("../prescreen.js");
  for (const name of ["Aspirin 81mg", "Clopidogrel", "Placebo", "Simvastatin 20 mg", "Cancel visit"]) {
    const r = geneticKind([{ type: "DRUG", name }]);
    assert.equal(r.isGeneTherapy, false, `${name} should not read as a gene therapy`);
    assert.equal(r.geneticKind, "", `${name} marks the study as genetic at all`);
  }
});

test("a bare genotype under GENETIC stays a test, which is where the two readers differ", async () => {
  // NCT05262803's GENETIC intervention is named "CYP2C19*2/*3", read from
  // ClinicalTrials.gov on 24 Dec 2026. A reader that treats every GENETIC intervention
  // as a therapy unless its name says "test" calls this a gene therapy. This one asks
  // for a therapy word and finds a marker instead.
  const { geneticKind } = await import("../prescreen.js");
  const r = geneticKind([{ type: "GENETIC", name: "CYP2C19*2/*3" }], "Reduced Antithrombotic Strategy for High Bleeding Risk Patients");
  assert.equal(r.isGeneTherapy, false);
  assert.equal(r.geneticKind, "genetic_test");
});
