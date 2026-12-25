// A widget is drawn on the same screen as the answer, so it is checked with it. And the
// page's claims about the shared pieces have to be ones the code keeps.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { presentationText } from "../runtime/ui.js";

const read = (name) => readFileSync(new URL(`../${name}`, import.meta.url), "utf8");

test("everything a widget would show is gathered for the screen", () => {
  const presentation = {
    version: 1,
    components: [{
      id: "x",
      kind: "html",
      title: "Finish matching",
      html: '<p>You are eligible for NCT05926271. <a href="https://trial-verify.example/upload">Upload your file</a></p>',
    }],
  };
  const text = presentationText(presentation);
  assert.match(text, /trial-verify\.example/, "a link target in a widget must reach the screen");
  assert.match(text, /eligible for NCT05926271/, "and so must its claim");
  assert.equal(presentationText(null), "");
});

test("the runtime draws neither the text nor the widget when the page holds one back", () => {
  const ui = read("runtime/ui.js");
  assert.match(ui, /const together = widget \? `\$\{clean\}\\n\$\{widget\}` : clean;/);
  assert.match(ui, /presentation = null;/, "a held-back answer must take its widget with it");
  assert.match(read("runtime/README.md"), /second path to the screen/, "the edit must be written down");
});

test("the licence the page claims is the licence the repository carries", () => {
  const licence = read("LICENSE");
  assert.match(licence, /Apache License/);
  assert.match(licence, /Version 2\.0/);
  for (const file of ["PRESCREEN.md", "ANSWER-SCREEN.md", "CPIC-LOOKUP.md"]) {
    assert.doesNotMatch(read(file), /no licence file yet/, `${file} still says there is no licence`);
  }
});

test("the page does not call a piece dependency-free when it imports its neighbour", () => {
  assert.match(read("prescreen-badge.js"), /import .* from "\.\/prescreen\.js(\?v=[^"]*)?"/);
  const page = read("index.html");
  assert.doesNotMatch(page, /Each is a single file with no dependencies/);
  assert.match(page, /the badge is one file that imports the pre-screen beside it/);
});

test("the badge says what it can promise and what it cannot", () => {
  const badge = read("prescreen-badge.js");
  assert.match(badge, /This check sends nothing\. The page around it can see what you choose\./);
  assert.doesNotMatch(badge, /Your answers were not sent anywhere\.<\/p>/);
  assert.match(read("PRESCREEN.md"), /it can see what the visitor chooses/);
});

test("a code the reader would accept is not refused before it gets there", () => {
  const actions = read("site-actions.js");
  const stated = /prescreenCode: \{ type: "string", maxLength: (\d+)/.exec(actions);
  assert.ok(stated, "the action must state a limit");
  const parser = /text\.length > (\d+)/.exec(read("prescreen.js"));
  assert.ok(parser, "the parser must state a limit");
  assert.equal(Number(stated[1]), Number(parser[1]), "the two limits have to be the same number");
});
