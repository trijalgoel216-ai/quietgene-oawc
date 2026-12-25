// The badge is meant to be dropped onto someone else's page, so what it claims about
// what leaves the browser has to be exactly true in each case, and the host page's own
// text has to be unable to reach innerHTML as markup.
import test from "node:test";
import assert from "node:assert/strict";
import { esc, plan, questionsFor, markersFrom, badgeHtml, codeFromRegistry } from "../prescreen-badge.js?v=11";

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
  // What the badge can promise is that IT sends nothing. It cannot promise anything
  // about the page it was dropped into, which is ordinary script on the same document.
  assert.match(html, /This check sends nothing\. The page around it can see what you choose\./);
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

test("a study with no GENETIC intervention claims nothing", async () => {
  const { geneticKind } = await import("../prescreen.js");
  assert.deepEqual(geneticKind([{ type: "DRUG", name: "Clopidogrel" }]), { isGeneTherapy: false, geneticKind: "" });
  assert.deepEqual(geneticKind(), { isGeneTherapy: false, geneticKind: "" });
});

test("the shared rule marks every real therapy in the fixture and no test", async () => {
  // 138 intervention names that recruiting studies really file under GENETIC, read from
  // ClinicalTrials.gov on 24 Dec 2026 and labelled by hand on the TrialRules side. Both
  // sites run the same rule, so both are held to the same names.
  const { isGeneOrCellTherapy } = await import("../prescreen.js");
  const { readFileSync } = await import("node:fs");
  const data = JSON.parse(readFileSync(new URL("./fixtures/genetic-interventions.json", import.meta.url), "utf8"));
  assert.equal(data.therapy.length + data.notTherapy.length, 138);
  for (const { nctId, name } of data.therapy) {
    assert.equal(isGeneOrCellTherapy([{ type: "GENETIC", name }]), true, `${nctId} ${name} should be a therapy`);
  }
  for (const { nctId, name } of data.notTherapy) {
    assert.equal(isGeneOrCellTherapy([{ type: "GENETIC", name }]), false, `${nctId} ${name} should not be a therapy`);
  }
});

test("a gene therapy filed as an ordinary drug is marked by its USAN name", async () => {
  const { geneticKind } = await import("../prescreen.js");
  // NCT07542314 files ELEVIDYS as a DRUG (ClinicalTrials.gov, 24 Dec 2026).
  assert.equal(geneticKind([{ type: "DRUG", name: "ELEVIDYS", otherNames: ["Delandistrogene moxeparvovec-rokl", "SRP-9001"] }]).isGeneTherapy, true);
  assert.equal(geneticKind([{ type: "BIOLOGICAL", name: "Tisagenlecleucel" }]).isGeneTherapy, true);
  assert.equal(geneticKind([{ type: "BIOLOGICAL", name: "Onasemnogene abeparvovec" }]).isGeneTherapy, true);
  for (const name of ["Glucocorticoids", "Aspirin", "Ticagrelor", "Placebo", "Clopidogrel"]) {
    const r = geneticKind([{ type: "DRUG", name }]);
    assert.equal(r.isGeneTherapy, false, name);
    assert.equal(r.geneticKind, "", `${name} should not mark the study as genetic at all`);
  }
  // A code name alone, filed as a drug rather than as genetic, says too little.
  assert.equal(geneticKind([{ type: "DRUG", name: "ABC-123" }]).isGeneTherapy, false);
});

test("a genotype filed as the intervention is called a test, not a therapy", async () => {
  // NCT05262803 files the genotype it groups people by as its intervention, and
  // NCT06943586 files a genotype-guided test. Calling either a gene therapy would be a
  // real error to show a patient.
  const { geneticKind } = await import("../prescreen.js");
  assert.equal(geneticKind([{ type: "GENETIC", name: "CYP2C19*2/*3" }]).geneticKind, "genetic_test");
  assert.equal(
    geneticKind([{ type: "GENETIC", name: "CYP2C19 Genotype Guided DAPT (dual antiplatelet therapy)", otherNames: ["genotype guided antiplatelet treatment"] }]).geneticKind,
    "genetic_test"
  );
});

test("a brand name that says nothing is not guessed at", async () => {
  // HEMGENIX is a gene therapy, listed by brand name only. Nothing in the name says so,
  // and inventing a rule for one brand would not hold for the next one.
  const { geneticKind } = await import("../prescreen.js");
  assert.equal(geneticKind([{ type: "GENETIC", name: "HEMGENIX" }]).geneticKind, "unclear");
});

// ---- How much of a study's own criteria a person would have to read. ----
//
// The demo puts the registry's unchanged answer beside what this page did with the same
// record. The "you would read N words" half of that is only honest if N comes from the
// record and is left out when the record carries no criteria text.

test("a study's criteria are counted from the record, not estimated", async () => {
  const { readStudy } = await import("../prescreen.js");
  const study = {
    protocolSection: {
      identificationModule: { nctId: "NCT05926271", briefTitle: "A study" },
      eligibilityModule: {
        eligibilityCriteria: "Inclusion Criteria:\n* CYP2C19 extensive or ultra-rapid metabolizer\n\nExclusion Criteria:\n* CYP2C19 poor or intermediate metabolizer",
      },
    },
  };
  const read = readStudy(study);
  assert.equal(read.criteriaWords, 16, "it should count the words the registry wrote");
  assert.ok(read.geneticRules.length > 0, "and still read the gene rule out of them");
});

test("a study with no criteria text claims no word count", async () => {
  const { readStudy } = await import("../prescreen.js");
  for (const eligibilityModule of [{}, { eligibilityCriteria: "" }, { eligibilityCriteria: "   " }]) {
    const read = readStudy({
      protocolSection: { identificationModule: { nctId: "NCT00000001" }, eligibilityModule },
    });
    assert.equal(read.criteriaWords, 0, "nothing to read means nothing to claim");
  }
});
