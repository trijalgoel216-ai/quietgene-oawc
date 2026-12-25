// The site's name is QuietGene and its partner's is TrialRules. The old names stay only
// where an old link would otherwise stop making sense.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

const read = (name) => readFileSync(new URL(`../${name}`, import.meta.url), "utf8");

test("the page says what stays quiet, because a quiet gene means something else in genetics", () => {
  const page = read("index.html");
  assert.match(page, /keeps your results quiet, not your genes/);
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
  assert.match(script, /trialnode-agent\.github\.io/, "the partner's host must stay until its address moves");
  assert.match(read("index.html"), /quietgene-oawc/, "the published address");
});
