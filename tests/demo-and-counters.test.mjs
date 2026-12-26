// What the page says it sent, and what it really sent, have to be the same thing.
import test from "node:test";
import assert from "node:assert/strict";
import { App, GuidedDemo } from "../script.js?v=28";
import { registerActions } from "../site-actions.js?v=28";

const actionsByName = () => {
  const found = {};
  registerActions({ register: (a) => { found[a.name] = a; } });
  return found;
};

test("a receipt carries no genotype and no phenotype, whatever the assistant read", async () => {
  App.page.resetDemo();
  App.page.clearSentRecord();
  App.keyConnected = true;
  App.page.addMarker("CYP2C19", "*2/*2", "Poor Metabolizer");
  const actions = actionsByName();
  actions.get_site_state.execute();
  actions.check_prescreen.execute({ prescreenCode: "NCT05926271 CYP2C19 ex:poor" });
  actions.lookup_drug_gene_guidance.execute({ gene: "CYP2C19", drug: "clopidogrel" });
  await App.logQueue;
  const receipt = JSON.stringify(App.page.receiptPayload());
  for (const value of ["*2/*2", "Poor Metabolizer", "poor_metabolizer"]) {
    assert.equal(receipt.includes(value), false, `the receipt carries ${value}`);
  }
  assert.match(receipt, /fields: genotype, phenotype/, "it says which fields went instead");
});

test("every way a result reaches the AI provider is counted, and only when the model asks", async () => {
  App.page.resetDemo();
  App.page.clearSentRecord();
  App.keyConnected = true;
  App.page.addMarker("CYP2C19", "*2/*2", "Poor Metabolizer");
  // The page reads its own state to draw the screen. No model is involved, so nothing is
  // counted: that false count was the mirror image of the missing ones.
  App.page.getState();
  App.page.checkPrescreen("NCT05926271 CYP2C19 ex:poor");
  await App.logQueue;
  assert.equal(App.STATE.sentLog.filter((e) => /provider/.test(e.destination)).length, 0);
  const actions = actionsByName();
  actions.get_site_state.execute();
  actions.check_prescreen.execute({ prescreenCode: "NCT05926271 CYP2C19 ex:poor" });
  actions.lookup_drug_gene_guidance.execute({ gene: "CYP2C19", drug: "clopidogrel" });
  await App.logQueue;
  assert.equal(App.STATE.sentLog.filter((e) => /provider/.test(e.destination)).length, 3);
});

test("with no key connected nothing is recorded as going to a provider", async () => {
  App.page.resetDemo();
  App.page.clearSentRecord();
  App.keyConnected = false;
  actionsByName().get_site_state.execute();
  await App.logQueue;
  assert.equal(App.STATE.sentLog.filter((e) => /provider/.test(e.destination)).length, 0);
});

test("the demo records the address it really asked, not the sentence that stood for it", async () => {
  App.page.resetDemo();
  App.page.clearSentRecord();
  App.keyConnected = false;
  const before = globalThis.fetch;
  globalThis.fetch = async () => ({ ok: true, json: async () => ({ studies: [] }) });
  try {
    await GuidedDemo.search("CYP2C19", "Netherlands");
  } finally {
    globalThis.fetch = before;
  }
  const last = App.STATE.sentLog[App.STATE.sentLog.length - 1];
  assert.match(last.text, /clinicaltrials\.gov\/api\/v2\/studies\?/);
  assert.match(last.text, /query\.term=CYP2C19/);
  assert.match(last.text, /query\.locn=Netherlands/);
  assert.equal(App.STATE.sentCount, 1);
});

test("the medicine partner being unreachable leaves the CPIC answer working", () => {
  App.page.resetDemo();
  App.page.clearSentRecord();
  // The CPIC line comes from this site's own table, not from the other team's site, so a
  // visitor's medicine question is answered whether or not that site is up.
  const answer = App.page.lookupGuidance({ gene: "CYP2C19", drug: "clopidogrel" });
  assert.equal(answer.found, true, "an answer comes back");
  assert.match(answer.guidance, /prasugrel|ticagrelor/, "and it is the CPIC line");
  assert.equal(JSON.stringify(answer).includes("rxguard"), false, "and it needed no partner");
});

