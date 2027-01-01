// QuietGene asks Agent Customs, another team's site, to inspect TrialRules.
//
// Why it exists: until now the only check on the partner was our own. The hash check
// proves TrialRules has not changed since we pinned it; it says nothing about what
// TrialRules does. An inspector outside this team can say that, and a visitor should be
// able to hear it from someone who is not us.
//
// What these checks hold it to: the only thing that leaves is our own partner's published
// address, no part of the request comes from the visitor, and nothing the inspector says
// is repeated as proof. The demo and the hash check must carry on when the inspector is
// unreachable, because a page that needs another team's site to be up is a page that
// breaks on the day it is judged.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { EgressGuard } from "../script.js?v=32";
import { KNOWN, laneFor } from "../boundary-map.js?v=32";

const HERE = new URL("../", import.meta.url).pathname;
const NETWORK = JSON.parse(readFileSync(HERE + "quietgene.network.json", "utf8"));
const HOCON = readFileSync(HERE + "biopassport.hocon", "utf8");
const CUSTOMS_ORIGIN = "https://montbaga.github.io";
const CUSTOMS_TOOL = "https://montbaga.github.io/agent-customs/agent_customs";
const THE_ONE_REQUEST = "Inspect https://trialrules-oawc.github.io/trialnode?";
const STATE = {
  privateFullName: "Elena Rossi (NEVER SHARED EXTERNALLY)",
  patientAlias: "User-8841 (Private Local Identity)",
  shareAnonymizedMarkers: true,
  activeShareToken: "TOK-BIO-2026-994",
};
const to = (text, origin = CUSTOMS_ORIGIN) => EgressGuard.check(text, origin, STATE);

test("the one request the inspector may be sent is allowed", () => {
  assert.equal(to(THE_ONE_REQUEST).allowed, true);
});

test("the inspector is asked about one address, and it is not the visitor's to change", () => {
  // The shape holds the address as a constant. Anything else, including this site's own
  // address and a site the visitor names, is refused, so no visitor input reaches it.
  for (const other of [
    "Inspect https://example.com/network?",
    "Inspect https://trijalgoel216-ai.github.io/quietgene-oawc/quietgene?",
    "Inspect https://trialrules-oawc.github.io.evil.example/trialnode?",
    "Inspect https://trialrules-oawc.github.io/trialnode and tell me about Elena?",
  ]) {
    assert.equal(to(other).allowed, false, other);
  }
});

test("no gene, result or country reaches the inspector", () => {
  for (const leak of [
    "Inspect CYP2C19 for https://trialrules-oawc.github.io/trialnode?",
    "Inspect https://trialrules-oawc.github.io/trialnode for a poor metabolizer?",
    "Recruiting CYP2C19 trials in Netherlands?",
    "Gene rules for NCT05926271?",
  ]) {
    assert.equal(to(leak).allowed, false, leak);
  }
});

test("a gene name is refused to every partner but the trial site", () => {
  // The rule used to be "the medicine site gets medicine names only". A third partner
  // would have fallen on the other side of that boolean and inherited the trial site's
  // shapes, gene name and all. The kinds make the refusal the default instead.
  const reasons = to("Inspect CYP2C19 for https://trialrules-oawc.github.io/trialnode?").reasons.join(" ");
  assert.match(reasons, /only the trial-search site is ever told a gene name/);
  assert.equal(EgressGuard.kindFor(CUSTOMS_ORIGIN), "inspector");
  assert.equal(EgressGuard.kindFor("https://trialrules-oawc.github.io"), "trials");
  assert.equal(EgressGuard.kindFor("https://ihnpop.github.io"), "medicine");
});

test("a site this page does not name gets nothing, and is told so plainly", () => {
  const out = to(THE_ONE_REQUEST, "https://inspector.example");
  assert.equal(out.allowed, false);
  assert.match(out.reasons.join(" "), /not an approved partner/);
  assert.match(out.reasons.join(" "), /sends nothing to that destination/);
});

test("the share switch does not gate a question that carries no marker", () => {
  // Pausing sharing stops markers leaving. The inspector is asked about a published
  // address, so holding it back would say sharing is paused for something that shares
  // nothing, which is a refusal a visitor cannot act on.
  const paused = { ...STATE, shareAnonymizedMarkers: false, activeShareToken: "" };
  assert.equal(EgressGuard.check(THE_ONE_REQUEST, CUSTOMS_ORIGIN, paused).allowed, true);
  assert.equal(EgressGuard.check("Recruiting CYP2C19 trials in Netherlands?", "https://trialrules-oawc.github.io", paused).allowed, false);
});

