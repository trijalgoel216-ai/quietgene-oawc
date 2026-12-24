// The boundary map must never show traffic that did not happen, and must never hide
// traffic that did. These tests work on the pure functions, so they check the claim
// itself rather than the drawing.
import test from "node:test";
import assert from "node:assert/strict";
import { laneFor, lanesFrom, mapSvg, mapTable, STAYS } from "../boundary-map.js";

test("a fresh visit claims no traffic at all", () => {
  const lanes = lanesFrom([], false);
  assert.ok(lanes.every((l) => l.count === 0));
  const table = mapTable(lanes);
  assert.match(table, /Nothing sent yet/);
  assert.doesNotMatch(table, /<code>/);
  // Every lane is dashed, which is what the dormant stroke means.
  assert.match(mapSvg(lanes), /stroke-dasharray/);
});

test("each destination the site really uses lands in its own lane", () => {
  assert.equal(laneFor("https://trialnode-agent.github.io/trialnode-oawc"), "trialnode");
  assert.equal(laneFor("clinicaltrials.gov (guided demo)"), "clinicaltrials");
  assert.equal(laneFor("https://ihnpop.github.io/rxguard-commons/"), "rxguard");
  assert.equal(laneFor("your AI provider (hosted model)"), "provider");
  assert.equal(laneFor("https://example.com/somewhere"), "other");
});

test("a request that went is shown exactly as it was sent", () => {
  const log = [{ at: "2026-12-23T20:00:00Z", destination: "https://trialnode-agent.github.io/trialnode-oawc", text: "CYP2C19, Netherlands" }];
  const lanes = lanesFrom(log, false);
  const trialnode = lanes.find((l) => l.id === "trialnode");
  assert.equal(trialnode.count, 1);
  assert.equal(trialnode.last.text, "CYP2C19, Netherlands");
  assert.match(mapTable(lanes), /<code>CYP2C19, Netherlands<\/code>/);
  // The lanes nothing went to still say nothing went to them.
  assert.equal(lanes.find((l) => l.id === "rxguard").count, 0);
});

test("the AI provider lane tells the truth about the key either way", () => {
  const noKey = lanesFrom([], false).find((l) => l.id === "provider");
  assert.match(noKey.note, /No key connected/);
  const withKey = lanesFrom([], true).find((l) => l.id === "provider");
  assert.match(withKey.note, /reads your markers/);
  // A key alone is not traffic: nothing is claimed until a read is recorded.
  assert.equal(withKey.count, 0);
});

test("a recorded model read shows the markers that went to the provider", () => {
  const log = [{ at: "2026-12-23T20:01:00Z", destination: "your AI provider (hosted model)", text: "get_site_state -> markers (CYP2C19 *2/*2 Poor Metabolizer) and settings" }];
  const provider = lanesFrom(log, true).find((l) => l.id === "provider");
  assert.equal(provider.count, 1);
  assert.match(provider.last.text, /CYP2C19 \*2\/\*2 Poor Metabolizer/);
});

test("a destination the page does not name is shown, not dropped", () => {
  const log = [{ at: "2026-12-23T20:02:00Z", destination: "https://unexpected.example", text: "something" }];
  const lanes = lanesFrom(log, false);
  const other = lanes.find((l) => l.id === "other");
  assert.ok(other, "an unknown destination must still appear");
  assert.equal(other.count, 1);
});