test("the agents are told what to say when a partner does not answer", async () => {
  const { readFileSync } = await import("node:fs");
  const network = readFileSync(new URL("../quietgene.network.json", import.meta.url), "utf8");
  assert.match(network, /did not answer: say so/, "the agents must be told to say when a partner did not answer");
  assert.match(network, /Error from/, "and which answers mean that");
});

test("folding the repeated readings hides none of them", async () => {
  // Five studies read the same way made five near-identical paragraphs. The
  // first is now shown whole and the rest wait behind one line. The thing that
  // must not happen is a study quietly dropping out of the demo, so this holds
  // the first reading and every later one to being shown.
  const { readFileSync } = await import("node:fs");
  const { fileURLToPath } = await import("node:url");
  const { dirname, join } = await import("node:path");
  const code = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "script.js"), "utf8");
  // noSlip joined the line when a study that turns the person down stopped offering a
  // slip: the sentence saying why sits under the first reading. The intent is unchanged,
  // so the check is on the first reading still being outside the fold.
  assert.match(code, /return lead \+ readings\[0\][^;]*\+ rest;/, "the first reading should be shown whole");
  assert.match(code, /readings\.slice\(1\)\.join\(/, "every later reading should go into the fold");
  assert.match(code, /\$\{n\} \$\{n === 1 \? "study" : "studies"\}/, "the fold should count the studies it holds, not guess");
});

const demoCode = () => {
  const { readFileSync } = require("node:fs");
  return readFileSync(new URL("../script.js", import.meta.url), "utf8");
};

test("the demo shows one step at a time, in place of the last", async () => {
  // A demo that adds a paragraph each time is unreadable on a phone: the thing
  // that changed is somewhere in a growing wall, and the button has moved. The
  // first person to try it could not tell that pressing had done anything.
  const { readFileSync } = await import("node:fs");
  const { fileURLToPath } = await import("node:url");
  const { dirname, join } = await import("node:path");
  const root = join(dirname(fileURLToPath(import.meta.url)), "..");
  const code = readFileSync(join(root, "script.js"), "utf8");
  const log = /log\(html\) \{[\s\S]*?\n  \},/.exec(code);
  assert.ok(log, "the demo should keep one place that puts a step on the screen");
  assert.match(log[0], /#guided-step/, "a step should go into the panel");
  assert.match(log[0], /panel\.innerHTML = html/, "it should replace the step before it, not add to it");
  assert.match(log[0], /transcript\.push\(html\)/, "every step should still be kept for the end");
  const page = readFileSync(join(root, "index.html"), "utf8");
  assert.match(page, /id="guided-step"/);
  assert.match(page, /id="guided-controls"/, "the buttons need one place of their own");
  assert.match(page, /id="guided-transcript"[^>]*hidden/, "the whole run waits until the end");
});

test("every step of the demo waits for the visitor to press", async () => {
  const { readFileSync } = await import("node:fs");
  const { fileURLToPath } = await import("node:url");
  const { dirname, join } = await import("node:path");
  const code = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "script.js"), "utf8");
  const step = /\n  step\(html[^)]*\) \{[\s\S]*?\n  \},/.exec(code);
  assert.ok(step, "the demo should keep one place that waits");
  assert.match(step[0], /new Promise/, "a step should not pass until it is pressed");
  assert.match(step[0], /GuidedDemo\.countStep\(\)/, "and should count itself");
  const counter = /countStep\(\) \{[\s\S]*?\n  \},/.exec(code);
  assert.ok(counter, "the demo should keep one place that counts");
  assert.match(counter[0], /Step \$\{GuidedDemo\.shown\} of \$\{GuidedDemo\.MAIN_STEPS\}/, "a visitor should see how much is left");
  // Count inside the main run only: the worked example and the rare-condition run are
  // separate runs with their own screens, not steps of this one.
  const body = /async run\(\) \{[\s\S]*?\n  \},/.exec(code);
  assert.ok(body, "the demo should keep one place that runs it");
  // The empty-country branch ends the run with its own fourth step, so it is one
  // path's step four, not a fifth step on the path that finds studies.
  const main = body[0].replace(/if \(!trials\.items\.length\) \{[\s\S]*?\n      \}/, "");
  const waited = (main.match(/await GuidedDemo\.step\(/g) || []).length;
  const shown = (main.match(/GuidedDemo\.stepNow\(/g) || []).length;
  assert.equal(waited + shown, 4, "the main run should be the four steps the counter promises");
  assert.match(code, /MAIN_STEPS: 4/);
  // The one step that does not wait is the one that opens the approval card, so the
  // visitor answers the question instead of pressing Next to be shown it.
  assert.match(code, /GuidedDemo\.stepNow\([\s\S]*?askApproval\(request\)/, "the step that asks should open its own card");
});

test("the demo has an end, and the rare condition is a choice at it", async () => {
  const { readFileSync } = await import("node:fs");
  const { fileURLToPath } = await import("node:url");
  const { dirname, join } = await import("node:path");
  const code = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "script.js"), "utf8");
  assert.match(code, /That is the whole demo/, "the run should say plainly that it is over");
  assert.match(code, /label: "Also try a rare condition"/, "the rare condition should be asked for, not tacked on");
  assert.doesNotMatch(code, /await GuidedDemo\.rareDiseaseLeg\(\);\n      \/\/ What to do next/, "it should no longer run on the end of the main demo");
});

