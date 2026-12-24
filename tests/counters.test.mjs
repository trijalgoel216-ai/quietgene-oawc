import test from "node:test";
import assert from "node:assert/strict";
import { countersFrom, resultsSent, countersHtml } from "../counters.js";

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

test("the label agrees with the number", () => {
  const [none] = countersFrom({ sentLog: [], sentCount: 0 }, MARKERS);
  assert.match(none.label, /results of yours have left/);
  const [one] = countersFrom({ sentLog: [{ text: "Poor Metabolizer" }], sentCount: 1 }, MARKERS);
  assert.match(one.label, /result of yours has left/);
  assert.equal(one.tone, "bad");
});

test("the fixed numbers are the ones the page and the suite can back up", () => {
  const tiles = countersFrom({}, MARKERS);
  assert.equal(tiles[1].value, "4"); // the four positions readRawGenotypes keeps
  assert.equal(tiles[2].value, "22"); // 12 metabolizer + 10 rare-disease benchmark cases
  assert.equal(tiles[3].value, "10"); // 8 guard cases + 2 injection cases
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
