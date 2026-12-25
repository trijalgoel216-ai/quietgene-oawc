// The reader's ways of reading a rule, compared with a visitor's result as this site
// does it, including the two newer code fields: allele-in/allele-ex and unclear.
// Run: node --test --test-force-exit tests/reader-terms.test.mjs
import assert from "node:assert/strict";
import test from "node:test";
import { GENES, geneticRules, prescreenCode, parsePrescreenCode, comparePrescreen } from "../prescreen.js";

const check = (text, markers) => {
  const r = geneticRules(text);
  return comparePrescreen(prescreenCode("NCT00000001", r.rules, r.therapyNotes), markers);
};
const POOR = [{ gene: "CYP2C19", phenotype: "Poor Metabolizer" }];

test("a line that says its people are excluded excludes them", () => {
  assert.equal(check("CYP2C19 poor metabolizers are excluded", POOR).verdict, "gene_rules_not_met");
});

test("a negation just before a result gives cannot_tell, never met", () => {
  assert.equal(check("Inclusion Criteria:\n* Participants who are not CYP2C19 poor metabolizers", POOR).verdict, "cannot_tell");
  const c = check("Inclusion Criteria:\n* No pathogenic variant in the GJB2 gene", [{ gene: "GJB2", report: "one_pathogenic" }]);
  assert.equal(c.verdict, "cannot_tell");
  assert.match(c.genes[0].says, /could not be read for certain/);
});

test("an unclear rule does not hide a definite miss from another line of the same gene", () => {
  const c = check("Inclusion Criteria:\n* CYP2C19 normal metabolizer\n* Not a CYP2C19 intermediate metabolizer", POOR);
  assert.equal(c.verdict, "gene_rules_not_met");
});

test("two pathogenic variants in one gene need two", () => {
  assert.equal(check("Inclusion Criteria:\n* Two pathogenic variants in the GJB2 gene", [{ gene: "GJB2", report: "one_pathogenic" }]).verdict, "gene_rules_not_met");
  assert.equal(check("Inclusion Criteria:\n* Two pathogenic variants in the GJB2 gene", [{ gene: "GJB2", report: "two_pathogenic" }]).verdict, "gene_rules_met");
});

test("an HLA line no longer makes the whole code unreadable", () => {
  const c = check("Exclusion Criteria:\n* CYP2C19 poor metabolizers\n* Documented carrier of HLA-B*57:01", POOR);
  assert.equal(c.ok, true);
  assert.equal(c.verdict, "gene_rules_not_met");
});

test("genes in a list share the phenotype", () => {
  const markers = [{ gene: "CYP2C19", phenotype: "Poor Metabolizer" }, { gene: "CYP2D6", phenotype: "Normal Metabolizer" }];
  assert.equal(check("Exclusion Criteria:\n* CYP2C19 or CYP2D6 poor metabolizers", markers).verdict, "gene_rules_not_met");
});

test("sections follow headings at the start of a line", () => {
  assert.equal(check("Inclusion:\n* CYP2C19 normal metabolizers\nExclusion:\n* CYP2C19 poor metabolizers", POOR).verdict, "gene_rules_not_met");
  assert.equal(check("Inclusion Criteria:\n* Meets none of the exclusion criteria below\n* CYP2C19 poor metabolizers\nExclusion Criteria:\n* Pregnancy", POOR).verdict, "gene_rules_met");
});

test("exon lists are lists, and the sentence names exons in words", () => {
  const a = check("Inclusion Criteria:\n* Confirmed DMD gene mutation in exons 45 or 53", [{ gene: "DMD", report: "one_pathogenic", exon: 50 }]);
  assert.equal(a.verdict, "gene_rules_not_met");
  assert.match(a.genes[0].says, /includes exons 45 and 53 only/);
  assert.equal(check("Inclusion Criteria:\n* Confirmed DMD gene mutation in exons 45, 51 and 53", [{ gene: "DMD", report: "one_pathogenic", exon: 51 }]).verdict, "gene_rules_met");
  const one = check("Inclusion Criteria:\n* Confirmed dystrophin gene mutation amenable to exon 44 skipping", [{ gene: "DMD", report: "one_pathogenic", exon: 45 }]);
  assert.match(one.genes[0].says, /includes exon 44 only/);
});

test("a phenotype word that describes something else makes no rule", () => {
  assert.equal(check("Inclusion Criteria:\n* CYP2C19 genotype determined by a rapid point-of-care test", POOR).verdict, "no_gene_rule");
});

test("a star-allele rule is passed on and answered cannot_tell, naming the alleles", () => {
  const c = check("Inclusion Criteria:\n* Carriers of the CYP2C19*2 or CYP2C19*3 allele", [{ gene: "CYP2C19", genotype: "*2/*2", phenotype: "Poor Metabolizer" }]);
  assert.equal(c.verdict, "cannot_tell");
  assert.match(c.genes[0].says, /\*2 and \*3 alleles/);
  const hla = check("Exclusion Criteria:\n* Documented carrier of HLA-B*57:01", []);
  assert.match(hla.genes[0].says, /HLA-B \*57:01 allele/);
});

test("the parser takes the new fields and nothing outside them", () => {
  assert.ok(parsePrescreenCode("NCT00000001 CYP2C19 allele-in:2,3,17 unclear:phenotype,variant"));
  assert.ok(parsePrescreenCode("NCT00000001 HLA-B allele-ex:57-01"));
  assert.equal(parsePrescreenCode("NCT00000001 CYP2C19 allele-in:*2"), null);
  assert.equal(parsePrescreenCode("NCT00000001 CYP2C19 unclear:anything"), null);
});

test("every gene the reader always knows makes a code this site can read", () => {
  for (const gene of GENES) {
    const r = geneticRules(`Inclusion Criteria:\n* ${gene} normal metabolizer\nExclusion Criteria:\n* ${gene} poor metabolizer\n* Documented ${gene}*2 carrier\n* Two pathogenic variants in the ${gene} gene`);
    const code = prescreenCode("NCT00000001", r.rules, r.therapyNotes);
    assert.ok(parsePrescreenCode(code), code);
  }
});