test("a study that states no gene rule does not claim one is quoted", async () => {
  // The sentence said "the gene rule in them is the part quoted here" after a
  // verdict of no gene rule, so it sent a visitor looking for a quotation that
  // was not on the page.
  const { readFileSync } = await import("node:fs");
  const { fileURLToPath } = await import("node:url");
  const { dirname, join } = await import("node:path");
  const code = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "script.js"), "utf8");
  const sentence = /const toRead = t\.rules\.criteriaWords[\s\S]*?: "";/.exec(code);
  assert.ok(sentence, "the demo should still say how long the criteria are");
  assert.match(sentence[0], /quote \?/, "what it says next should depend on whether a rule was quoted");
  assert.match(sentence[0], /states no rule about a gene result at all/);
});

test("no step of the demo is a closed grey bar with nothing beside it", async () => {
  // A step whose whole content was one collapsed fold read as a step that said
  // nothing, which is the opposite of what showing one step at a time is for.
  const { readFileSync } = await import("node:fs");
  const { fileURLToPath } = await import("node:url");
  const { dirname, join } = await import("node:path");
  const code = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "script.js"), "utf8");
  for (const m of code.matchAll(/await GuidedDemo\.step\(`([^`]*)/g)) {
    assert.doesNotMatch(m[1], /^<details/, "a step should say something before it offers a fold");
  }
  assert.match(code, /Now the trials, and this is the part you decide/, "the step that asks should say so in a sentence");
});

