// The second person's page is the one screen in this project a stranger sees first, on
// their own phone, about somebody else's gene result. It has no second chance to explain
// itself, so these checks hold it to that: every id the script reaches for exists, no id
// exists twice, every word that arrived from another browser is escaped, and the page
// never offers a button to press when there is nothing to agree to.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (name) => readFileSync(new URL(`../${name}`, import.meta.url), "utf8");
const page = read("cosign.html");
const script = read("cosign-page.js");

/** Every id the page declares, in the order it declares them. */
const declaredIds = [...page.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]);
/** Every id the script asks the page for. */
const usedIds = [...script.matchAll(/\bel\("([^"]+)"\)/g)].map((m) => m[1]);

test("every id the script reaches for is on the page", () => {
  for (const id of new Set(usedIds)) {
    assert.ok(declaredIds.includes(id), `the script asks for #${id} and the page has no such element`);
  }
});

test("no id is on the page twice", () => {
  // Two panels once carried one id between them, and the browser hands back only the
  // first, so the panel a visitor actually read stayed empty.
  const seen = new Set();
  for (const id of declaredIds) {
    assert.ok(!seen.has(id), `#${id} is on the page twice, so the script can only reach one of them`);
    seen.add(id);
  }
});

test("every panel the script can show exists, and every panel can be shown", () => {
  const inScript = [...script.matchAll(/show\("([^"]+)"\)/g)].map((m) => m[1]);
  const listed = /for \(const name of \[([^\]]+)\]/.exec(script);
  assert.ok(listed, "the script should hold one list of the panels it hides");
  const hideable = [...listed[1].matchAll(/"([^"]+)"/g)].map((m) => m[1]);
  for (const name of new Set(inScript)) {
    assert.ok(hideable.includes(name), `the script shows "${name}" but never hides it, so two panels could be on screen at once`);
    assert.ok(declaredIds.includes(`panel-${name}`), `the page has no #panel-${name}`);
  }
  for (const name of hideable) {
    assert.ok(inScript.includes(name), `#panel-${name} can be hidden but nothing ever shows it`);
  }
});

test("every panel starts hidden, so nothing flashes up before the link is read", () => {
  for (const id of declaredIds.filter((d) => d.startsWith("panel-"))) {
    const tag = new RegExp(`<section[^>]*id="${id}"[^>]*>`).exec(page);
    assert.ok(tag, `#${id} should be a section`);
    assert.match(tag[0], /\bhidden\b/, `#${id} should start hidden`);
  }
});

test("nothing from another browser reaches the page unescaped", () => {
  // The request, its wording and the first approval all arrive from somewhere else. Every
  // one of them is written with textContent, or through escapeHtml on its way into HTML.
  const htmlWrites = [...script.matchAll(/\.innerHTML\s*=\s*([^;]+);/gs)].map((m) => m[1]);
  assert.ok(htmlWrites.length, "the summary is drawn as HTML, so there should be something to check");
  for (const write of htmlWrites) {
    const interpolated = [...write.matchAll(/\$\{([^}]+)\}/g)].map((m) => m[1].trim());
    for (const value of interpolated) {
      assert.match(value, /^escapeHtml\(|^html$/, `"${value}" goes into HTML without escapeHtml around it`);
    }
  }
  assert.match(script, /const escapeHtml = \(text\) => String\(text\)\.replace\(\/\[&<>"'\]\/g/);
});

test("the page carries no script or handler of its own, because its rules forbid both", () => {
  const inline = page.replace(/<script type="module" src="[^"]+"><\/script>/g, "");
  assert.doesNotMatch(inline, /<script/, "an inline script would be refused by this page's own policy");
  assert.doesNotMatch(page, /\son[a-z]+="/, "an onclick attribute would be refused the same way");
  assert.match(page, /script-src 'self'/);
});

test("this page can reach no other site, because it has nothing to ask one", () => {
  // The main page lets a visitor bring their own AI provider, so its policy allows https.
  // This one reads an address, makes a key, signs and stops.
  const policy = /<meta http-equiv="Content-Security-Policy" content="([^"]+)"/.exec(page);
  assert.ok(policy, "the page should declare where it may send things");
  assert.match(policy[1], /connect-src 'self'(;|$)/, "nothing on this page needs another origin");
  assert.match(policy[1], /frame-src 'none'/);
  assert.doesNotMatch(script, /fetch\(|XMLHttpRequest|sendBeacon/);
});

test("the request is read from the part of the address a browser never sends", () => {
  assert.match(script, /location\.hash/);
  assert.doesNotMatch(script, /location\.search|URLSearchParams\(location/);
  assert.match(page, /after the #/, "and the page says so, because it is the reason this is private");
});

test("a link with nothing to agree to offers no button to press", () => {
  // An empty summary used to fall through to the panel with Approve on it.
  const start = script.indexOf("if (!drawSummary(request))");
  assert.ok(start > -1, "the script should check whether there was anything to show");
  const branch = script.slice(start, start + 400);
  assert.match(branch, /show\("bad-link"\)/);
  assert.doesNotMatch(branch, /show\("ready"\)/);
});

test("the browser that approved first is told so instead of being let through", () => {
  assert.match(script, /sameKey\(first\.publicKey, Page\.mine\)/);
  assert.match(script, /show\("same-browser"\)/);
  assert.match(page, /This is the browser that made the first approval/);
  assert.match(page, /the same key would be approving twice/);
});

test("a first approval that does not check out stops the page before it offers anything", () => {
  const start = script.indexOf("if (!firstApproval || !firstApproval.valid)");
  assert.ok(start > -1, "the approval already in the link should be checked");
  assert.ok(start < script.indexOf('show("ready")'), "and checked before the page offers to sign");
});

test("the page says what two approvals prove and what they do not, in the shared wording", () => {
  assert.match(script, /PROVES/);
  assert.match(script, /DOES_NOT_PROVE/);
  assert.match(page, /What two approvals prove/);
  assert.match(page, /What they do not prove/);
});

test("the page tells a stranger plainly, with no word they would have to look up", () => {
  const visible = page
    .replace(/<style[\s\S]*?<\/style>/g, "")
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<[^>]+>/g, " ");
  for (const word of ["phenotype", "metabolizer", "ECDSA", "P-256", "SHA-256", "nonce", "JWK", "base64", "canonical", "IndexedDB", "cryptographic"]) {
    assert.ok(!new RegExp(word, "i").test(visible), `a stranger should not have to look up "${word}"`);
  }
  assert.match(visible, /A gene result is partly yours too/);
  assert.match(visible, /nothing of yours is being shared/);
});

test("declining says plainly that nothing was sent and nothing is owed", () => {
  assert.match(page, /Nothing was approved/);
  assert.match(page, /nothing for you to undo and nothing to tell anyone/);
  const decline = script.slice(script.indexOf("function onDecline"));
  assert.doesNotMatch(decline.slice(0, 300), /fetch|approve\(/, "declining should sign nothing and send nothing");
});

test("the page says what it is not, because a stranger could take it for a clinic", () => {
  assert.match(page, /not a medical service/);
  assert.match(page, /gives no medical advice/);
  assert.match(page, /href="index\.html"/, "and offers a way to see what the site is");
});

test("the receipt's key and the second person's key come from one place", () => {
  // Two copies of the key code would drift, and a second copy that made a second key
  // would quietly turn the two-signature rule into a formality.
  const key = read("browser-key.js");
  const main = read("script.js");
  assert.match(key, /dbName: "biopassport-keys"/);
  // What matters is that the main page takes its key from that one module, not which of
  // the module's names it happens to need today.
  assert.match(main, /import \{[^}]*\bkeyPair\b[^}]*\} from "\.\/browser-key\.js/);
  assert.doesNotMatch(main, /indexedDB\.open/, "script.js should not open the key store itself any more");
  assert.match(script, /from "\.\/browser-key\.js/);
  assert.equal((key.match(/generateKey/g) || []).length, 1, "one place makes the key");
});

// ---- What a live walk of the published site found. ----
//
// Three faults, each of a kind a static check can hold from coming back.

test("every run that reads a study offers the slip, because one of them did not", () => {
  // The worked example is the path a visitor takes when their own country has no
  // rule-stating study, which is what India returns today. It ended without the offer,
  // so the one country the first-time visitors will use could not reach the feature.
  const code = read("script.js");
  assert.match(code, /slipOffer\(\) \{/, "one place should build the offer");
  const runs = ["async run\\(\\) \\{", "async exampleRun\\(\\) \\{", "async rareDiseaseRun\\(\\) \\{"];
  for (const head of runs) {
    const body = new RegExp(`${head}[\\s\\S]*?\\n  \\},`).exec(code);
    assert.ok(body, `the demo should keep one place for ${head}`);
    assert.match(body[0], /GuidedDemo\.slipOffer\(\)/, `${head} should offer the slip, not lose it`);
  }
  // And the offer is built in one place, so a fourth run cannot be given a different one.
  assert.equal((code.match(/label: "Make a referral slip"/g) || []).length, 1);
});

test("the returned slip never calls a signature yours unless this browser holds its key", () => {
  // The panel said "You" for the first approval wherever it was opened, including in the
  // browser of the person the slip was handed to, where it was simply false.
  const code = read("script.js");
  const fn = /function signerName\(one\) \{[\s\S]*?\n\}/.exec(code);
  assert.ok(fn, "one place should decide what a signer is called");
  assert.match(fn[0], /if \(one\.heldHere\) return "You, on this browser";/);
  assert.match(fn[0], /"The first person"/);
  assert.match(fn[0], /"The second person"/);
  // The old line is gone, and nothing says "You" from the role alone.
  assert.doesNotMatch(code, /one\.role === "first" \? "You"/);
});

test("a person is shown a time they can read, not the one the file stores", () => {
  // A visitor was shown 2026-12-26T03:41:00.000Z, which is what gets signed and not what
  // anyone reads. Both screens that show a signing time now convert it.
  const code = read("script.js");
  assert.match(code, /function readableTime\(at\) \{/);
  assert.match(code, /readableTime\(one\.at\)/, "the returned slip should convert it");
  assert.match(script, /new Date\(firstApproval\.at\)/, "and so should the second person's page");
  for (const text of [code, script]) {
    assert.match(text, /toLocaleString\(\)/);
    assert.match(text, /Number\.isNaN\(when\.getTime\(\)\)/, "an unreadable time should say so rather than print NaN");
  }
});
