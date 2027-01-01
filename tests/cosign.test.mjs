// The two-signature rule is the part of this project a judge will try hardest to cheat,
// because it is the part the whole entry rests on. So these tests do the cheating: sign
// twice with one key, edit the request between the two signatures, attach a public key
// with no signature behind it, forge the bytes, and replay a signature from another
// request. Each one has to be refused, and refused in words a visitor could read.
import test from "node:test";
import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";
import {
  canonicalJson, requestMaterial, MATERIAL_TAG, fingerprint, publicPart, sameKey,
  approvalsNeeded, approve, pack, verifyCoSigned, receiptApprovals, PROVES, DOES_NOT_PROVE, toFragment, fromFragment, summaryLines,
} from "../cosign.js?v=32";

const subtle = webcrypto.subtle;

const newKeys = () => subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, false, ["sign", "verify"]);

const REQUEST = {
  requestId: "req-7f3a",
  madeAt: "2026-12-26T02:40:00.000Z",
  what: "Ask TrialRules whether four studies would take this person",
  gene: "CYP2C19",
  phenotype: "poor metabolizer",
  country: "India",
  studies: ["NCT05926271", "NCT04176354"],
};

async function own(keys) {
  return publicPart(await subtle.exportKey("jwk", keys.publicKey));
}

test("the same facts in a different order give the same bytes to sign", () => {
  const a = { gene: "CYP2C19", country: "India", studies: ["x", "y"] };
  const b = { studies: ["x", "y"], country: "India", gene: "CYP2C19" };
  assert.equal(canonicalJson(a), canonicalJson(b));
  assert.equal(requestMaterial(a), requestMaterial(b));
});

test("sorting goes all the way down, not just the top level", () => {
  const a = { outer: { b: 1, a: { d: 4, c: 3 } } };
  const b = { outer: { a: { c: 3, d: 4 }, b: 1 } };
  assert.equal(canonicalJson(a), canonicalJson(b));
  assert.equal(canonicalJson(a), '{"outer":{"a":{"c":3,"d":4},"b":1}}');
});

test("an array keeps its order, because its order is part of the facts", () => {
  assert.notEqual(canonicalJson({ s: ["a", "b"] }), canonicalJson({ s: ["b", "a"] }));
});

test("every signature is taken over a tagged string, so it cannot be replayed elsewhere", () => {
  assert.ok(requestMaterial(REQUEST).startsWith(`${MATERIAL_TAG}\u001f`));
  assert.notEqual(requestMaterial(REQUEST), canonicalJson(REQUEST));
});

test("two different keys signing one request is accepted", async () => {
  const a = await newKeys();
  const b = await newKeys();
  const signed = pack(REQUEST, [
    await approve(REQUEST, "first", a, subtle, "2026-12-26T02:41:00.000Z"),
    await approve(REQUEST, "second", b, subtle, "2026-12-26T02:44:00.000Z"),
  ]);
  const result = await verifyCoSigned(signed, subtle, null);
  assert.equal(result.ok, true);
  assert.equal(result.distinctKeys, 2);
  assert.equal(result.approvals.every((one) => one.valid), true);
  assert.match(result.reason, /Two different keys signed this request/);
});

test("one key signing twice is refused, and the page says why", async () => {
  const a = await newKeys();
  const signed = pack(REQUEST, [
    await approve(REQUEST, "first", a, subtle, "2026-12-26T02:41:00.000Z"),
    await approve(REQUEST, "second", a, subtle, "2026-12-26T02:44:00.000Z"),
  ]);
  const result = await verifyCoSigned(signed, subtle, null);
  assert.equal(result.ok, false);
  assert.equal(result.distinctKeys, 1);
  assert.match(result.reason, /one key approved twice/);
});

test("an inherited result with one approval is refused", async () => {
  const a = await newKeys();
  const signed = pack(REQUEST, [await approve(REQUEST, "first", a, subtle, "t")]);
  const result = await verifyCoSigned(signed, subtle, null);
  assert.equal(result.ok, false);
  assert.match(result.reason, /carries one approval and needs two/);
});

