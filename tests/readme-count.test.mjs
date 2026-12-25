// The README tells a judge how many checks the suite runs. That number went stale twice
// while the suite grew, and a number a reader can disprove in one command costs more
// trust than it buys. So the suite checks it.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));

/** Every top-level test() call across the suite, counted the way node --test counts them. */
function countTests() {
  return readdirSync(here)
    .filter((name) => name.endsWith(".test.mjs"))
    .reduce((total, name) => {
      const lines = readFileSync(join(here, name), "utf8").split("\n");
      return total + lines.filter((line) => /^test\(/.test(line)).length;
    }, 0);
}

test("the README's stated number of checks is the number the suite runs", () => {
  const readme = readFileSync(join(here, "..", "README.md"), "utf8");
  const stated = /^(\d+) checks:/m.exec(readme);
  assert.ok(stated, "README should say how many checks the suite runs");
  assert.equal(
    Number(stated[1]),
    countTests(),
    `README says ${stated[1]} checks; the suite has ${countTests()}. Update the README line.`
  );
});

/** Every colour pair the contrast script scores. */
function countPairs() {
  const script = readFileSync(join(here, "contrast.mjs"), "utf8");
  return script.split("\n").filter((line) => /^\s*\["/.test(line)).length;
}

test("ACCESSIBILITY.md's count of colour pairs is the number the script scores", () => {
  const doc = readFileSync(join(here, "..", "ACCESSIBILITY.md"), "utf8");
  const stated = /(\d+) of (\d+) meet AA/.exec(doc);
  assert.ok(stated, "ACCESSIBILITY.md should say how many pairs meet AA");
  assert.equal(Number(stated[2]), countPairs(), `ACCESSIBILITY.md says ${stated[2]} pairs; the script scores ${countPairs()}.`);
  assert.equal(stated[1], stated[2], "a pair below AA should be fixed, not recorded as a pass rate");
});

test("the page's own stated counts match the suite, so a judge reading the page is not misled", () => {
  // The conformance section tells a judge how many checks and colour pairs there are.
  // A number on the page goes stale the same way the README's did, and the page is
  // the one a judge actually reads.
  const page = readFileSync(join(here, "..", "index.html"), "utf8");
  const checks = /(\d+) automated checks/.exec(page);
  assert.ok(checks, "index.html should say how many automated checks there are");
  assert.equal(Number(checks[1]), countTests(), `the page says ${checks[1]} checks; the suite has ${countTests()}.`);
  const pairs = /(\d+) colour pairs/.exec(page);
  assert.ok(pairs, "index.html should say how many colour pairs are tested");
  assert.equal(Number(pairs[1]), countPairs(), `the page says ${pairs[1]} colour pairs; the script scores ${countPairs()}.`);
});

test("the benchmark counter says where its studies can be counted", () => {
  // The 22 studies are in TrialRules's repository, not this one, so this suite cannot
  // count them. What it can hold is that the page never states the number without
  // saying where a reader goes to check it.
  const counters = readFileSync(join(here, "..", "counters.js"), "utf8");
  const stated = /BENCHMARK_STUDIES = (\d+); \/\/ ([^\n]+)/.exec(counters);
  assert.ok(stated, "counters.js should state the benchmark size and where it comes from");
  assert.match(stated[2], /cases\.json/, "the comment should name the files the number comes from");
});

test("the README's count of security cases is the number the runner has", async () => {
  // The same stale-number flaw as the two above, in the one row no test covered: the
  // README said 10 while the runner had 20. Every stated count is now held to its source.
  const readme = readFileSync(join(here, "..", "README.md"), "utf8");
  const stated = /\| Security tests \| (\d+) attack and normal cases/.exec(readme);
  assert.ok(stated, "the README should say how many security cases the runner has");
  const { GUARD_CASES } = await import("../counters.js");
  assert.equal(
    Number(stated[1]),
    Number(GUARD_CASES),
    `README says ${stated[1]} cases; the counter says ${GUARD_CASES}.`
  );
});

// ---- What the page says a file holds, against what that file holds. ----
//
// The page told a judge that the CPIC lookup was "listed in agent-mcp.json as an MCP
// tool". That file declares no tools at all and says available: false, so a judge who
// followed the link found the opposite of what the sentence promised. A claim about a
// file a reader can open in one click is the cheapest kind to disprove.

test("the page's claim about agent-mcp.json matches that file", () => {
  const page = readFileSync(join(here, "..", "index.html"), "utf8");
  const mcp = JSON.parse(readFileSync(join(here, "..", "agent-mcp.json"), "utf8"));
  const declaresTools = Array.isArray(mcp.tools) && mcp.tools.length > 0;
  if (!declaresTools) {
    for (const claim of ["as an MCP tool", "the same actions as MCP tools", "listed in <a href=\"agent-mcp.json\""]) {
      assert.ok(!page.includes(claim), `agent-mcp.json declares no tools, so the page must not say "${claim}"`);
    }
    assert.match(page, /declares no tools/, "the page should say plainly that it declares none");
    assert.match(page, /available: false/, "and quote what the file actually says");
  }
  assert.ok(mcp.available === declaresTools || mcp.available === false,
    "a file that advertises no endpoint should not claim to be available");
});

test("every shared piece the page offers links a document that exists", () => {
  const page = readFileSync(join(here, "..", "index.html"), "utf8");
  const panel = page.slice(page.indexOf("Three pieces you can take"));
  const docs = [...panel.matchAll(/href="([A-Z-]+\.md)"/g)].map((m) => m[1]);
  assert.equal(new Set(docs).size, 3, `expected one document per piece, found ${docs.join(", ")}`);
  for (const doc of new Set(docs)) {
    const text = readFileSync(join(here, "..", doc), "utf8");
    assert.ok(text.length > 400, `${doc} is too short to tell anyone how to use the piece`);
  }
});

test("the CPIC document's table is the table the code holds", async () => {
  const { DRUG_GENE_RULES } = await import("../cpic.js");
  const doc = readFileSync(join(here, "..", "CPIC-LOOKUP.md"), "utf8");
  const pairs = [...new Set(DRUG_GENE_RULES.map((r) => `${r.gene} | ${r.drug}`))];
  for (const pair of pairs) {
    assert.ok(doc.includes(`| ${pair} |`), `the document is missing the pair ${pair}`);
  }
  const claimed = doc.match(/(\d+) rows across (?:\d+) genes and (\d+) gene–medicine pairs/);
  assert.ok(claimed, "the document should say how many rows and pairs the table has");
  assert.equal(Number(claimed[1]), DRUG_GENE_RULES.length, "the row count is stale");
  assert.equal(Number(claimed[2]), pairs.length, "the pair count is stale");
});

// QuietGene's reader and TrialRules's are not byte for byte the same, and ours has
// grown further. What holds is that they read a study the same way, which
// tests/sites-agree.mjs checks against TrialRules's published copy on every build. So
// nothing we publish may claim the two are one file.

test("nothing claims the two sites run one and the same pre-screen file", () => {
  const files = ["index.html", "README.md", "PRESCREEN.md"];
  const claims = [
    "the same file TrialRules runs",
    "The same file runs on",
    "share one reader",
    "shares one reader",
  ];
  for (const name of files) {
    const text = readFileSync(join(here, "..", name), "utf8");
    for (const claim of claims) {
      assert.ok(!text.includes(claim), `${name} says "${claim}", and the two copies differ`);
    }
  }
});