test("the last step reads a study that can actually answer, when there is one", async () => {
  // Every study the first search returned stated no gene rule, so the demo ended on
  // "neither includes nor excludes you" five times over, and never showed the page
  // doing the thing the headline promises. A study that states a rule is read first.
  const { readFileSync } = await import("node:fs");
  const { fileURLToPath } = await import("node:url");
  const { dirname, join } = await import("node:path");
  const code = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "script.js"), "utf8");
  const fn = /readingStep\(items, country[^)]*\) \{[\s\S]*?\n  \},/.exec(code);
  assert.ok(fn, "the demo should keep one place that builds the last step");
  // The block grew when the slip candidate was recorded inside it, so what is held is
  // that a study with a rule is still the one put first, not how the lines are laid out.
  assert.match(fn[0], /rules\.length\) \{\s*readings\.unshift\(html\)/, "a study with a rule should be read first");
  assert.match(fn[0], /states a gene rule, so it can be answered/, "it should say when one can be answered");
  assert.match(fn[0], /states a gene rule,<\/b> `/, "and say plainly when none can");
  assert.match(fn[0], /registry\\u2019s own wording, not a limit of this page/, "the honest case should not read as a failure of the page");
  assert.doesNotMatch(fn[0], /geneticRules\s*=\s*\[/, "it must never invent a rule");
});

test("Run it again starts a new run even when the demo is waiting on a step", async () => {
  // Pressing it while the demo sat on a step did nothing at all: the old run still
  // held the lock, waiting for a press that was never coming. A visitor who had just
  // changed the country pressed it and watched the old answer sit there.
  const { readFileSync } = await import("node:fs");
  const { fileURLToPath } = await import("node:url");
  const { dirname, join } = await import("node:path");
  const code = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "script.js"), "utf8");
  const run = /async run\(\) \{[\s\S]*?\n  \},/.exec(code);
  assert.ok(run, "the demo should keep one place that runs it");
  assert.doesNotMatch(run[0], /if \(GuidedDemo\.running\) return;/, "a new run should take over, not give up");
  assert.match(run[0], /const myId = \+\+GuidedDemo\.runId;/, "each run should know whether it is still the current one");
  assert.match(run[0], /const stale = \(\) => myId !== GuidedDemo\.runId;/);
  // Every point where the old run could carry on after the new one started.
  const waits = (run[0].match(/await GuidedDemo\.(step|askApproval|search)\(/g) || []).length;
  const guards = (run[0].match(/if \(stale\(\)\) return;/g) || []).length;
  assert.ok(guards >= waits, `every wait should be followed by a check: ${waits} waits, ${guards} checks`);
  const release = /release\(\) \{[\s\S]*?\n  \},/.exec(code);
  assert.ok(release, "there should be one place that frees a waiting step");
  assert.match(release[0], /if \(waiting\) waiting\(false\)/, "the waiting step should be let go, as a decline");
});

test("the result line at the top says what this run showed, not every run since the page loaded", async () => {
  // A second run added its studies to the first run's, so the line said it had read six
  // studies and that one did not fit, over a step showing five that stated no rule.
  const { readFileSync } = await import("node:fs");
  const { fileURLToPath } = await import("node:url");
  const { dirname, join } = await import("node:path");
  const code = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "script.js"), "utf8");
  const reset = /reset\(\) \{[\s\S]*?\n  \},/.exec(code);
  assert.ok(reset, "the demo should keep one place that clears itself");
  assert.match(reset[0], /App\.STATE\.prescreenTally = null/, "a new run should start the tally again");
  assert.match(reset[0], /App\.prescreenedThisVisit = false/, "and should take the line off until it counts something");
});

test("a country with no rule-stating study is offered a worked example, not told to start over", async () => {
  // Telling a visitor to change the country and run it again is sending them away
  // from the one thing they came to see.
  const { readFileSync } = await import("node:fs");
  const { fileURLToPath } = await import("node:url");
  const { dirname, join } = await import("node:path");
  const code = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "script.js"), "utf8");
  assert.match(code, /label: "Show me an example from another country"/, "the example should be one press away");
  // The true branch now carries the referral slip, which is offered only when a study
  // could be answered, so the example and the slip are never on screen together.
  assert.match(code, /GuidedDemo\.lastRunHadRule \? (?:\[\]|slipButton) :/, "and offered only when this run could not answer");
  const example = /async exampleRun\(\) \{[\s\S]*?\n  \},/.exec(code);
  assert.ok(example, "the example should be a run of its own");
  // The page promises the only thing that leaves is what you approve on a card.
  assert.match(example[0], /guardOutbound/, "its request should go through the guard");
  assert.match(example[0], /await GuidedDemo\.askApproval\(request\)/, "and be approved on a card like the first");
  assert.doesNotMatch(code, /Set the country to Netherlands/, "the old start-over instruction should be gone");
});

test("the step that promises a button under it has one", async () => {
  const { readFileSync } = await import("node:fs");
  const { fileURLToPath } = await import("node:url");
  const { dirname, join } = await import("node:path");
  const code = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "script.js"), "utf8");
  assert.match(code, /The blue button under this step reads a study that does state one/,
    "step four should say where the worked example is");
  const body = /async run\(\) \{[\s\S]*?\n  \},/.exec(code)[0];
  assert.match(body, /await GuidedDemo\.step\(reading, GuidedDemo\.lastRunHadRule \? (?:\[\]|slipButton) : \[/,
    "and the button should sit on that step, not on the screen after it");
  assert.match(code, /step\(html, extra = \[\]\)/, "so a step has to be able to carry one");
});

test("only the main run numbers its steps", async () => {
  // The worked example opened on "Step 1 of 4", which is a different run's count.
  const { readFileSync } = await import("node:fs");
  const { fileURLToPath } = await import("node:url");
  const { dirname, join } = await import("node:path");
  const code = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "script.js"), "utf8");
  assert.equal((code.match(/Step \$\{GuidedDemo\.shown\} of/g) || []).length, 1,
    "one place should decide what the counter says");
  assert.match(/async run\(\) \{[\s\S]*?\n  \},/.exec(code)[0], /GuidedDemo\.counting = true/);
  assert.match(/async exampleRun\(\) \{[\s\S]*?\n  \},/.exec(code)[0], /GuidedDemo\.counting = false/);
  assert.match(code, /count\.hidden = !GuidedDemo\.counting/, "and hide it outside the main run");
});

test("the assistant panel stacks on its own width, not the window's", async () => {
  // On a wide screen the page puts the results beside the panel, so at 1100px the
  // panel itself was about 560px and its chat column was squeezed to a few words wide.
  const { readFileSync } = await import("node:fs");
  const { fileURLToPath } = await import("node:url");
  const { dirname, join } = await import("node:path");
  const css = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "assistant.css"), "utf8");
  assert.match(css, /#agent-app \{ container-type: inline-size; \}/, "the panel should be measurable");
  assert.match(css, /@container \(max-width: 700px\)/, "and should stack below 700px of its own");
  assert.match(css, /@media \(max-width: 900px\)/, "with the window rule kept for older browsers");
});

test("restarting the demo takes the old approval card away with it", async () => {
  // Changing the country and pressing "Run it again" while the approve card was open
  // left that card on screen, naming the country the visitor had just left, with its
  // Approve button beside the new run's Next.
  const { readFileSync } = await import("node:fs");
  const { fileURLToPath } = await import("node:url");
  const { dirname, join } = await import("node:path");
  const code = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "script.js"), "utf8");
  const reset = /reset\(\) \{[\s\S]*?\n  \},/.exec(code);
  assert.match(reset[0], /#guided-approve/, "a restart should clear the approval card");
  const ask = /askApproval\(request\) \{[\s\S]*?\n  \},/.exec(code);
  assert.ok(ask, "the demo should keep one place that asks");
  assert.match(ask[0], /GuidedDemo\.pending = resolve/, "a waiting card should be freeable");
  const release = /release\(\) \{[\s\S]*?\n  \},/.exec(code);
  assert.match(release[0], /waiting\(false\)/, "and should read as declined when it is freed");
  // Every run has to check it is still the current one after its card is answered.
  const example = /async exampleRun\(\) \{[\s\S]*?\n  \},/.exec(code)[0];
  assert.match(example, /const approved = await GuidedDemo\.askApproval\(request\);\s*\n\s*if \(myId !== GuidedDemo\.runId\) return;/);
});

test("a country with no recruiting study at all is offered the worked example too", async () => {
  // India returns nothing for this gene today, and that is the path the family
  // testers' browsers take. It ended on "change the country and run it again",
  // which leaves that visitor with no answer at all.
  const { readFileSync } = await import("node:fs");
  const { fileURLToPath } = await import("node:url");
  const { dirname, join } = await import("node:path");
  const code = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "script.js"), "utf8");
  const empty = /if \(!trials\.items\.length\) \{[\s\S]*?\n      \}/.exec(code);
  assert.ok(empty, "the demo should keep one place for a country with no studies");
  assert.match(empty[0], /label: "Show me an example from another country"/, "it should offer the example");
  assert.doesNotMatch(empty[0], /run it again/, "and should not send the visitor away empty-handed");
  // finish() writes over the same panel as a step, so a step shown and finished in
  // the same breath is never read: the visitor saw only the closing line.
  assert.match(empty[0], /await GuidedDemo\.step\(/, "its answer should be a step that waits");
  assert.doesNotMatch(empty[0], /GuidedDemo\.stepNow\(/, "not one written over at once");
});

test("a button offered on a step can actually start its run", async () => {
  // The worked example and the rare-condition run both gave up when another run was
  // going, and both are offered on a step that is parked waiting for a press. So the
  // button cleared the controls and did nothing: the demo simply stopped.
  const { readFileSync } = await import("node:fs");
  const { fileURLToPath } = await import("node:url");
  const { dirname, join } = await import("node:path");
  const code = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "script.js"), "utf8");
  assert.doesNotMatch(code, /if \(GuidedDemo\.running\) return;/,
    "no run should give up because another is parked on a step");
  for (const name of ["exampleRun", "rareDiseaseRun"]) {
    const start = code.indexOf(`async ${name}() {`);
    assert.ok(start > 0, `${name} should exist`);
    const body = code.slice(start, code.indexOf("\n  },", start));
    assert.match(body, /GuidedDemo\.runId/, `${name} should take over as the current run`);
    assert.match(body, /GuidedDemo\.reset\(\)/, `${name} should clear the run it took over from`);
  }
});

test("a country reads as a country does in a sentence", async () => {
  // The payoff line said "from Netherlands".
  const { readFileSync } = await import("node:fs");
  const { fileURLToPath } = await import("node:url");
  const { dirname, join } = await import("node:path");
  const code = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "script.js"), "utf8");
  const fn = /inProse\(country\) \{[\s\S]*?\n  \},/.exec(code);
  assert.ok(fn, "the demo should keep one place that writes a country into prose");
  for (const name of ["Netherlands", "United Kingdom", "United States"]) assert.match(fn[0], new RegExp(name));
  // The request itself must keep the registry's spelling: the guard only passes the
  // exact shape, so an article there would make it a different request.
  const request = /const request = `Recruiting CYP2C19 trials in \$\{country\}\?`;/.exec(code);
  assert.ok(request, "the example's request should name the country plainly");
  assert.doesNotMatch(code, /trials in \$\{GuidedDemo\.inProse/, "no request should carry an article");
});

test("the answer leads with a sentence that needs no biology", async () => {
  const { readFileSync } = await import("node:fs");
  const { fileURLToPath } = await import("node:url");
  const { dirname, join } = await import("node:path");
  const code = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "script.js"), "utf8");
  const fn = /plainVerdict\(check\) \{[\s\S]*?\n  \},/.exec(code);
  assert.ok(fn, "the demo should keep one place that says the answer plainly");
  for (const verdict of ["gene_rules_not_met", "gene_rules_met", "cannot_tell"]) {
    assert.match(fn[0], new RegExp(verdict), `${verdict} should have plain words`);
  }
  assert.match(fn[0], /breaks this kind of medicine down slowly/, "it should say what the result means");
  // "You" only when the result is the visitor's own; the vault's belongs to a made-up person.
  assert.match(fn[0], /m\.fromFile/, "whose result it is should decide whether it says you");
  const reading = /readingStep\(items, country, oneOnly = false\) \{[\s\S]*?\n  \},/.exec(code);
  assert.match(reading[0], /GuidedDemo\.plainVerdict\(check\)\s*\n\s*\+ `<details/,
    "the plain sentence should come first and the study's own words after it");
});

