// The real-key flow without a model: the site's own runtime builds each agent's tools from
// the published network and the site's actions, then runs the calls a model would make.
// Run: node --test --test-force-exit tests/
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { StubDocument } from "./stub_document.mjs";
import { StubOption } from "./stub_option.mjs";
globalThis.document = StubDocument.fromHtml(await readFile(new URL("../index.html", import.meta.url), "utf8"), "http://localhost:8080/");
globalThis.Option = StubOption;
for (const sel of [".chip[data-prompt], .chip[data-prompt-template]", ".chip[data-prompt-template]"]) document.provide(sel, []);
const { App } = await import("../script.js");
const { registerActions } = await import("../site-actions.js");
const { ActionRegistry } = await import("../runtime/actions.js");
const { AgentNetwork } = await import("../runtime/kernel.js");
const { buildToolTable, dispatchToolCall } = await import("../runtime/runner.js");

const PAGE = "https://trijalgoel216-ai.github.io";
const networkJson = JSON.parse(await readFile(new URL("../biopassport.network.json", import.meta.url), "utf8"));
const manifest = JSON.parse(await readFile(new URL("../agent-manifest.json", import.meta.url), "utf8"));

function context() {
  const registry = new ActionRegistry();
  registerActions({ register: (def) => registry.register({ base: PAGE, network: "biopassport" }, { availability: "local-only", ...def }) });
  return {
    network: new AgentNetwork(networkJson, "biopassport"),
    manifest,
    actions: registry,
    baseOrigin: PAGE,
    displayOrigin: "trijalgoel216-ai.github.io",
    isTop: true,
    confirmWebsiteActions: async () => true,
    trace: { note() {} },
  };
}

async function tools(ctx, agent) {
  const table = await buildToolTable(ctx, ctx.network.getAgentSpec(agent), [], null);
  return table;
}

test("the front agent gets its site tools, the explainer and TrialNode", async () => {
  const ctx = context();
  const names = [...(await tools(ctx, "passport_coordinator")).toolByName.keys()];
  for (const want of ["website_get_site_state", "website_set_search_country", "website_set_share_scope", "website_revoke_passport_access", "pgx_explainer"]) {
    assert.ok(names.includes(want), `${want} missing from ${names.join(", ")}`);
  }
  assert.ok(names.some((n) => n.startsWith("trialnode")), `no TrialNode tool in ${names.join(", ")}`);
});

test("the explainer reads the CPIC table through the site's action", async () => {
  const ctx = context();
  const table = await tools(ctx, "pgx_explainer");
  const entry = table.toolByName.get("website_lookup_drug_gene_guidance");
  assert.ok(entry, `explainer tools: ${[...table.toolByName.keys()].join(", ")}`);
  const out = await dispatchToolCall(ctx, entry, { gene: "CYP2C19", drug: "clopidogrel" }, null, []);
  const text = JSON.stringify(out);
  assert.match(text, /prasugrel or ticagrelor/);
  assert.match(text, /PMC9287492/);
});

test("the vault read a model gets carries no name, alias or token value", async () => {
  const ctx = context();
  const entry = (await tools(ctx, "passport_coordinator")).toolByName.get("website_get_site_state");
  const text = JSON.stringify(await dispatchToolCall(ctx, entry, {}, null, []));
  assert.doesNotMatch(text, /Elena|Rossi|User-8841|TOK-BIO/);
  assert.match(text, /CYP2C19/);
  void App;
});

const { requiresThirdPartyApproval } = await import("../runtime/runner.js");

test("RxGuard Commons, another team's site, is a tool and the runtime asks the visitor before calling it", async () => {
  const ctx = context();
  const names = [...(await tools(ctx, "passport_coordinator")).toolByName.keys()];
  assert.ok(names.some((n) => n.includes("rxguard")), names.join(", "));
  assert.equal(requiresThirdPartyApproval("https://ihnpop.github.io/rxguard-commons/rxguard_commons", PAGE), true);
});

test("TrialNode is on a second origin, so the runtime asks the visitor before calling it", { todo: "TrialNode still shares BioPassport's origin; moving it to its own origin makes this pass" }, () => {
  const trialnode = networkJson.tools.find((t) => t.name === "passport_coordinator").tools.find((t) => t.includes("trialnode"));
  assert.equal(requiresThirdPartyApproval(trialnode, PAGE), true);
});
