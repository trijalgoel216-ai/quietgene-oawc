// Checks that QuietGene and TrialRules sign and check with one and the same file.
//
// The two-signature rule only means anything because both ends apply it the same way.
// QuietGene signs a referral slip with cosign.js; TrialRules turns one down with cosign.js.
// If one side's copy changes and the other's does not, the two sites quietly stop agreeing
// about what a valid slip is, and nothing on either page would say so.
//
// The reader in tests/sites-agree.mjs is checked by behaviour, because the two copies of
// it are deliberately not the same file. This one is checked by bytes, because it is meant
// to be the same file: it imports nothing, so there is nothing in it that may legitimately
// differ between the two sites, not even a version stamp.
//
//   node tests/cosign-agrees.mjs
//
// It reads TrialRules's published copy over the network. Where the network is closed (a
// sandbox, an offline machine) it says so and exits 0, because that is not a failure of
// the code. In CI the network is open, so a real difference fails the run.
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";

const THEIRS = process.env.TRIALRULES_COSIGN || "https://trialrules-oawc.github.io/cosign.js";

const ours = readFileSync(new URL("../cosign.js", import.meta.url), "utf8");
const digest = (text) => createHash("sha256").update(text, "utf8").digest("hex");

// Our own copy may not grow an import, because an import is the one thing that could
// make two identical files behave differently on two sites.
if (/^import /m.test(ours)) {
  console.error("cosign.js has grown an import. Both sites carry this file, so it has to stand alone.");
  process.exit(1);
}

let theirs;
try {
  const res = await fetch(THEIRS);
  if (!res.ok) throw new Error(`TrialRules answered HTTP ${res.status}`);
  theirs = await res.text();
} catch (error) {
  console.log(`Could not read TrialRules's copy of cosign.js (${error.message}).`);
  console.log("Nothing was checked. This exits 0 because an unreachable network is not a failure of the code.");
  process.exit(0);
}

if (digest(theirs) === digest(ours)) {
  console.log(`Both sites run the same cosign.js, byte for byte (${ours.length} bytes, sha256 ${digest(ours).slice(0, 16)}…).`);
  process.exit(0);
}

console.error("The two sites are no longer signing with the same file.");
console.error(`  QuietGene: ${ours.length} bytes, sha256 ${digest(ours).slice(0, 16)}…`);
console.error(`  TrialRules: ${theirs.length} bytes, sha256 ${digest(theirs).slice(0, 16)}…`);
const oursLines = ours.split("\n");
const theirsLines = theirs.split("\n");
for (let i = 0; i < Math.max(oursLines.length, theirsLines.length); i += 1) {
  if (oursLines[i] !== theirsLines[i]) {
    console.error(`  First difference at line ${i + 1}:`);
    console.error(`    QuietGene:  ${JSON.stringify(oursLines[i] ?? "(no such line)")}`);
    console.error(`    TrialRules: ${JSON.stringify(theirsLines[i] ?? "(no such line)")}`);
    break;
  }
}
console.error("Copy the newer one to the other site, or the two will disagree about what a valid slip is.");
process.exit(1);
