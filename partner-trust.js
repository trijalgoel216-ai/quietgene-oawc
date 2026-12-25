// partner-trust.js — check the partner's published files before trusting its words.
//
// Fencing a partner's reply as data stops it giving the assistant orders, but it does
// not tell you whether the partner is still the site you checked. Its manifest says what
// its agents can do, and its network file holds the instructions it gives them. If either
// changes, everything downstream changes with it, quietly.
//
// So each of those files is pinned by SHA-256. Before a reply reaches the model, this
// browser fetches them, hashes what it got, and compares. A file that does not match is
// not called an attack: it means the published instructions are no longer the ones that
// were checked, and the honest thing is to stop and say which file moved.

/**
 * The files whose contents decide what TrialRules's agents are told to do, with the hash
 * each had when it was checked. Re-measure and re-pin on purpose when TrialRules changes.
 */
export const PINNED = [
  {
    url: "https://trialnode-agent.github.io/trialnode-oawc/agent-manifest.json",
    name: "agent-manifest.json",
    what: "what TrialRules says its agents can do",
    sha256: "62b7c10fcad532e06200eb24fd69d4d4cc7e12623debccf689c051ec7890e4b1",
  },
  {
    url: "https://trialnode-agent.github.io/trialnode-oawc/trialnode.network.json",
    name: "trialnode.network.json",
    what: "the instructions TrialRules gives its own agents",
    sha256: "225da0bf48495e2bcbb50849115e023ef6a4600b0e1ecff93918f6358e4d96fd",
  },
];

/**
 * Hash text the way the pin was made: SHA-256 of its UTF-8 bytes, as lower-case hex.
 *
 * :param text: The file's text, exactly as it was served.
 * :param subtle: A SubtleCrypto, so tests can pass Node's own.
 * :return: The hash as 64 hex characters.
 */
export async function sha256Hex(text, subtle) {
  const bytes = new TextEncoder().encode(String(text));
  const digest = await subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * Fetch each pinned file and compare what came back with the hash on record.
 *
 * :param fetchImpl: The fetch to use, so a test can serve its own bytes.
 * :param subtle: A SubtleCrypto.
 * :param pins: The files to check. Defaults to PINNED.
 * :return: { verdict, results } where each result says what happened to one file.
 */
export async function checkPinned(fetchImpl, subtle, pins = PINNED) {
  const results = [];
  for (const pin of pins) {
    try {
      const response = await fetchImpl(pin.url, { cache: "no-store" });
      if (!response.ok) {
        results.push({ ...pin, state: "unreachable", detail: `the site answered ${response.status}` });
        continue;
      }
      const text = await response.text();
      const actual = await sha256Hex(text, subtle);
      results.push({
        ...pin,
        actual,
        state: actual === pin.sha256 ? "same" : "changed",
        detail: actual === pin.sha256 ? "matches the file that was checked" : "does not match the file that was checked",
      });
    } catch (error) {
      results.push({ ...pin, state: "unreachable", detail: `could not be read (${error && error.message ? error.message : "no answer"})` });
    }
  }
  return { verdict: verdictOf(results), results };
}

/**
 * One word for the whole check. A changed file outranks an unreachable one, because a
 * file that moved is a thing we know, and an unreachable one is a thing we do not.
 *
 * :param results: Results from checkPinned().
 * :return: "trusted", "changed" or "unreachable".
 */
export function verdictOf(results = []) {
  if (!results.length) return "unreachable";
  if (results.some((r) => r.state === "changed")) return "changed";
  if (results.some((r) => r.state === "unreachable")) return "unreachable";
  return "trusted";
}

/**
 * What to tell the visitor, in plain words, for each verdict.
 *
 * :param verdict: From verdictOf().
 * :param results: The results it came from.
 * :return: One sentence.
 */
export function explain(verdict, results = []) {
  const moved = results.filter((r) => r.state === "changed").map((r) => r.name);
  const missing = results.filter((r) => r.state === "unreachable").map((r) => r.name);
  if (verdict === "trusted") {
    return "TrialRules is publishing the same files that were checked, so its replies are allowed through to the assistant.";
  }
  if (verdict === "changed") {
    const many = moved.length > 1;
    return `${moved.join(" and ")} ${many ? "are not the files" : "is not the file"} that ${many ? "were" : "was"} checked, so nothing from TrialRules reaches the assistant until someone looks at what changed. A change is not proof of an attack: the site may simply have been updated, and the hash on record then has to be made again on purpose.`;
  }
  return `${missing.join(" and ")} could not be read just now, so this browser cannot tell whether TrialRules has changed. It will not pass replies to the assistant on a maybe.`;
}

/**
 * Whether a partner's reply may reach the model.
 *
 * :param verdict: From verdictOf(), or "unchecked" before any check has run.
 * :return: True only when the files matched.
 */
export function mayReachModel(verdict) {
  return verdict === "trusted";
}
