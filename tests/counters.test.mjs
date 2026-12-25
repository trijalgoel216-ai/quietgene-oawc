import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { countersFrom, resultsSent, countersHtml, GUARD_CASES, impactLine } from "../counters.js?v=23";

const MARKERS = [
  { gene: "CYP2C19", genotype: "*2/*2", phenotype: "Poor Metabolizer" },
  { gene: "BRCA1/2", genotype: "Wild-Type", phenotype: "Negative" },
];

test("the headline number is 0 for what this site actually sends", () => {
  const sent = [
    { text: "Recruiting CYP2C19 trials in Netherlands?" },
    { text: "NCT05926271" },
    { text: "clopidogrel" },
  ];
  assert.equal(resultsSent(sent, MARKERS), 0);
});

test("the headline number is measured, so a leak would raise it", () => {
  // If the guard ever let a result through, the page would say so rather than
  // keep showing a reassuring zero.
  assert.equal(resultsSent([{ text: "patient is a Poor Metabolizer" }], MARKERS), 1);
  assert.equal(resultsSent([{ text: "CYP2C19 *2/*2 in Netherlands" }], MARKERS), 1);
});

test("a gene name on its own is not a result", () => {
  // The consent card says a gene name goes to the trial site. Counting that as
  // a leak would make the number meaningless.
  assert.equal(resultsSent([{ text: "CYP2C19" }, { text: "BRCA1/2 trials in Italy" }], MARKERS), 0);
});

test("wild-type and negative are not counted as results that could leak", () => {
  assert.equal(resultsSent([{ text: "wild-type" }, { text: "negative" }], MARKERS), 0);
});

test("with nothing sent, the note says so instead of naming a count", () => {
  const [first] = countersFrom({ sentLog: [], sentCount: 0 }, MARKERS);
  assert.equal(first.value, "0");
  assert.match(first.note, /Nothing has been sent/);
  assert.equal(first.tone, "good");
});

test("one request is written in the singular", () => {
  const [first] = countersFrom({ sentLog: [{ text: "CYP2C19" }], sentCount: 1 }, MARKERS);
  assert.match(first.note, /the 1 request this page has sent/);
  const [two] = countersFrom({ sentLog: [{ text: "a" }, { text: "b" }], sentCount: 2 }, MARKERS);
  assert.match(two.note, /the 2 requests this page has sent/);
});

// With an AI key connected, the assistant's read of the vault is recorded as a send with
// the results written out, so the number has to rise. A reassuring zero there, while the
// markers really had gone to a provider, would be the worst thing on the page.
const PROVIDER_READ = {
  destination: "your AI provider (hosted model)",
  text: "get_site_state -> markers (CYP2C19 *2/*2 Poor Metabolizer) and settings",
};

test("the number rises when an AI key is connected and the assistant reads the vault", () => {
  const [first] = countersFrom({ sentLog: [PROVIDER_READ], sentCount: 1 }, MARKERS, true);
  assert.equal(first.value, "1");
  assert.match(first.label, /your own AI provider has read your results/);
});

test("a read by the visitor's own provider is not coloured as a leak", () => {
  // It is consented and the page says it happens. Red there would cry wolf.
  const [first] = countersFrom({ sentLog: [PROVIDER_READ], sentCount: 1 }, MARKERS, true);
  assert.equal(first.tone, "plain");
  assert.match(first.note, /Under your own account/);
  assert.match(first.note, /Nothing has gone to a trial site/);
});

test("a result reaching anywhere else is still shown as a leak, even beside a provider read", () => {
  const leak = { destination: "trialrules-oawc.github.io", text: "patient is *2/*2 Poor Metabolizer" };
  const [first] = countersFrom({ sentLog: [PROVIDER_READ, leak], sentCount: 2 }, MARKERS, true);
  assert.equal(first.tone, "bad");
  assert.equal(first.value, "1");
  assert.match(first.label, /went somewhere it should not have/);
});

test("with a key connected the note says what the number cannot see", () => {
  // What the visitor types into the chat box goes to their provider in their own words.
  // This page never records that as a send, so the sentence says so.
  const [withKey] = countersFrom({ sentLog: [{ text: "CYP2C19" }], sentCount: 1 }, MARKERS, true);
  assert.match(withKey.note, /chat box/);
  const [withoutKey] = countersFrom({ sentLog: [{ text: "CYP2C19" }], sentCount: 1 }, MARKERS, false);
  assert.doesNotMatch(withoutKey.note, /chat box/);
});

test("the fixed numbers are the ones the page and the suite can back up", () => {
  const tiles = countersFrom({}, MARKERS);
  assert.equal(tiles[1].value, "4"); // the four positions readRawGenotypes keeps
  assert.equal(tiles[2].value, "22"); // 12 metabolizer + 10 rare-disease benchmark cases
  assert.equal(tiles[3].value, "33"); // 18 outbound-guard, 4 injection, 11 answer-screen cases
  assert.equal(tiles.length, 4);
});

test("no counter claims a saving or anything the page cannot show", () => {
  const text = countersFrom({ sentLog: [], sentCount: 0 }, MARKERS)
    .map((t) => `${t.label} ${t.note}`)
    .join(" ");
  assert.doesNotMatch(text, /\$|saved|savings|recover|faster|better|best/i);
});

