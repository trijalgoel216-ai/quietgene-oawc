// A token's value, and a result, are things this browser keeps. They must not reach the
// model, the signed receipt or a log line that the receipt carries.
import test from "node:test";
import assert from "node:assert/strict";
import { App } from "../script.js?v=13";

test("revoking returns no token value to the assistant", () => {
  App.page.resetDemo();
  const token = App.STATE.activeShareToken;
  const out = App.page.revokeToken({ expectedVersion: App.STATE.version });
  assert.equal(out.ok, true);
  assert.equal(out.revokedToken, undefined);
  assert.equal(out.revokedTokenEndsIn, token.slice(-2));
  assert.equal(JSON.stringify(out).includes(token), false, "the token's value must not be in the answer");
});

test("no log line carries a token's value or a result", async () => {
  App.page.resetDemo();
  const token = App.STATE.activeShareToken;
  App.page.addMarker("CYP2C19", "*2/*2", "Poor Metabolizer");
  App.page.revokeToken({ expectedVersion: App.STATE.version });
  App.page.issueScopedToken();
  await App.logQueue;
  const written = JSON.stringify(App.page.receiptPayload());
  assert.equal(written.includes(token), false, "the old token's value is in the receipt");
  assert.equal(written.includes(App.STATE.activeShareToken), false, "the new token's value is in the receipt");
  assert.equal(written.includes("*2/*2"), false, "a genotype is in the receipt");
  assert.equal(/Poor Metabolizer/.test(written), false, "a phenotype is in the receipt");
});

test("the assistant can pause sharing but cannot switch it back on", () => {
  App.page.resetDemo();
  assert.equal(App.page.setShareScope(false).ok, true);
  const refused = App.page.setShareScope(true);
  assert.equal(refused.ok, false);
  assert.match(refused.reason, /resume_sharing/);
  assert.equal(App.STATE.shareAnonymizedMarkers, false, "nothing changed");
  assert.equal(App.page.resumeSharing().ok, true, "the visitor's own press turns it on");
  assert.equal(App.STATE.shareAnonymizedMarkers, true);
});

test("turning sharing on has a confirmation dialog of its own", async () => {
  const { readFileSync } = await import("node:fs");
  const site = readFileSync(new URL("../site.js", import.meta.url), "utf8");
  assert.match(site, /resume_sharing:\s*\{/, "the dialog must name the action");
  const actions = readFileSync(new URL("../site-actions.js", import.meta.url), "utf8");
  assert.match(actions, /name: "resume_sharing"/);
});

test("starting the demo again does not bring back a revoked token or empty the record", () => {
  App.page.resetDemo();
  App.recordSent("Recruiting CYP2C19 trials in Netherlands?", "trialrules-oawc.github.io");
  const revoked = App.STATE.activeShareToken;
  App.page.revokeToken({ expectedVersion: App.STATE.version });
  App.page.resetDemo();
  assert.notEqual(App.STATE.activeShareToken, revoked, "the revoked token must not come back");
  assert.ok(App.STATE.activeShareToken, "a new token is issued instead");
  assert.equal(App.STATE.sentCount, 1, "what was really sent is still counted");
  assert.equal(App.STATE.sentLog.length, 1, "and still listed");
});

test("a second result for one gene replaces the first", () => {
  App.page.resetDemo();
  App.page.addMarker("CYP2C19", "*1/*1", "Normal Metabolizer");
  const mine = App.STATE.markers.filter((m) => String(m.gene).toUpperCase() === "CYP2C19");
  assert.equal(mine.length, 1);
  assert.equal(mine[0].phenotype, "Normal Metabolizer");
  const rows = App.page.doctorSheet().rows.filter((r) => r.gene === "CYP2C19" && r.drug === "clopidogrel");
  assert.equal(rows.length, 1, "the doctor sheet cannot carry two opposite rows for one gene");
});
