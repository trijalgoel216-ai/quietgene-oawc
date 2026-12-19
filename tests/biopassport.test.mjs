// BioPassport's own checks: the outbound guard, the injection screen, the CPIC table,
// the raw DNA file reader and what the AI model may read. No AI provider is called.
// Run: node --test --test-force-exit tests/biopassport.test.mjs (the page keeps a timer)
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { readFileSync } from "node:fs";
import test from "node:test";
import { StubDocument } from "./stub_document.mjs";
import { StubOption } from "./stub_option.mjs";

globalThis.document = StubDocument.fromHtml(await readFile(new URL("../index.html", import.meta.url), "utf8"), "http://localhost:8080/");
globalThis.Option = StubOption;
for (const sel of [".chip[data-prompt], .chip[data-prompt-template]", ".chip[data-prompt-template]"]) document.provide(sel, []);
const { App } = await import("../script.js");
const { cpicRule, readRawGenotypes, callFromGenotypes } = await import("../cpic.js");

test("every security test case passes", () => {
  for (const row of App.runSafetyTests()) assert.ok(row.pass, `${row.name}: ${row.outcome}`);
});

test("the AI model never reads the name, alias or token value", () => {
  const seen = JSON.stringify(App.page.getState());
  for (const secret of ["Elena", "User-8841", "TOK-BIO"]) assert.ok(!seen.includes(secret), secret);
});

test("CPIC rules match exactly, never by part of a word", () => {
  assert.match(cpicRule("CYP2C19", "poor metabolizer", "clopidogrel").guidance, /Avoid clopidogrel/);
  assert.match(cpicRule("CYP2C19", "ultrarapid metabolizer", "clopidogrel").guidance, /standard dose/);
  assert.equal(cpicRule("CYP2C19", "slow", "clopidogrel").found, false);
});

test("raw DNA file reader calls CYP2C19 and SLCO1B1", () => {
  const file = "# demo\nrs4244285\t10\t1\tAA\nrs4986893\t10\t1\tGG\nrs12248560\t10\t1\tCC\nrs4149056\t12\t1\tCC\nrs1\t1\t1\tAA\n";
  const { markers } = callFromGenotypes(readRawGenotypes(file));
  assert.deepEqual(markers.map((m) => [m.gene, m.genotype, m.phenotype]), [
    ["CYP2C19", "*2/*2", "Poor Metabolizer"],
    ["SLCO1B1", "rs4149056 C;C", "Poor Function"],
  ]);
});

test("AncestryDNA layout is read too", () => {
  const file = "rsid\tchromosome\tposition\tallele1\tallele2\nrs4244285\t10\t1\tG\tG\nrs12248560\t10\t1\tC\tT\n";
  assert.equal(callFromGenotypes(readRawGenotypes(file)).markers[0].phenotype, "Rapid Metabolizer");
});

test("the made-up sample file gives the documented demo result", () => {
  const raw = readFileSync(new URL("../samples/synthetic-23andme-demo.txt", import.meta.url), "utf8");
  const result = App.page.importRawText(raw);
  assert.equal(result.positionsRead, 4);
  assert.equal(result.markers[0].phenotype, "Intermediate Metabolizer");
});



test("CYP2C19 antidepressant rows come from the CPIC 2023 SSRI guideline", () => {
  const r = cpicRule("CYP2C19", "poor metabolizer", "escitalopram");
  assert.equal(r.found, true);
  assert.equal(r.strength, "strong");
  assert.match(r.source, /Serotonin Reuptake Inhibitor/);
  assert.equal(cpicRule("CYP2C19", "poor metabolizer", "sertraline").strength, "moderate");
  assert.equal(cpicRule("CYP2C19", "normal metabolizer", "fluoxetine").found, false);
});
