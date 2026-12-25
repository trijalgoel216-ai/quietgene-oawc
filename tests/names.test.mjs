// The site's name is QuietGene and its partner's is TrialRules. The old names stay only
// where an old link would otherwise stop making sense.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

const read = (name) => readFileSync(new URL(`../${name}`, import.meta.url), "utf8");

test("the page says what stays quiet, because a quiet gene means something else in genetics", () => {
  const page = read("index.html");
  assert.match(page, /your results stay quiet, not your genes/);
});

test("no old name is left where a person reads one", () => {
  // What still reads biopassport is the network id, the protocol ids and the storage keys.
  // None is read as a name, and changing one would break a saved vault, the bridge or a
  // partner's allowed list. The README names them.
  const files = ["index.html", "ANSWER-SCREEN.md", "PRESCREEN.md", "CPIC-LOOKUP.md", "ACCESSIBILITY.md"];
  for (const file of files) {
    const text = read(file);
    assert.doesNotMatch(text, /BioPassport/, `${file} still shows the old site name`);
    assert.doesNotMatch(text, /TrialNode/, `${file} still shows the old partner name`);
  }
});

test("the README says the old name once, so an old link still makes sense", () => {
  const readme = read("README.md");
  assert.match(readme, /was called BioPassport until/);
  assert.equal((readme.match(/BioPassport/g) || []).length, 1, "once, and only in that sentence");
});

test("the manifests and the network file carry the new names", () => {
  for (const file of ["agent-manifest.json", "quietgene.network.json", "links.json"]) {
    let text;
    try {
      text = read(file);
    } catch {
      continue;
    }
    assert.doesNotMatch(text, /BioPassport|TrialNode/, `${file} still carries an old name`);
  }
  assert.match(read("agent-manifest.json"), /QuietGene/);
});

test("nothing a browser or a partner keys on was renamed", () => {
  const script = read("script.js");
  assert.match(script, /biopassport_vault_v/, "the storage key must stay, or a saved vault is lost");
  assert.match(script, /trialrules-oawc\.github\.io/, "the partner's host");
  assert.match(read("index.html"), /quietgene-oawc/, "the published address");
});

test("the page never says it is waiting for a reply when nothing was asked", async () => {
  // The badge reads "Agent running — wait for reply". Its old test counted a
  // Send button that is missing or disabled as working, and with no AI key
  // connected that button is disabled for the whole visit, so the badge sat on
  // the first screen from the moment the page loaded and never cleared.
  const { readFileSync } = await import("node:fs");
  const { fileURLToPath } = await import("node:url");
  const { dirname, join } = await import("node:path");
  const code = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "script.js"), "utf8");
  const fn = /function syncBusyState\(\)[\s\S]*?\n}/.exec(code);
  assert.ok(fn, "the page should keep a single place that shows and hides the badge");
  assert.match(fn[0], /App\.keyConnected/, "the badge should show only when a key is connected and a reply is really coming");
});

test("the line above the demo does not ask for a key the demo does not need", async () => {
  // "Assistant needs your AI provider key" sat directly above "The demo runs
  // here, with no AI key". A first-time visitor read the two together.
  const { readFileSync } = await import("node:fs");
  const { fileURLToPath } = await import("node:url");
  const { dirname, join } = await import("node:path");
  const code = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "site.js"), "utf8");
  assert.doesNotMatch(code, /Assistant needs your AI provider key/, "the status line should not read as a blocker");
  assert.match(code, /demo below needs no AI key/, "it should say what works now before what a key adds");
});