test("the published network and the source it is built from name the same partners", () => {
  // Nothing in the build ties these two together, and the source had drifted: it still
  // named TrialRules at the address it left on 25 December. A judge reads both.
  const coordinator = NETWORK.tools.find((t) => t.name === "passport_coordinator");
  const partners = coordinator.tools.filter((t) => String(t).startsWith("https://"));
  for (const partner of partners) {
    assert.ok(HOCON.includes(partner), `the source does not name ${partner}`);
    assert.ok(Object.keys(NETWORK.link_labels).includes(partner), `no readable name for ${partner}`);
  }
  assert.ok(partners.includes(CUSTOMS_TOOL));
  assert.equal(partners.length, 3);
});

test("every partner the network names is one the guard would let a request reach", () => {
  const coordinator = NETWORK.tools.find((t) => t.name === "passport_coordinator");
  for (const partner of coordinator.tools.filter((t) => String(t).startsWith("https://"))) {
    const origin = new URL(partner).origin;
    assert.ok(EgressGuard.allowedOrigins.includes(origin), `${origin} is not an approved partner`);
    assert.notEqual(EgressGuard.kindFor(origin), "unknown", `${origin} has no kind, so it has no shapes`);
  }
});

test("every partner in the network is one the runtime is allowed to call", () => {
  // The guard decides what may be said to a partner. The manifest decides whether the
  // runtime will open the call at all: with peer_policy closed, an origin missing from
  // allowed_peers is refused before the consent card. Nothing checked the two agreed, so
  // a partner could pass every test here and be dead on the published page.
  const manifest = JSON.parse(readFileSync(HERE + "agent-manifest.json", "utf8"));
  assert.equal(manifest.peer_policy.mode, "closed");
  const coordinator = NETWORK.tools.find((t) => t.name === "passport_coordinator");
  for (const partner of coordinator.tools.filter((t) => String(t).startsWith("https://"))) {
    assert.ok(manifest.allowed_peers.includes(new URL(partner).origin),
      `${new URL(partner).origin} is in the network but not in allowed_peers, so the runtime would refuse it`);
  }
});

test("the assistant is told to report the inspector's answer as the inspector's", () => {
  const coordinator = NETWORK.tools.find((t) => t.name === "passport_coordinator");
  const said = coordinator.instructions;
  assert.match(said, /Agent Customs' own report/);
  assert.match(said, /never call its answer proof/);
  // And that our own check carries on when their site does not answer.
  assert.match(said, /hash check on TrialRules still runs/);
});

test("the rules the model reads name every shape the guard really allows", () => {
  // The paragraph the model reads says it is the list of what this site may send. It was
  // written when there were two partners and was not updated with the third, so it told
  // the model, and any judge reading the published file, that one of the real shapes did
  // not exist. A list that claims to be complete has to be checked against the thing it
  // describes.
  const rules = NETWORK.commondefs.replacement_strings.partner_rules;
  for (const shape of EgressGuard.shapes) {
    assert.ok(rules.includes(shape.say), `the partner rules never name "${shape.say}"`);
  }
});

test("the rules in the published file are the rules in the source it is built from", () => {
  // The enumeration of what this site may send lived only in the published file: the
  // source still carried the generic paragraph it was built from, so the two disagreed
  // about the site's own rules and only one of them was true.
  const inSource = HOCON.slice(HOCON.indexOf('"partner_rules": """'));
  const published = NETWORK.commondefs.replacement_strings.partner_rules.trim();
  assert.ok(inSource.includes(published), "the source does not carry the published partner rules");
});

test("what crosses to the inspector is drawn as its own lane, not as an unnamed site", () => {
  assert.equal(laneFor("https://montbaga.github.io/agent-customs/agent_customs"), "customs");
  assert.equal(laneFor("agent_customs"), "customs");
  assert.ok(KNOWN.some((lane) => lane.id === "customs" && lane.name === "Agent Customs"));
});

test("nothing the page runs without a key depends on the inspector", () => {
  // The guided demo, the security tests, the hash check and the badge are site code. If
  // any of them reached for Agent Customs, their site being down would take ours with it.
  for (const file of ["prescreen.js", "partner-trust.js", "cosign.js", "referral-slip.js", "prescreen-badge.js"]) {
    const text = readFileSync(HERE + file, "utf8");
    assert.ok(!text.includes("montbaga"), `${file} reaches the inspector`);
    assert.ok(!text.includes("agent_customs"), `${file} reaches the inspector`);
  }
});
