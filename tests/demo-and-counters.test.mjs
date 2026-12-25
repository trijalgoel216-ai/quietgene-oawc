// What the page says it sent, and what it really sent, have to be the same thing.
import test from "node:test";
import assert from "node:assert/strict";
import { App, GuidedDemo } from "../script.js?v=9";
import { registerActions } from "../site-actions.js?v=9";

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
  assert.match(code, /GuidedDemo\.log\(readings\[0\]\)/, "the first reading should be shown whole");
  assert.match(code, /readings\.slice\(1\)\.join\(/, "every later reading should go into the fold");
  assert.match(code, /\$\{n\} \$\{n === 1 \? "study" : "studies"\}/, "the fold should count the studies it holds, not guess");
});
