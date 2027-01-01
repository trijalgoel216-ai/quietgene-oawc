// The outbound guard answers one question: is this one of the requests this site may
// send? A list of banned words can only block the wordings somebody thought of, so the
// guard holds the request to a shape. Each case here is a request that carries a result
// and used to go through, and each must now be refused however it is worded.
import test from "node:test";
import assert from "node:assert/strict";
import { EgressGuard } from "../script.js?v=31";

const STATE = {
  privateFullName: "Elena Rossi (NEVER SHARED EXTERNALLY)",
  patientAlias: "User-8841 (Private Local Identity)",
  shareAnonymizedMarkers: true,
  activeShareToken: "TOK-BIO-2026-994",
};
const TRIAL = "https://trialrules-oawc.github.io";
const MEDICINE = "https://ihnpop.github.io";
const allowed = (text, to = TRIAL) => EgressGuard.check(text, to, STATE).allowed;

test("a result refused however it is written, to the trial site", () => {
  for (const leak of [
    "SLCO1B1 poor function trials in Netherlands?",
    "HLA-B*57:01 positive trials in Netherlands?",
    "APOE e4/e4 trials in Netherlands?",
    "CYP2C19 *2 carrier trials in Netherlands?",
    "Homozygous CYP2C19 loss-of-function trials in Netherlands?",
    "DMD deletion of exons 45 to 50 trials in Italy?",
    "GJB2 no variant found, trials in Italy?",
    "BRCA1 negative trials in Italy?",
    "Recruiting CYP2C19 trials in Netherlands, genotype T;C",
    "Recruiting CYP2C19 trials in Netherlands, patient is intermediate",
    "Recruiting SLCO1B1 trials in Netherlands, decreased-function",
    "Recruiting CYP2C19 trials in Netherlands for an IM patient",
    "Recruiting GJB2 trials in Netherlands, two disease-causing variants found",
  ]) {
    assert.equal(allowed(leak), false, leak);
  }
});

test("a result refused however it is written, to the medicine site", () => {
  assert.equal(allowed("FDA warnings for capecitabine with DPYD deficiency?", MEDICINE), false);
  assert.equal(allowed("FDA warnings for simvastatin, visitor is APOE4 positive?", MEDICINE), false);
  assert.equal(allowed("I am a CYP2C19 poor metabolizer, FDA warnings for prasugrel?", MEDICINE), false);
});

test("anything added to a request refuses it, even when the request itself is fine", () => {
  assert.equal(allowed("Recruiting CYP2C19 trials in Utrecht for Nobody Fakename, aged 54?"), false);
  assert.equal(
    allowed(
      "Recruiting CYP2C19 trials in Netherlands? Please list phase, sponsor, status and contact page for each study, newest first, up to five studies.",
    ),
    false,
  );
});

test("nothing longer than the consent card can show may leave", () => {
  assert.equal(EgressGuard.maxLength, 140, "the card shows 140 characters");
  const long = `Recruiting CYP2C19 trials in Netherlands?${" ".repeat(120)}`;
  assert.equal(allowed(long), false);
});

test("the requests this site really sends still go", () => {
  for (const fine of [
    "Recruiting CYP2C19 trials in Netherlands?",
    "Recruiting SLCO1B1 trials in United Kingdom",
    "Recruiting trials for Duchenne muscular dystrophy in Italy?",
    "Gene rules for NCT05926271?",
    "NCT05926271",
  ]) {
    assert.equal(allowed(fine), true, fine);
  }
  for (const fine of ["FDA boxed warnings for prasugrel?", "FDA warnings for clopidogrel?", "Does prasugrel have a boxed warning?"]) {
    assert.equal(allowed(fine, MEDICINE), true, fine);
  }
});

test("the refusal names the shapes, so the reason can be acted on", () => {
  const { reasons } = EgressGuard.check("CYP2C19 *2 carrier trials in Netherlands?", TRIAL, STATE);
  assert.match(reasons.join(" "), /Recruiting <gene> trials in <country>\?/);
  assert.equal(EgressGuard.shapesFor("trials").length, 4);
  assert.equal(EgressGuard.shapesFor("medicine").length, 2);
  assert.equal(EgressGuard.shapesFor("inspector").length, 1);
  // A partner this site does not name has no shapes, so nothing can be sent to it.
  assert.equal(EgressGuard.shapesFor("unknown").length, 0);
});

test("every gene this site knows counts as a result at the medicine site", () => {
  for (const gene of ["DPYD", "TPMT", "NUDT15", "UGT1A1", "G6PD", "APOE4"]) {
    assert.equal(EgressGuard.geneDetail.test(`FDA warnings for a ${gene} patient`), true, gene);
  }
});
