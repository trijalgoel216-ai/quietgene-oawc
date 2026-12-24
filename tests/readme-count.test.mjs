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
