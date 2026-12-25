// Every check this page claims must actually run.
//
// The suite used to be run with --test-force-exit, because the page starts a repeating
// timer and Node otherwise waits for it forever. That flag ends the process as soon as
// the exit is forced, part-way through: between 30 and 40 of the 45 checks in one file
// ran, a different number each time, and the rest were never run at all while the output
// still said everything passed. The timers are unref'd now, so nothing forces an exit.
// This guards against it coming back: it counts the checks written down, runs them, and
// refuses any difference.
import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";

const dir = new URL("./", import.meta.url).pathname;
const files = readdirSync(dir).filter((f) => f.endsWith(".test.mjs")).sort();

let declared = 0;
for (const file of files) {
  declared += readFileSync(dir + file, "utf8").split("\n").filter((l) => l.startsWith("test(")).length;
}

const output = execFileSync(process.execPath,
  ["--test", "--test-concurrency=1", ...files.map((f) => dir + f)],
  { encoding: "utf8", timeout: 240000 });

const ran = Number((output.match(/^# tests (\d+)$/m) || [])[1]);
const passed = Number((output.match(/^# pass (\d+)$/m) || [])[1]);

console.log(`${declared} checks are written down, ${ran} ran, ${passed} passed.`);

if (ran !== declared) {
  console.error(`\n${declared - ran} check(s) never ran. A check that does not run proves nothing.`);
  process.exit(1);
}
if (passed !== ran) {
  console.error(`\n${ran - passed} check(s) failed.`);
  process.exit(1);
}
console.log("Every check written down ran, and every one passed.");