test("the table says what stayed behind, and the raw file is first", () => {
  const table = mapTable(lanesFrom([], false));
  for (const line of STAYS) assert.ok(table.includes(line.replace(/'/g, "&#39;")) || table.includes(line));
  assert.match(STAYS[0], /raw DNA file/);
});

test("a request's text cannot break out of the drawing or the table", () => {
  const log = [{ at: "2026-12-23T20:03:00Z", destination: "trialnode", text: '<script>alert(1)</script>' }];
  const lanes = lanesFrom(log, false);
  assert.doesNotMatch(mapSvg(lanes), /<script>/);
  assert.doesNotMatch(mapTable(lanes), /<script>/);
});

test("rendering writes both the picture and its table into the page", async () => {
  const { renderBoundaryMap } = await import("../boundary-map.js");
  const nodes = { "#boundary-map": { innerHTML: "" }, "#boundary-table": { innerHTML: "" } };
  const doc = { querySelector: (sel) => nodes[sel] || null };
  renderBoundaryMap(doc, [{ at: "2026-12-23T20:04:00Z", destination: "trialnode", text: "CYP2C19, Netherlands" }], false);
  assert.match(nodes["#boundary-map"].innerHTML, /<svg/);
  assert.match(nodes["#boundary-table"].innerHTML, /CYP2C19, Netherlands/);
  // A page without the section must not throw, so the map can be added to one site first.
  renderBoundaryMap({ querySelector: () => null }, [], false);
});

test("the wire label stays short enough not to run into the box", () => {
  const long = "a".repeat(300);
  const lanes = lanesFrom([{ at: "x", destination: "trialnode", text: long }], false);
  const wire = lanes.find((l) => l.id === "trialnode").wire;
  assert.ok(wire.length <= 26, `wire label was ${wire.length} characters`);
  // The whole request is still available where there is room for it.
  assert.match(mapTable(lanes), new RegExp("a{100}"));
});

test("requests made before this view existed are declared, not hidden", async () => {
  const { renderBoundaryMap } = await import("../boundary-map.js");
  const nodes = { "#boundary-map": { innerHTML: "" }, "#boundary-table": { innerHTML: "" } };
  const doc = { querySelector: (sel) => nodes[sel] || null };
  renderBoundaryMap(doc, [], false, 4);
  assert.match(nodes["#boundary-table"].innerHTML, /4 earlier requests went before this view existed/);
  // With the log and the count in step, no such line appears.
  renderBoundaryMap(doc, [{ at: "x", destination: "trialnode", text: "one" }], false, 1);
  assert.doesNotMatch(nodes["#boundary-table"].innerHTML, /earlier request/);
});

test("with earlier requests on record, no lane claims nothing was sent", async () => {
  const { renderBoundaryMap, priorLine } = await import("../boundary-map.js");
  const lanes = lanesFrom([], false, 2);
  const registry = lanes.find((l) => l.id === "clinicaltrials");
  assert.doesNotMatch(registry.note, /^Nothing sent yet$/);
  assert.match(registry.note, /earlier requests went before this view existed/);
  assert.equal(registry.wire, "not recorded here");
  // The sentence is visible with the picture, not folded away inside the table.
  const nodes = { "#boundary-map": { innerHTML: "" }, "#boundary-table": { innerHTML: "" } };
  renderBoundaryMap({ querySelector: (sel) => nodes[sel] || null }, [], false, 2);
  assert.match(nodes["#boundary-map"].innerHTML, /2 earlier requests went from this browser/);
  assert.equal(priorLine(0), "");
});

test("no label this page writes itself is cut short in the picture", async () => {
  // The text actually sent is cut at 26 and says so with an ellipsis, which is honest.
  // Our own descriptions are not: one of them read "the hosted model, under your …" on
  // the live site, and a word cut off in the first thing a visitor looks at is a fault.
  const { KNOWN, lanesFrom } = await import("../boundary-map.js");
  for (const lane of KNOWN) assert.ok(lane.what.length <= 30, `${lane.id}: "${lane.what}" is ${lane.what.length} characters, over 30`);
  const unnamed = lanesFrom([{ destination: "https://example.org/x", text: "hi", at: 1 }], false, 0).find((l) => l.id === "other");
  assert.ok(!unnamed || unnamed.what.length <= 30);
});

test("the sentence over the picture says what has been sent, not always 'nothing yet'", async () => {
  // It read "with nothing sent yet, every line is dashed" however much had been sent,
  // which contradicted the counter at the top of the page as soon as anything had.
  const { introLine, lanesFrom } = await import("../boundary-map.js");
  assert.match(introLine([], 0), /Nothing has been sent from this page yet/);
  assert.match(introLine([], 5), /since this picture was added/);
  const oneSent = lanesFrom([{ destination: "https://trialnode-agent.github.io/x", text: "CYP2C19", at: 1 }], false, 0);
  assert.match(introLine(oneSent, 0), /One line below is solid/);
  const twoSent = lanesFrom(
    [
      { destination: "https://trialnode-agent.github.io/x", text: "CYP2C19", at: 1 },
      { destination: "https://clinicaltrials.gov/x", text: "NCT1", at: 2 },
    ],
    false,
    0
  );
  assert.match(introLine(twoSent, 0), /^2 lines below are solid/);
});
