// The page says which code the browser may run and where it may send things. The challenge's
// spec asks for it, and this page keeps a vault, and an AI key when one is connected, in
// browser storage on an origin shared with every other page this account publishes.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

const page = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const policy = (page.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/) || [])[1] || "";

test("the page carries a policy", () => {
  assert.notEqual(policy, "", "index.html has no Content-Security-Policy");
});

test("the policy holds the parts that matter", () => {
  for (const rule of ["default-src 'self'", "script-src 'self'", "object-src 'none'",
                      "base-uri 'none'", "worker-src 'self'"]) {
    assert.ok(policy.includes(rule), `the policy no longer says ${rule}`);
  }
});

test("the policy does not let script run from anywhere, or from a string", () => {
  const scriptSrc = (policy.match(/script-src ([^;]+)/) || [])[1] || "";
  for (const loose of ["'unsafe-inline'", "'unsafe-eval'", "*", "data:"]) {
    assert.ok(!scriptSrc.includes(loose), `script-src has become loose: ${loose}`);
  }
});

test("the page has nothing a strict script rule would break", () => {
  // script-src 'self' blocks an inline script and an inline handler, so neither may appear.
  assert.doesNotMatch(page, /<script(?![^>]*\ssrc=)[^>]*>[^<]/, "an inline script would be blocked");
  assert.doesNotMatch(page, /\son(click|load|change|submit|input|error)=/, "an inline handler would be blocked");
});

test("the runtime builds no code from a string, which the policy forbids", () => {
  // If this ever changes, the policy has to change with it, and that is the point of the check.
  const dir = new URL("../runtime/", import.meta.url).pathname;
  for (const file of readdirSync(dir).filter((f) => f.endsWith(".js"))) {
    const text = readFileSync(dir + file, "utf8");
    assert.doesNotMatch(text, /\beval\(/, `${file} calls eval, which the policy blocks`);
    assert.doesNotMatch(text, /\bnew Function\(/, `${file} builds a function from a string`);
  }
});
