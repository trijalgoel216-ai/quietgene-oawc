// The partner check decides whether another site's words reach the model at all, so its
// failure modes matter more than its happy path. These tests serve their own bytes, so
// they check the logic rather than the network.
import test from "node:test";
import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";
import { sha256Hex, checkPinned, verdictOf, explain, mayReachModel } from "../partner-trust.js?v=20";

const subtle = webcrypto.subtle;
const served = (text, ok = true, status = 200) => ({ ok, status, text: async () => text });

async function pinFor(name, text) {
  return { url: `https://example.test/${name}`, name, what: "a file that decides something", sha256: await sha256Hex(text, subtle) };
}

test("the hash is the plain SHA-256 of the file's UTF-8 bytes", async () => {
  // Checked against a value anyone can reproduce with sha256sum.
  assert.equal(
    await sha256Hex("abc", subtle),
    "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
  );
});

test("a file that still matches reads trusted, and may reach the model", async () => {
  const text = '{"name":"trialnode"}';
  const pins = [await pinFor("agent-manifest.json", text)];
  const { verdict, results } = await checkPinned(async () => served(text), subtle, pins);
  assert.equal(verdict, "trusted");
  assert.equal(results[0].state, "same");
  assert.ok(mayReachModel(verdict));
});

test("one byte of difference is enough to refuse the partner", async () => {
  const text = '{"name":"trialnode"}';
  const pins = [await pinFor("agent-manifest.json", text)];
  const { verdict, results } = await checkPinned(async () => served(`${text} `), subtle, pins);
  assert.equal(verdict, "changed");
  assert.equal(results[0].state, "changed");
  assert.equal(mayReachModel(verdict), false);
  assert.match(explain(verdict, results), /agent-manifest\.json is not the file that was checked/);
});

test("a changed file is not called an attack", async () => {
  const text = "x";
  const pins = [await pinFor("trialnode.network.json", text)];
  const { verdict, results } = await checkPinned(async () => served("y"), subtle, pins);
  const said = explain(verdict, results);
  // It may say an attack is not proven; it may never assert one.
  assert.doesNotMatch(said, /is an attack|malicious|hacked|compromised/i);
  assert.match(said, /not proof of an attack/);
  assert.match(said, /may simply have been updated/);
});

test("a file that cannot be read is not treated as a pass", async () => {
  const pins = [await pinFor("agent-manifest.json", "x")];
  const offline = await checkPinned(async () => { throw new Error("offline"); }, subtle, pins);
  assert.equal(offline.verdict, "unreachable");
  assert.equal(mayReachModel(offline.verdict), false);
  const notFound = await checkPinned(async () => served("", false, 404), subtle, pins);
  assert.equal(notFound.verdict, "unreachable");
  assert.match(notFound.results[0].detail, /answered 404/);
});

test("a changed file outranks an unreachable one, because it is the thing we know", async () => {
  const good = "a";
  const pins = [await pinFor("agent-manifest.json", good), await pinFor("trialnode.network.json", "b")];
  let call = 0;
  const { verdict } = await checkPinned(async () => {
    call += 1;
    return call === 1 ? served("changed!") : Promise.reject(new Error("offline"));
  }, subtle, pins);
  assert.equal(verdict, "changed");
});

test("with nothing checked at all, the partner is not trusted", () => {
  assert.equal(verdictOf([]), "unreachable");
  assert.equal(mayReachModel("unchecked"), false);
  assert.equal(mayReachModel(undefined), false);
});

test("both of TrialRules's pinned files are named, with a full-length hash each", async () => {
  const { PINNED } = await import("../partner-trust.js");
  assert.equal(PINNED.length, 2);
  for (const pin of PINNED) {
    assert.match(pin.sha256, /^[0-9a-f]{64}$/, `${pin.name} needs a real SHA-256`);
    assert.match(pin.url, /^https:\/\/trialrules-oawc\.github\.io\//);
    assert.ok(pin.what.length > 10, "each pinned file says what it decides");
  }
});

test("two changed files are described in the plural", async () => {
  const pins = [await pinFor("agent-manifest.json", "a"), await pinFor("trialnode.network.json", "b")];
  const { verdict, results } = await checkPinned(async () => served("something else"), subtle, pins);
  assert.equal(verdict, "changed");
  const said = explain(verdict, results);
  assert.match(said, /are not the files that were checked/);
  assert.doesNotMatch(said, /is not the file that was checked/);
});