test("a request that speaks for nobody else is fine with one approval", async () => {
  // A tumour result is not the DNA anyone was born with, so it speaks for one person.
  // It used to be any gene the table did not name, which switched the rule off for every
  // gene nobody had thought to add.
  const alone = { ...REQUEST, gene: "KRAS", resultSource: "somatic" };
  const a = await newKeys();
  const result = await verifyCoSigned(pack(alone, [await approve(alone, "first", a, subtle, "t")]), subtle, null);
  assert.equal(result.ok, true);
  assert.match(result.reason, /says nothing about anyone else/);
});

test("changing one word of the request after signing breaks both signatures", async () => {
  const a = await newKeys();
  const b = await newKeys();
  const signed = pack(REQUEST, [
    await approve(REQUEST, "first", a, subtle, "t1"),
    await approve(REQUEST, "second", b, subtle, "t2"),
  ]);
  signed.request = { ...REQUEST, country: "United States" };
  const result = await verifyCoSigned(signed, subtle, null);
  assert.equal(result.ok, false);
  assert.equal(result.approvals.filter((one) => one.valid).length, 0);
  assert.match(result.reason, /changed after it was signed/);
});

test("adding a study to the request between the two signatures is caught", async () => {
  const a = await newKeys();
  const first = await approve(REQUEST, "first", a, subtle, "t1");
  // The second signer is shown a request with one more study in it.
  const widened = { ...REQUEST, studies: [...REQUEST.studies, "NCT99999999"] };
  const b = await newKeys();
  const second = await approve(widened, "second", b, subtle, "t2");
  const result = await verifyCoSigned(pack(widened, [first, second]), subtle, null);
  assert.equal(result.ok, false);
  assert.equal(result.approvals.find((one) => one.role === "first").valid, false);
  assert.equal(result.approvals.find((one) => one.role === "second").valid, true);
});

test("a second public key with no signature behind it does not make a request co-signed", async () => {
  const a = await newKeys();
  const b = await newKeys();
  const real = await approve(REQUEST, "first", a, subtle, "t1");
  const pretend = { ...real, role: "second", publicKey: await own(b), keyFingerprint: await fingerprint(await own(b), subtle) };
  const result = await verifyCoSigned(pack(REQUEST, [real, pretend]), subtle, null);
  assert.equal(result.ok, false);
  assert.equal(result.distinctKeys, 1);
});

test("forged signature bytes do not check out", async () => {
  const a = await newKeys();
  const b = await newKeys();
  const second = await approve(REQUEST, "second", b, subtle, "t2");
  second.value = btoa(String.fromCharCode(...new Uint8Array(64)));
  const result = await verifyCoSigned(pack(REQUEST, [await approve(REQUEST, "first", a, subtle, "t1"), second]), subtle, null);
  assert.equal(result.ok, false);
});

test("a signature from another request is not accepted for this one", async () => {
  const a = await newKeys();
  const b = await newKeys();
  const elsewhere = { ...REQUEST, requestId: "req-other", studies: ["NCT00000001"] };
  const borrowed = await approve(elsewhere, "second", b, subtle, "t2");
  const result = await verifyCoSigned(pack(REQUEST, [await approve(REQUEST, "first", a, subtle, "t1"), borrowed]), subtle, null);
  assert.equal(result.ok, false);
  assert.equal(result.approvals.find((one) => one.role === "second").valid, false);
});

test("the fingerprint shown comes from the key, not from what the sender claimed", async () => {
  const a = await newKeys();
  const approval = await approve(REQUEST, "first", a, subtle, "t1");
  const real = approval.keyFingerprint;
  approval.keyFingerprint = "0000000000000000";
  const result = await verifyCoSigned(pack(REQUEST, [approval]), subtle, null);
  assert.equal(result.approvals[0].fingerprint, real);
});

test("an approval whose key cannot be read is refused and says so", async () => {
  const a = await newKeys();
  const approval = await approve(REQUEST, "first", a, subtle, "t1");
  approval.publicKey = { kty: "EC", crv: "P-256", x: "not-a-key", y: "not-a-key" };
  const result = await verifyCoSigned(pack(REQUEST, [approval]), subtle, null);
  assert.equal(result.ok, false);
  assert.match(result.approvals[0].note, /Could not check this signature/);
});

