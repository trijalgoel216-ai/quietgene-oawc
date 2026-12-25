// Every rule a study states about a gene has to be answered. Dropping one silently is how
// a pre-screen tells somebody they fit a study that excludes them, so each case here is a
// verdict that was wrong before and the reason sentence that goes with it.
import test from "node:test";
import assert from "node:assert/strict";
import { comparePrescreen } from "../prescreen.js?v=12";

const verdict = (code, markers) => comparePrescreen(code, markers).verdict;
const saysOf = (code, markers) => comparePrescreen(code, markers).genes.map((g) => g.says).join(" ");

test("a variant exclusion still counts when the same gene also has a phenotype rule", () => {
  const code = "NCT00000001 CYP2C19 in:normal,rapid var-ex:pathogenic";
  const you = [{ gene: "CYP2C19", phenotype: "Normal Metabolizer", report: "two_pathogenic" }];
  assert.equal(verdict(code, you), "gene_rules_not_met");
  assert.match(saysOf(code, you), /excludes pathogenic/);
});

test("an exon exclusion still counts when the same gene also has a phenotype rule", () => {
  const code = "NCT00000001 CYP2C19 in:normal exon-ex:5-7";
  const you = [{ gene: "CYP2C19", phenotype: "Normal Metabolizer", exon: 6 }];
  assert.equal(verdict(code, you), "gene_rules_not_met");
});

test("a rule this passport cannot answer is cannot_tell, even beside a phenotype rule that fits", () => {
  const code = "NCT00000001 CYP2C19 ex:poor var-in:biallelic";
  assert.equal(verdict(code, [{ gene: "CYP2C19", phenotype: "Normal Metabolizer" }]), "cannot_tell");
});

test("an exon rule with no exon on the report is cannot_tell, and the sentence names the exon", () => {
  const code = "NCT00000001 DMD var-in:a_variant_of_any_kind exon-in:44-44";
  const you = [{ gene: "DMD", report: "one_pathogenic" }];
  assert.equal(verdict(code, you), "cannot_tell");
  assert.match(saysOf(code, you), /exon 44/);
  assert.doesNotMatch(saysOf(code, you), /44-44/);
});

test("two pathogenic variants excluded does not exclude one pathogenic variant", () => {
  const code = "NCT00000001 GJB2 var-ex:biallelic,pathogenic";
  assert.equal(verdict(code, [{ gene: "GJB2", report: "one_pathogenic" }]), "gene_rules_met");
  assert.equal(verdict(code, [{ gene: "GJB2", report: "two_pathogenic" }]), "gene_rules_not_met");
});

test("heterozygous or homozygous pathogenic variants asks for either number of copies", () => {
  const code = "NCT00000001 GJB2 var-in:heterozygous,biallelic,pathogenic";
  assert.equal(verdict(code, [{ gene: "GJB2", report: "one_pathogenic" }]), "gene_rules_met");
  assert.equal(verdict(code, [{ gene: "GJB2", report: "two_pathogenic" }]), "gene_rules_met");
  assert.equal(verdict(code, [{ gene: "GJB2", report: "none_found" }]), "gene_rules_not_met");
});

test("a plain exclusion of one finding still excludes, and unrelated exclusions stay independent", () => {
  assert.equal(verdict("NCT00000001 GJB2 var-ex:pathogenic", [{ gene: "GJB2", report: "one_pathogenic" }]), "gene_rules_not_met");
  assert.equal(
    verdict("NCT00000001 GJB2 var-ex:pathogenic,germline", [{ gene: "GJB2", report: "one_pathogenic", source: "somatic" }]),
    "gene_rules_not_met",
  );
});

test("a gene with no result in the passport is cannot_tell, whichever kind of rule the study states", () => {
  assert.equal(verdict("NCT00000001 GJB2 var-in:pathogenic", []), "cannot_tell");
  assert.equal(verdict("NCT00000001 DMD exon-in:44-44", []), "cannot_tell");
  assert.equal(verdict("NCT00000001 CYP2C19 ex:poor", []), "cannot_tell");
});

test("where several rules speak, the reason keeps every sentence", () => {
  const says = saysOf("NCT00000001 CYP2C19 in:normal var-ex:pathogenic", [
    { gene: "CYP2C19", phenotype: "Normal Metabolizer", report: "two_pathogenic" },
  ]);
  assert.match(says, /excludes pathogenic/);
  assert.match(says, /Normal Metabolizer/);
});