test("the page does not say nothing was sent right after a request went out", async () => {
  // The visitor had just approved sending a gene name and a country.
  const { readFileSync } = await import("node:fs");
  const { fileURLToPath } = await import("node:url");
  const { dirname, join } = await import("node:path");
  const code = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "script.js"), "utf8");
  assert.doesNotMatch(code, /read in this browser with nothing sent/);
  assert.match(code, /Only the gene name and the country were sent; your result stayed here/);
});

test("a step's own offer is the blue button, not Next", async () => {
  const { readFileSync } = await import("node:fs");
  const { fileURLToPath } = await import("node:url");
  const { dirname, join } = await import("node:path");
  const code = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "script.js"), "utf8");
  const step = /\n  step\(html[^)]*\) \{[\s\S]*?\n  \},/.exec(code);
  assert.match(step[0], /leads\.length \? "btn-reset" : "btn-primary"/, "Next should step aside for a lead button");
  assert.match(step[0], /row\.append\(\.\.\.leads, next, \.\.\.rest\)/, "and the lead should come first");
  assert.match(code, /label: "Show me an example from another country", primary: true/,
    "the example is the step's own offer, in plain words");
  const css = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "index.html"), "utf8");
  assert.match(css, /\.demo-controls:not\(:empty\) \{[^}]*gap: 12px/, "the buttons should not touch");
});
