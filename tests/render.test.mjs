// The chat's Markdown shows star alleles and escaped characters as written.
import assert from "node:assert/strict";
import test from "node:test";

class El {
  constructor(tag) { this.tag = tag; this.children = []; this.classList = { add() {} }; }
  set textContent(v) { this.children = [String(v)]; }
  append(...nodes) { this.children.push(...nodes); }
  replaceChildren() { this.children = []; }
  setAttribute() {}
  get html() { return this.children.map((c) => (typeof c === "string" ? c : c.tag === "#text" ? c.text : `<${c.tag}>${c.html}</${c.tag}>`)).join(""); }
}
globalThis.document = {
  createElement: (tag) => new El(tag),
  createTextNode: (text) => ({ tag: "#text", text }),
};
const { renderMarkdown } = await import("../runtime/cruse-render.js");

function render(text) {
  const box = new El("div");
  renderMarkdown(box, text);
  return box.html;
}

test("star alleles show as written", () => {
  const out = render("Your genotype is *2/*17: *2 is no function and *17 is increased function.");
  assert.match(out, /\*2\/\*17: \*2 is no function and \*17 is increased function\./);
  assert.doesNotMatch(out, /<em>/);
});

test("escaped asterisks show without the backslash", () => {
  const out = render("CYP2C19 \\*2/\\*17 (\\*17 increased function)");
  assert.match(out, /CYP2C19 \*2\/\*17 \(\*17 increased function\)/);
  assert.doesNotMatch(out, /\\/);
});

test("ordinary emphasis and bold still work", () => {
  const out = render("This is *information only* and **not advice**.");
  assert.match(out, /<em>information only<\/em>/);
  assert.match(out, /<strong>not advice<\/strong>/);
});

test("every link in the top navigation points at a section that exists", async () => {
  // A nav that scrolls nowhere is worse than no nav, and the rivals all have one.
  const { readFileSync } = await import("node:fs");
  const { fileURLToPath } = await import("node:url");
  const { dirname, join } = await import("node:path");
  const page = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "index.html"), "utf8");
  const nav = /<nav class="sitenav"[\s\S]*?<\/nav>/.exec(page);
  assert.ok(nav, "the page should have a section navigation");
  const targets = [...nav[0].matchAll(/href="#([^"]+)"/g)].map((m) => m[1]);
  assert.ok(targets.length >= 4, "the navigation should reach the panels a judge wants to run");
  for (const id of targets) {
    assert.ok(page.includes(`id="${id}"`), `the navigation points at #${id}, which is not on the page`);
  }
});
