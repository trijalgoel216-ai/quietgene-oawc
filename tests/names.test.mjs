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

test("the registry counts carry the day they were read", async () => {
  // Two numbers that move on their own. A number on the page without the day it
  // was read is a claim nobody can check, and these are the page's answer to
  // "how many people does this reach", so they are the ones to get right.
  const { readFileSync } = await import("node:fs");
  const { fileURLToPath } = await import("node:url");
  const { dirname, join } = await import("node:path");
  const page = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "index.html"), "utf8");
  const sentence = /How many studies this can reach:[\s\S]*?<\/p>/.exec(page);
  assert.ok(sentence, "the page should say how many studies it can reach");
  assert.match(sentence[0], /523 recruiting studies/);
  assert.match(sentence[0], /read 25 December 2026/, "the counts should carry the day they were read");
  assert.match(sentence[0], /not the same as a study whose rule this page can read/, "it should not read as a claim about what was matched");
  assert.ok((sentence[0].match(/clinicaltrials\.gov\/api\/v2\/studies/g) || []).length === 2, "both counts should be re-runnable");
});

test("every address the page asks for carries the same version", async () => {
  // GitHub Pages caches this site's scripts for ten minutes and gives no way to
  // change that header, so a fix that is really live can look to a returning
  // visitor as though it never happened. A version on every address means no
  // browser has seen it before. One stamp left behind would serve a new page an
  // old module, which is worse than serving the old page whole.
  const { readFileSync, readdirSync } = await import("node:fs");
  const { fileURLToPath } = await import("node:url");
  const { dirname, join } = await import("node:path");
  const root = join(dirname(fileURLToPath(import.meta.url)), "..");
  const { ASSET_VERSION } = await import("../tools/stamp-assets.mjs");
  const stamps = new Set();
  // Every page this site serves, not only the first one. A second page was added with its
  // own script, and a page the stamper did not know about would quietly go stale.
  const { ourPages } = await import("../tools/stamp-assets.mjs");
  assert.ok(ourPages.includes("index.html") && ourPages.length > 1, "the stamper should know every page this site serves");
  for (const name of ourPages) {
    const html = readFileSync(join(root, name), "utf8");
    for (const m of html.matchAll(/(?:<script type="module" src|<link rel="stylesheet" href)="([^"]+)"/g)) {
      assert.match(m[1], /\?v=/, `${name} loads ${m[1]} without a version`);
      stamps.add(m[1].split("?v=")[1]);
    }
  }
  for (const file of readdirSync(root).filter((f) => f.endsWith(".js"))) {
    for (const m of readFileSync(join(root, file), "utf8").matchAll(/from\s+["']\.\/([^"']+)["']/g)) {
      assert.match(m[1], /\?v=/, `${file} imports ${m[1]} without a version`);
      stamps.add(m[1].split("?v=")[1]);
    }
  }
  assert.deepEqual([...stamps], [ASSET_VERSION], "every address should carry one and the same version");
});