test("when one browser holds both keys the page says one browser made both signatures", async () => {
  const a = await newKeys();
  const b = await newKeys();
  const signed = pack(REQUEST, [
    await approve(REQUEST, "first", a, subtle, "t1"),
    await approve(REQUEST, "second", b, subtle, "t2"),
  ]);
  // A browser that holds key A is asked about it; then one that holds both.
  const one = await verifyCoSigned(signed, subtle, await own(a));
  assert.equal(one.heldHere, 1);
  assert.match(one.reason, /holds one of them/);
  const none = await verifyCoSigned(signed, subtle, await own(await newKeys()));
  assert.equal(none.heldHere, 0);
  assert.match(none.reason, /holds neither of them/);
});

test("the way one person could still get two keys is written down, not hidden", async () => {
  // A second browser profile, a second device, or a wipe of this site's storage between
  // the two signatures all give a second key, and no browser can tell who holds it. That
  // is the hole in the claim. It is cheaper to name it than to have a judge find it.
  assert.match(DOES_NOT_PROVE, /two different people/);
  assert.match(DOES_NOT_PROVE, /second browser profile/);
  assert.match(DOES_NOT_PROVE, /clearing this site's storage/);
  assert.match(PROVES, /neither signature could be made without its key/);
  // And the claim never grows into the one it is not allowed to make.
  assert.ok(!/two different people pressed\.$/.test(PROVES));
  const a = await newKeys();
  const b = await newKeys();
  const signed = pack(REQUEST, [
    await approve(REQUEST, "first", a, subtle, "t1"),
    await approve(REQUEST, "second", b, subtle, "t2"),
  ]);
  const part = receiptApprovals(signed, await verifyCoSigned(signed, subtle, null));
  assert.match(part.oneKeyPerBrowser, /one key per browser/);
  assert.equal(part.doesNotProve, DOES_NOT_PROVE);
});

test("a role has to be first or second", async () => {
  const a = await newKeys();
  await assert.rejects(() => approve(REQUEST, "witness", a, subtle, "t"), /a role is "first" or "second"/);
});

test("an empty bundle is not mistaken for a co-signed request", async () => {
  const result = await verifyCoSigned({ request: REQUEST, approvals: [] }, subtle, null);
  assert.equal(result.ok, false);
  assert.match(result.reason, /not a QuietGene co-signed request/);
});

test("the genes that need two approvals are the inherited ones, however they are spelt", () => {
  assert.equal(approvalsNeeded({ gene: "CYP2C19" }).needsTwo, true);
  assert.equal(approvalsNeeded({ gene: "cyp2c19" }).needsTwo, true);
  assert.equal(approvalsNeeded({ gene: "HLA-B" }).needsTwo, true);
  assert.equal(approvalsNeeded({ gene: "HLA_B" }).needsTwo, true);
  // Every gene read from the DNA a person was born with, named in the table or not. The
  // table used to be the whole rule, and the demo's one working slip, for DMD, said one
  // approval was enough because nobody had added DMD.
  assert.equal(approvalsNeeded({ gene: "DMD" }).needsTwo, true);
  assert.equal(approvalsNeeded({ gene: "BRCA1" }).needsTwo, true);
  assert.equal(approvalsNeeded({ gene: "SLCO1B1" }).needsTwo, true);
  assert.equal(approvalsNeeded({ gene: "A-GENE-NOBODY-LISTED" }).needsTwo, true);
  assert.match(approvalsNeeded({ gene: "DMD" }).because, /X chromosome/, "and DMD's own list of relatives is not the usual one");
  // The two that genuinely speak for one person.
  assert.equal(approvalsNeeded({ gene: "KRAS", resultSource: "somatic" }).needsTwo, false);
  assert.equal(approvalsNeeded({}).needsTwo, false);
});

test("the reason a second approval is needed is put to the visitor in their own terms", () => {
  const need = approvalsNeeded({ gene: "CYP2C19" });
  // A walk of the published site found "You inherited CYP2C19 and they inherited it too",
  // where "they" had not been introduced, over a list of relatives that read as if all of
  // them had to approve. The reason now names who shares it before saying anything about
  // them, and the number of approvals needed is said separately.
  assert.match(need.because, /your parents, your brothers and sisters and your children/);
  assert.doesNotMatch(need.because, /\bthey\b(?![^.]*\bparents\b)/, "nothing should refer to people the sentence has not named yet");
  assert.match(need.shares, /any one of them, not all of them/);
  assert.ok(!/\bthe user\b|\bsubject\b|\bproband\b/i.test(need.because));
});

test("two keys that differ only in one coordinate are two keys", async () => {
  const a = await own(await newKeys());
  assert.equal(sameKey(a, a), true);
  assert.equal(sameKey(a, { ...a, x: `${a.x.slice(0, -1)}A` }), false);
  assert.equal(sameKey(a, null), false);
});

test("the receipt carries what the two signatures prove and what they do not", async () => {
  const a = await newKeys();
  const b = await newKeys();
  const signed = pack(REQUEST, [
    await approve(REQUEST, "first", a, subtle, "t1"),
    await approve(REQUEST, "second", b, subtle, "t2"),
  ]);
  const result = await verifyCoSigned(signed, subtle, null);
  const part = receiptApprovals(signed, result);
  assert.equal(part.approvals.length, 2);
  assert.equal(part.distinctKeys, 2);
  assert.equal(part.proves, PROVES);
  assert.equal(part.doesNotProve, DOES_NOT_PROVE);
  assert.match(part.signedMaterial, /keys sorted/);
  // A reader has to be able to check it themselves, so the bytes and the keys are there.
  assert.deepEqual(part.request, REQUEST);
  assert.ok(part.approvals.every((one) => one.publicKey && one.signature));
});

test("the receipt says how many of the signing keys the browser that wrote it held", async () => {
  const a = await newKeys();
  const b = await newKeys();
  const signed = pack(REQUEST, [
    await approve(REQUEST, "first", a, subtle, "t1"),
    await approve(REQUEST, "second", b, subtle, "t2"),
  ]);
  const part = receiptApprovals(signed, await verifyCoSigned(signed, subtle, await own(a)));
  assert.equal(part.keysHeldByTheBrowserThatWroteThis, 1);
});

test("a request travels in the part of the address the browser never sends", async () => {
  const a = await newKeys();
  const signed = pack(REQUEST, [await approve(REQUEST, "first", a, subtle, "t1")]);
  const fragment = toFragment(signed);
  // Base64url, so it survives being pasted into an address bar unchanged.
  assert.match(fragment, /^[A-Za-z0-9_-]+$/);
  const back = fromFragment(fragment);
  assert.deepEqual(back.request, REQUEST);
  assert.equal(back.approvals.length, 1);
  // And it still checks out after the round trip, which is the whole point.
  const result = await verifyCoSigned(back, subtle, null);
  assert.equal(result.approvals[0].valid, true);
});

test("a link that carries something else is refused rather than half read", () => {
  assert.throws(() => fromFragment(toFragment({ format: "someone.else.v1", request: {}, approvals: [] })), /does not carry a QuietGene request/);
  assert.throws(() => fromFragment(toFragment({ format: MATERIAL_TAG })), /carries no request to approve/);
  assert.throws(() => fromFragment("not-base64-at-all!!"), /./);
  assert.throws(() => fromFragment(""), /./);
});

test("a request with letters from outside English survives the round trip", () => {
  const accented = { ...REQUEST, country: "Türkiye", note: "Zürich · São Paulo" };
  assert.deepEqual(fromFragment(toFragment(pack(accented, []))).request, accented);
});

test("the second person reads four short lines, and a missing one is left out not guessed", () => {
  const full = summaryLines({
    gene: "CYP2C19",
    inPlainWords: "Their body breaks this kind of medicine down slowly.",
    goesTo: "TrialRules, a clinical trial registry",
    asks: "Whether 4 studies would take them",
    phenotype: "poor metabolizer",
  });
  assert.deepEqual(full.map((r) => r.label), ["The gene", "What it says", "Where it goes", "What comes back"]);
  // The jargon field is in the signed request but is never put in front of the second person.
  assert.ok(!JSON.stringify(full).includes("poor metabolizer"));
  const thin = summaryLines({ gene: "CYP2C19", goesTo: "   " });
  assert.deepEqual(thin, [{ label: "The gene", value: "CYP2C19" }]);
  assert.deepEqual(summaryLines(null), []);
});
