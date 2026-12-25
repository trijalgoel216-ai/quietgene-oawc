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

test("every fold on the page opens and closes where it should", async () => {
  // A <details> whose closing tag lands somewhere else still renders, and every
  // other check still passes, while a panel quietly moves under the wrong label.
  // This check reads the page as a browser nests it, so that cannot happen twice.
  const { readFileSync } = await import("node:fs");
  const { fileURLToPath } = await import("node:url");
  const { dirname, join } = await import("node:path");
  const page = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "index.html"), "utf8");
  const tags = [...page.matchAll(/<details\b[^>]*>|<\/details>/gi)];
  const open = [];
  for (const t of tags) {
    if (t[0].startsWith("</")) {
      assert.ok(open.length, "a </details> closes a fold that was never opened");
      open.pop();
    } else {
      open.push(t.index);
    }
  }
  assert.equal(open.length, 0, `${open.length} fold(s) on the page are never closed`);
});

test("nothing a first-time visitor needs is two taps deep", async () => {
  // The panels marked "deep" are the ones folded away from the first screen.
  // One of those inside another means two taps to reach something, and the
  // sample DNA file was briefly buried that way. A judges-only fold may still
  // carry a second level of detail inside a panel, which is why this counts
  // only the "deep" ones.
  const { readFileSync } = await import("node:fs");
  const { fileURLToPath } = await import("node:url");
  const { dirname, join } = await import("node:path");
  const page = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "index.html"), "utf8");
  const tags = [...page.matchAll(/<details\b[^>]*>|<\/details>/gi)];
  const stack = [];
  for (const t of tags) {
    if (t[0].startsWith("</")) stack.pop();
    else {
      const isDeep = /class="[^"]*\bdeep\b/.test(t[0]);
      assert.ok(!(isDeep && stack.includes(true)), `a folded panel opens inside another at character ${t.index}`);
      stack.push(isDeep);
    }
  }
});

test("the made-up sample DNA file is one tap from the file reader", async () => {
  // Someone who has no 23andMe file still has to be able to try that path.
  const { readFileSync } = await import("node:fs");
  const { fileURLToPath } = await import("node:url");
  const { dirname, join } = await import("node:path");
  const page = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "index.html"), "utf8");
  const at = page.indexOf("samples/synthetic-23andme-demo.txt");
  assert.ok(at > 0, "the page should offer the made-up sample file");
  const before = page.slice(0, at);
  const opens = (before.match(/<details\b/gi) || []).length;
  const closes = (before.match(/<\/details>/gi) || []).length;
  assert.ok(opens - closes <= 1, "the sample file sits more than one fold deep");
});

test("no fold is left open where the browser would close it early", async () => {
  // A stray </details> can balance the count by luck and still close a panel
  // in the wrong place: the browser then shuts the fold at the next </div>,
  // and whatever should have been folded away sits open on the page instead.
  // Counting tags cannot see that, so this walks the nesting itself.
  const { readFileSync } = await import("node:fs");
  const { fileURLToPath } = await import("node:url");
  const { dirname, join } = await import("node:path");
  const page = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "index.html"), "utf8");
  const stack = [];
  for (const t of page.matchAll(/<(details|div|section|nav)\b[^>]*>|<\/(details|div|section|nav)>/gi)) {
    const close = t[0].startsWith("</");
    const name = (close ? t[2] : t[1]).toLowerCase();
    if (close) {
      assert.equal(stack[stack.length - 1], name, `</${name}> at character ${t.index} closes a <${stack[stack.length - 1]}>`);
      stack.pop();
    } else stack.push(name);
  }
  assert.equal(stack.length, 0, `${stack.length} element(s) are never closed: ${stack.join(", ")}`);
});

test("the two add-a-result forms wait behind their own label", async () => {
  // Two blank forms open beside the demo were the first thing a visitor met
  // in the panel, ahead of their own results.
  const { readFileSync } = await import("node:fs");
  const { fileURLToPath } = await import("node:url");
  const { dirname, join } = await import("node:path");
  const page = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "index.html"), "utf8");
  const fold = /<details class="add-by-hand">[\s\S]*?<\/details>/.exec(page);
  assert.ok(fold, "the add-a-result panel should be a fold");
  assert.match(fold[0], /id="add-marker-form"/, "the gene form should sit inside the fold");
  assert.match(fold[0], /id="add-report-form"/, "the report form should sit inside the fold");
});
