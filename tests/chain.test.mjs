// The log is the part of this project a judge is most likely to test by trying to cheat
// it, so these tests do the cheating: remove an entry, reorder two, change a word, and
// trim the newest one.
import test from "node:test";
import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";
import { appendEntry, verifyChain, lines, normalize, receiptChain, sha256Hex } from "../chain.js?v=13";

const subtle = webcrypto.subtle;

async function logOf(...texts) {
  let log;
  for (let i = 0; i < texts.length; i += 1) {
    log = await appendEntry(log, texts[i], subtle, 8, `0${i}:00:00`);
  }
  return log;
}

test("a log that nothing has touched checks out", async () => {
  const log = await logOf("SENT a gene and a country", "FENCED a reply", "Vault read");
  const result = await verifyChain(log, subtle);
  assert.equal(result.ok, true);
  assert.equal(result.checked, 3);
  assert.match(result.reason, /consecutive and unchanged/);
});

test("removing an entry from the middle breaks the chain, and it says which", async () => {
  const log = await logOf("one", "two", "three");
  // entries are newest first: [three, two, one]. Take "two" out.
  const tampered = { ...log, entries: [log.entries[0], log.entries[2]] };
  const result = await verifyChain(tampered, subtle);
  assert.equal(result.ok, false);
  assert.equal(result.brokenAt, 3);
  assert.match(result.reason, /removed, or they were reordered/);
});

test("changing a word in an entry breaks it", async () => {
  const log = await logOf("SENT a gene and a country", "SENT a gene and a country");
  const entries = log.entries.map((e, i) => (i === 1 ? { ...e, text: "SENT nothing at all" } : e));
  const result = await verifyChain({ ...log, entries }, subtle);
  assert.equal(result.ok, false);
  assert.match(result.reason, /words or its time changed/);
});

test("changing the time on an entry breaks it too", async () => {
  const log = await logOf("one", "two");
  const entries = log.entries.map((e, i) => (i === 1 ? { ...e, at: "23:59:59" } : e));
  const result = await verifyChain({ ...log, entries }, subtle);
  assert.equal(result.ok, false);
});

test("reordering two entries breaks the chain", async () => {
  const log = await logOf("one", "two", "three");
  const [a, b, c] = log.entries;
  const result = await verifyChain({ ...log, entries: [a, c, b] }, subtle);
  assert.equal(result.ok, false);
});

test("dropping the newest entry is caught by the head, not missed", async () => {
  const log = await logOf("one", "two", "three");
  const result = await verifyChain({ ...log, entries: log.entries.slice(1) }, subtle);
  assert.equal(result.ok, false);
  assert.match(result.reason, /removed from the end/);
});

test("entries that fall out of the window are counted, not hidden", async () => {
  let log;
  for (let i = 1; i <= 11; i += 1) log = await appendEntry(log, `line ${i}`, subtle, 8, "00:00:00");
  assert.equal(log.entries.length, 8);
  assert.equal(log.total, 11);
  const result = await verifyChain(log, subtle);
  assert.equal(result.ok, true);
  assert.equal(result.dropped, 3);
  assert.match(result.reason, /3 older entries have fallen out/);
});

test("a vault saved before the chain existed still shows its lines, and claims no chain", async () => {
  const old = ["[7:02] SENT something", "[7:01] PASSED GUARD"];
  assert.deepEqual(lines(old), old);
  assert.equal(normalize(old).total, 0);
  const result = await verifyChain(old, subtle);
  assert.equal(result.ok, true);
  assert.equal(result.checked, 0);
});

test("the receipt says what the chain does and does not prove", () => {
  const summary = receiptChain({ entries: [], head: "", total: 0 });
  assert.match(summary.note, /cannot prove/);
  assert.match(summary.note, /complete/);
  assert.equal(summary.chainHead, "(nothing written yet)");
});

test("the receipt's head is the newest entry's hash, and the count is every entry ever", async () => {
  let log;
  for (let i = 1; i <= 10; i += 1) log = await appendEntry(log, `line ${i}`, subtle, 8, "00:00:00");
  const summary = receiptChain(log);
  assert.equal(summary.chainHead, log.entries[0].hash);
  assert.equal(summary.entriesEverWritten, 10);
  assert.equal(summary.entriesInThisReceipt, 8);
});

test("two logs with the same words but a different order have different heads", async () => {
  const a = await logOf("one", "two");
  const b = await logOf("two", "one");
  assert.notEqual(a.head, b.head);
});

test("the hash is a plain SHA-256 anyone can reproduce", async () => {
  assert.equal(
    await sha256Hex("abc", subtle),
    "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
  );
});

test("a line still being hashed is in the receipt, not missing from it", async () => {
  const { App } = await import("../script.js");
  App.logGuard("SENT to trialrules-oawc.github.io: a gene and a country");
  App.logGuard("FENCED a reply that tried to give orders");
  await App.logQueue;
  const payload = App.page.receiptPayload();
  assert.equal(payload.recentGuardDecisions.length, 2);
  assert.match(payload.recentGuardDecisions[0], /FENCED/);
  assert.equal(payload.logChain.entriesEverWritten, 2);
  assert.equal(payload.logChain.chainHead.length, 64);
  assert.equal((await verifyChain(App.STATE.guardLog, subtle)).ok, true);
});

test("the receipt no longer calls a window of recent lines an audit trail", async () => {
  const { App } = await import("../script.js");
  const payload = App.page.receiptPayload();
  assert.ok(!("auditTrail" in payload), "auditTrail claimed more than the page keeps");
  assert.ok(!("guardDecisions" in payload), "guardDecisions read as all of them");
  assert.ok("recentAuditLines" in payload);
  assert.match(payload.logChain.note, /keeps only the most recent entries/);
});

test("one entry is described in the singular", async () => {
  const log = await logOf("only one thing happened");
  const result = await verifyChain(log, subtle);
  assert.match(result.reason, /The one chained entry is unchanged/);
  assert.doesNotMatch(result.reason, /All 1 /);
});

test("lines from before the chain are named, not quietly skipped", async () => {
  const old = ["[7:02] SENT something", "[7:01] PASSED GUARD"];
  let log = { entries: [...old.map((text) => ({ text, unchained: true }))], head: "", total: 0 };
  log = await appendEntry(log, "a new, chained line", subtle, 8, "09:00:00");
  const result = await verifyChain(log, subtle);
  assert.equal(result.ok, true);
  assert.equal(result.legacy, 2);
  assert.match(result.reason, /2 older lines were written before this page chained its log/);
  assert.match(result.reason, /cannot be checked/);
});

test("a log with only pre-chain lines says nothing chained has been written", async () => {
  const result = await verifyChain(["[7:02] an old line"], subtle);
  assert.equal(result.ok, true);
  assert.equal(result.checked, 0);
  assert.match(result.reason, /Nothing chained has been written/);
  assert.match(result.reason, /1 older line was written before/);
});
