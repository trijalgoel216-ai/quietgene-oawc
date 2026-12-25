// A merge that goes wrong can leave its markers in a file. The page still loads, so nothing
// else here catches it: a visitor reads "=======" on the page. This check does.
import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";

const root = new URL("../", import.meta.url).pathname;
const SKIP = new Set([".git", "node_modules", "runtime", "samples"]);
const TEXT = /\.(html|js|mjs|json|md|css|yml|hocon|txt)$/;

function walk(dir, found = []) {
  for (const entry of readdirSync(dir)) {
    if (SKIP.has(entry)) continue;
    const path = `${dir}/${entry}`;
    if (statSync(path).isDirectory()) walk(path, found);
    else if (TEXT.test(entry)) found.push(path);
  }
  return found;
}

test("no file carries a leftover merge marker", () => {
  // Written apart so this file does not match itself.
  const marks = ["<".repeat(7) + " ", "=".repeat(7) + "\n", ">".repeat(7) + " "];
  const bad = [];
  for (const path of walk(root)) {
    const text = readFileSync(path, "utf8");
    if (marks.some((m) => text.includes(m))) bad.push(path.slice(root.length));
  }
  assert.deepEqual(bad, [], `merge markers left in: ${bad.join(", ")}`);
});

test("no line of the page is printed three times over", () => {
  // The marker above came with two copies of one line. Catch the copies too.
  const lines = readFileSync(new URL("../index.html", import.meta.url), "utf8")
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.length > 60);
  const seen = new Map();
  for (const line of lines) seen.set(line, (seen.get(line) || 0) + 1);
  const repeated = [...seen].filter(([, n]) => n > 1).map(([l]) => l.slice(0, 60));
  assert.deepEqual(repeated, [], `a long line of the page appears more than once: ${repeated.join(" | ")}`);
});