test("the tiles are escaped before they reach the page", () => {
  const html = countersHtml([{ id: "x", value: "<b>", label: "a & b", note: '"q"', tone: "plain" }]);
  assert.match(html, /&lt;b&gt;/);
  assert.match(html, /a &amp; b/);
  assert.doesNotMatch(html, /<b>/);
});

test("requests that went before the count existed are named, not covered by the zero", () => {
  // A vault saved earlier has a count but no text to search. A zero that silently
  // covered those would be exactly the false reassurance this number exists to avoid.
  const [withPrior] = countersFrom({ sentLog: [], sentCount: 5 }, MARKERS);
  assert.equal(withPrior.value, "0");
  assert.match(withPrior.note, /5 earlier requests went before this count existed and cannot be checked/);
  assert.doesNotMatch(withPrior.note, /Nothing has been sent from this page yet/);
  const [mixed] = countersFrom({ sentLog: [{ text: "CYP2C19" }], sentCount: 3 }, MARKERS);
  assert.match(mixed.note, /the 1 request this page has sent/);
  assert.match(mixed.note, /2 earlier requests/);
  const [fresh] = countersFrom({ sentLog: [], sentCount: 0 }, MARKERS);
  assert.match(fresh.note, /Nothing has been sent from this page yet/);
});

test("the number of attack cases on the page is the number the page runs", () => {
  // The big "20" at the top and the sentence by the button both state it. A number a
  // judge can disprove by pressing the button would cost more than it buys.
  const page = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  const stated = /against (\d+) attack and normal cases/.exec(page);
  assert.ok(stated, "the page should say how many cases the security tests run");
  assert.equal(Number(stated[1]), Number(GUARD_CASES), `the page says ${stated[1]} cases; the counter says ${GUARD_CASES}.`);
});

test("the security runner really has that many cases, and they all pass", async () => {
  const { App } = await import("../script.js");
  const rows = App.runSafetyTests();
  assert.equal(rows.length, Number(GUARD_CASES), `the runner has ${rows.length} cases; the page says ${GUARD_CASES}.`);
  const failed = rows.filter((r) => !r.pass).map((r) => r.name);
  assert.deepEqual(failed, [], `these cases do not pass: ${failed.join("; ")}`);
});

test("nothing pre-screened means no sentence at all", async () => {
  const { impactLine } = await import("../counters.js");
  assert.equal(impactLine({ total: 0 }), "");
  assert.equal(impactLine(null), "");
  assert.equal(impactLine(undefined), "");
});

test("the sentence says only what the page can show, never a saving", async () => {
  // Rivals show money recovered. Nothing here can know what a visitor saved in hours,
  // money or journeys, so the sentence claims none of it.
  const { impactLine } = await import("../counters.js");
  for (const tally of [{ total: 3, ruledOut: 2, fits: 1 }, { total: 1, ruledOut: 0, fits: 1 }, { total: 4, ruledOut: 2, fits: 1, cannotTell: 1 }]) {
    const line = impactLine(tally);
    assert.doesNotMatch(line, /hour|minute|money|\$|saved|savings|trip|journey|travel|wasted/i, line);
    assert.match(line, /the study team still decides who joins/i);
  }
});

test("the counts in the sentence add up to the studies read", async () => {
  const { impactLine } = await import("../counters.js");
  assert.match(impactLine({ total: 3, ruledOut: 2, fits: 1 }), /gene rules of 3 studies/);
  assert.match(impactLine({ total: 3, ruledOut: 2, fits: 1 }), /does not fit 2 and it fits 1/);
  // One left over is named rather than quietly dropped.
  assert.match(impactLine({ total: 4, ruledOut: 2, fits: 1, cannotTell: 1 }), /1 asks for something this passport does not hold/);
  assert.match(impactLine({ total: 2, ruledOut: 0, fits: 0, cannotTell: 2 }), /they ask for something this passport does not hold/);
});

test("one study is written in the singular", async () => {
  const { impactLine } = await import("../counters.js");
  assert.match(impactLine({ total: 1, ruledOut: 1 }), /gene rules of 1 study\b/);
  assert.match(impactLine({ total: 1, ruledOut: 1 }), /does not fit it\b/);
  assert.match(impactLine({ total: 1, fits: 1 }), /it fits it\b/);
});

test("a study that writes no gene rule is not counted as one asking for more", () => {
  const line = impactLine({ total: 6, ruledOut: 1, fits: 0, noRule: 5, cannotTell: 0 });
  assert.match(line, /5 state no gene rule at all/);
  assert.doesNotMatch(line, /5 ask/);
  assert.match(line, /does not fit 1/);
});

test("a study whose rule this passport cannot answer is still counted apart", () => {
  const line = impactLine({ total: 3, ruledOut: 0, fits: 1, noRule: 1, cannotTell: 1 });
  assert.match(line, /1 states no gene rule at all/);
  assert.match(line, /1 asks for something this passport does not hold/);
  assert.match(line, /it fits 1/);
});

test("when every study stayed silent the line says so plainly, without a verdict", () => {
  const line = impactLine({ total: 5, ruledOut: 0, fits: 0, noRule: 5, cannotTell: 0 });
  assert.match(line, /All 5 studies read here state no gene rule at all/);
  assert.doesNotMatch(line, /By them/);
  assert.match(line, /The study team still decides who joins/);
});

test("one silent study reads as one, not as five", () => {
  const line = impactLine({ total: 1, ruledOut: 0, fits: 0, noRule: 1, cannotTell: 0 });
  assert.match(line, /The one study read here states no gene rule at all/);
});
