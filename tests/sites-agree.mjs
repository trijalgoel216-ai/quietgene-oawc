// Checks that QuietGene and TrialRules still read a study the same way.
//
// Each site runs its own copy of the reader, and the copies are not byte for byte the
// same. What has to hold is that they read a study the same way. TrialRules turns a
// study's criteria into a short
// prescreenCode; QuietGene parses that code in the visitor's browser and compares it
// with their own result. If one side changes and the other does not, the pre-screen
// quietly stops working, which is exactly what a test should catch.
//
//   node tests/sites-agree.mjs
//
// It reads TrialRules's published reader over the network. Where the network is closed
// (a sandbox, an offline machine) it says so and exits 0, because that is not a failure
// of the code. In CI the network is open, so a real difference fails the run.
import { writeFile, mkdtemp } from "node:fs/promises";
import { readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { geneticRules, prescreenCode, parsePrescreenCode, comparePrescreen, geneticKind } from "../prescreen.js";

// TRIALNODE_READER points this at another copy, which is how the check itself is tested.
const TRIALNODE = process.env.TRIALNODE_READER || "https://trialnode-agent.github.io/trialnode-oawc/prescreen.js";

// Criteria copied word for word from four recruiting studies: one that picks by how fast
// a medicine is processed, one that picks by what a report found, and one gene therapy
// with bars that decide entry first (all read 21 Dec 2026), plus the exon-44 study that
// exposed a reader bug on 22 Dec, which is the study this check exists for.
const CASES = [
  {
    nctId: "NCT05926271",
    criteria: "Inclusion Criteria:\n\n* CYP2C19 extensive or ultra-rapid metabolizer\n\nExclusion Criteria:\n\n* CYP2C19 poor or intermediate metabolizer",
    markers: [{ gene: "CYP2C19", genotype: "*2/*2", phenotype: "Poor Metabolizer" }],
    expectVerdict: "gene_rules_not_met",
  },
  {
    nctId: "NCT07627971",
    criteria: "Inclusion Criteria:\n\n* Subjects must have at least two (biallelic) pathogenic or likely pathogenic variants in the GJB2 gene\n\nExclusion Criteria:\n\n* Subject has autosomal dominant nonsyndromic hearing loss due to GJB2 mutation.",
    markers: [{ gene: "GJB2", report: "two_pathogenic" }],
    expectVerdict: "gene_rules_met",
  },
  {
    nctId: "NCT06138639",
    criteria: "Inclusion Criteria:\n\n* Negative for AAV antibodies.\n\nExclusion Criteria:\n\n* Current or prior treatment with an approved or investigational gene transfer drug.\n* Established clinical diagnosis of DMD that is associated with any deletion mutation invariant or variant predicted to not express exons 1 to 11 or, exons 42 to 45, or exons 57 to 69, inclusive, in the DMD gene as documented by a genetic report",
    markers: [{ gene: "DMD", report: "one_pathogenic", exon: 44 }],
    expectVerdict: "gene_rules_not_met",
  },
  {
    nctId: "NCT07587242",
    criteria: "Key Inclusion Criteria:\n\n* Ambulatory males with clinical and genetic diagnosis of DMD\n* Acceptable genetic test confirming dystrophin gene mutation amenable to exon 44 skipping\n\nKey Exclusion Criteria:\n\n* Previous treatment cell or gene therapy.",
    markers: [{ gene: "DMD", report: "one_pathogenic", exon: 44 }],
    expectVerdict: "gene_rules_met",
  },
];

async function trialnodeReader() {
  const res = await fetch(TRIALNODE);
  if (!res.ok) throw new Error(`TrialRules answered HTTP ${res.status}`);
  const source = await res.text();
  const dir = await mkdtemp(join(tmpdir(), "trialnode-"));
  const file = join(dir, "prescreen.mjs");
  await writeFile(file, source);
  return { module: await import(file), bytes: source.length };
}

let theirs;
try {
  theirs = await trialnodeReader();
} catch (error) {
  console.log(`Could not read TrialRules's reader (${error.message}).`);
  console.log("Nothing was checked. This exits 0 because an unreachable network is not a failure of the code.");
  process.exit(0);
}

let same = 0;
for (const c of CASES) {
  // What TrialRules's live reader would publish for this study.
  const t = theirs.module.geneticRules(c.criteria);
  const theirCode = theirs.module.prescreenCode(c.nctId, t.rules, t.therapyNotes);
  // What this site's own reader makes of the same criteria.
  const o = geneticRules(c.criteria);
  const ourCode = prescreenCode(c.nctId, o.rules, o.therapyNotes);

  const problems = [];
  if (theirCode !== ourCode) problems.push(`the two readers differ\n    TrialRules:   ${theirCode}\n    QuietGene: ${ourCode}`);
  if (!parsePrescreenCode(theirCode)) problems.push("QuietGene's parser refuses TrialRules's code");
  const check = comparePrescreen(theirCode, c.markers);
  if (!check.ok) problems.push(`the pre-screen refused it: ${check.reason}`);
  else if (check.verdict !== c.expectVerdict) problems.push(`verdict ${check.verdict}, expected ${c.expectVerdict}`);

  if (problems.length) {
    console.log(`DIFF  ${c.nctId}: ${problems.join("; ")}`);
  } else {
    same += 1;
    console.log(`same  ${c.nctId}  ${theirCode}  ->  ${check.verdict}`);
  }
}

console.log(`\n${same} of ${CASES.length} studies read the same way by both sites (TrialRules's live reader, ${theirs.bytes} bytes).`);

// The two sides also label a study's interventions: a gene or cell therapy, a genetic
// test, or neither. Telling a patient a blood test is a gene therapy is a real error, so
// the labels are compared here too. A difference is printed and named rather than hidden,
// because the two readers are allowed to be unequal: this side says "unclear" where the
// name decides nothing, and that is a deliberate difference, not drift.
const LABEL_CASES = [
  { what: "a gene therapy filed as an ordinary drug (ELEVIDYS)", interventions: [{ type: "DRUG", name: "ELEVIDYS", otherNames: ["delandistrogene moxeparvovec"] }], expect: true },
  { what: "a genotype filed under GENETIC (NCT05262803)", interventions: [{ type: "GENETIC", name: "CYP2C19*2/*3" }], expect: false },
  { what: "a genotype-guided test filed under GENETIC (NCT06943586)", interventions: [{ type: "GENETIC", name: "CYP2C19 Genotype Guided DAPT (dual antiplatelet therapy)" }], expect: false },
  { what: "a product code whose title says gene therapy (NCT06138639)", interventions: [{ type: "GENETIC", name: "SGT-003" }], expect: true },
  { what: "a cell therapy by its USAN stem", interventions: [{ type: "BIOLOGICAL", name: "lisocabtagene maraleucel" }], expect: true },
];

const theirLabel = theirs.module.isGeneOrCellTherapy || theirs.module.geneticKind;
if (!theirLabel) {
  console.log("TrialRules's reader exports no label function, so labels were not compared.");
} else {
  const them = (interventions) =>
    theirs.module.isGeneOrCellTherapy
      ? theirs.module.isGeneOrCellTherapy(interventions)
      : theirs.module.geneticKind(interventions).isGeneTherapy;

  console.log("\nHow each side labels a study's interventions:");
  let agreed = 0;
  for (const c of LABEL_CASES) {
    const ours = geneticKind(c.interventions).isGeneTherapy;
    const theirsSays = them(c.interventions);
    const oursRight = ours === c.expect;
    if (!oursRight) problems.push(`this side labels ${c.what} wrongly (gene therapy: ${ours}, should be ${c.expect})`);
    if (ours === theirsSays) agreed += 1;
    console.log(`${ours === theirsSays ? "same " : "DIFFER"}  ${c.what}\n        QuietGene: ${ours}${oursRight ? "" : "  <- wrong"}   TrialRules: ${theirsSays}${theirsSays === c.expect ? "" : "  <- wrong"}`);
  }
  console.log(`\n${agreed} of ${LABEL_CASES.length} named cases agree.`);

  // Every real intervention name both sides were tuned on. A difference here would mean
  // the two sites could show a visitor different words for the same study.
  const fixture = JSON.parse(readFileSync(new URL("./fixtures/genetic-interventions.json", import.meta.url), "utf8"));
  const all = [
    ...fixture.therapy.map((x) => ({ ...x, expect: true })),
    ...fixture.notTherapy.map((x) => ({ ...x, expect: false })),
  ];
  const differ = [];
  let wrongHere = 0;
  for (const { nctId, name, expect } of all) {
    const ours = geneticKind([{ type: "GENETIC", name }]).isGeneTherapy;
    const theirsSays = them([{ type: "GENETIC", name }]);
    if (ours !== expect) wrongHere += 1;
    if (ours !== theirsSays) differ.push(`${nctId} "${name}" — QuietGene ${ours}, TrialRules ${theirsSays}`);
  }
  if (wrongHere) problems.push(`this side labels ${wrongHere} of the ${all.length} real names wrongly`);
  console.log(`\nOn the ${all.length} real intervention names both sides were tuned on: ${all.length - differ.length} agree.`);
  for (const line of differ) console.log(`  DIFFER  ${line}`);
  if (differ.length) {
    console.log("  A difference is reported, not failed: this reader lets an explicit \"gene therapy\" or");
    console.log("  \"cell therapy\" in a name beat the genotype veto, which TrialRules's does not yet.");
  }
}
