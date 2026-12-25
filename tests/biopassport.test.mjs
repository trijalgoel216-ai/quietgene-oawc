// QuietGene's own checks: the outbound guard, the injection screen, the CPIC table,
// the raw DNA file reader and what the AI model may read. No AI provider is called.
// Run: node --test tests/biopassport.test.mjs (the page keeps a timer)
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { readFileSync } from "node:fs";
import test from "node:test";
import { StubDocument } from "./stub_document.mjs";
import { StubOption } from "./stub_option.mjs";

globalThis.document = StubDocument.fromHtml(
  await readFile(new URL("../index.html", import.meta.url), "utf8"),
  "http://localhost:8080/",
  await readFile(new URL("../runtime/ui.js", import.meta.url), "utf8"));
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

test("DPYD rows are quoted from the CPIC 2017 fluoropyrimidine guideline", () => {
  const nm = cpicRule("DPYD", "normal metabolizer", "fluorouracil");
  assert.equal(nm.guidance, "Based on genotype, there is no indication to change dose or therapy. Use label-recommended dosage and administration.");
  assert.equal(nm.strength, "strong");
  const im = cpicRule("DPYD", "intermediate metabolizer", "fluorouracil");
  assert.match(im.guidance, /reduce dose by 50%/);
  assert.match(im.guidance, /25% to 50%/);
  const pm = cpicRule("DPYD", "poor metabolizer", "fluorouracil");
  assert.match(pm.guidance, /^Avoid use of 5-fluorouracil or 5-fluorouracil prodrug-based regimens\./);
  assert.match(pm.sourceUrl, /PMC5760397/);
  assert.equal(pm.indication, "before a fluorouracil or capecitabine regimen");
  // The site reads no DPYD position from a raw file, so it never calls this phenotype itself.
  assert.equal(cpicRule("DPYD", "poor metabolizer", "capecitabine").found, false);
});

test("a file with one position says what is missing, not that nothing was found", async () => {
  const { App } = await import("../script.js");
  const result = App.page.importRawText("rs4244285\t10\t1\tAA");
  assert.equal(result.ok, false);
  assert.equal(result.positionsRead, 1);
  assert.match(result.reason, /Read 1 of the 4 positions/);
  assert.match(result.reason, /needs rs4244285 and rs12248560 together/);
  assert.match(result.reason, /rs12248560/);
  assert.doesNotMatch(result.reason, /No CYP2C19 or SLCO1B1 positions were found/);
  assert.match(result.reason, /not stored or sent/);
});

test("a file with none of the positions still says the file was not kept", async () => {
  const { App } = await import("../script.js");
  const result = App.page.importRawText("Dear Sir,\nthis is my CV.");
  assert.equal(result.ok, false);
  assert.match(result.reason, /No CYP2C19 or SLCO1B1 positions were found/);
  assert.match(result.reason, /not stored or sent/);
});
