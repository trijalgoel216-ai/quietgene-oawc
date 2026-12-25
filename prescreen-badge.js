// A one-line way for any site to put this pre-screen on its own pages.
//
//   <div data-prescreen-nct="NCT07627971"></div>
//   <script type="module"
//     src="https://trijalgoel216-ai.github.io/quietgene-oawc/prescreen-badge.js"></script>
//
// The visitor answers about their own genetic report inside the badge. The comparison
// runs in their browser and the answer is never sent anywhere, by this code or by the
// page it sits on: there is no network call in the comparison path at all.
//
// Two ways to give it a study, with different privacy:
//   data-prescreen-code  the study's rules already in hand (a prescreenCode string).
//                        Nothing leaves the browser, not even the study's ID.
//   data-prescreen-nct   the study's public ID. The badge asks ClinicalTrials.gov for
//                        that study, so ClinicalTrials.gov learns which study is being
//                        read, as it would from anyone opening the study's page. The
//                        visitor's own result still goes nowhere.
// The badge says which of the two it is using, in the visitor's own words, every time.
import { readStudy, prescreenCode, comparePrescreen, parsePrescreenCode, REPORT_ANSWERS } from "./prescreen.js?v=24";

const REGISTRY = "https://clinicaltrials.gov/api/v2/studies";

/** Escape text before it goes near innerHTML. The host page is not ours to trust. */
export function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

/**
 * What a badge will do before it does it, so the sentence shown is never guesswork.
 *
 * :param el: The element carrying the data attributes.
 * :return: {source, value, leaves} or null when the element names no study.
 */
export function plan(el) {
  const code = el.getAttribute("data-prescreen-code");
  if (code && parsePrescreenCode(code)) {
    return { source: "code", value: code, leaves: "Nothing leaves this browser: the study's rules are already on this page." };
  }
  const nct = el.getAttribute("data-prescreen-nct");
  if (nct && /^NCT\d{8}$/.test(nct.trim())) {
    return {
      source: "registry",
      value: nct.trim(),
      leaves: `Reading ${nct.trim()} from ClinicalTrials.gov tells it which study this page is showing, the same as opening the study's own page. Your answers below are not part of that request and are not sent anywhere. The page around this check can see what you choose, as it could see anything else you type on it.`,
    };
  }
  return null;
}

/** Fetch one study and turn it into a prescreenCode. */
export async function codeFromRegistry(nctId, fetchImpl = fetch) {
  const response = await fetchImpl(`${REGISTRY}/${encodeURIComponent(nctId)}?format=json`);
  if (!response.ok) throw new Error(`ClinicalTrials.gov answered ${response.status}`);
  const study = readStudy(await response.json());
  return { code: prescreenCode(study.nctId, study.geneticRules, study.therapyNotes || []), study };
}

/** The questions a code needs answered, one per gene it names. */
export function questionsFor(code) {
  const parsed = parsePrescreenCode(code);
  if (!parsed) return [];
  return parsed.rules.map((rule) => ({
    gene: rule.gene,
    kind: rule.in.length || rule.ex.length ? "phenotype" : "report",
  }));
}

const PHENOTYPES = ["Poor Metabolizer", "Intermediate Metabolizer", "Normal Metabolizer", "Rapid Metabolizer", "Ultrarapid Metabolizer"];

/** Build the markers comparePrescreen expects from what the visitor picked. */
export function markersFrom(questions, answers) {
  return questions.map((q, i) => {
    const picked = answers[i];
    if (!picked) return null;
    return q.kind === "phenotype"
      ? { gene: q.gene, phenotype: picked, genotype: "" }
      : { gene: q.gene, report: picked, phenotype: "" };
  }).filter(Boolean);
}

const VERDICT_WORDS = {
  gene_rules_met: "Your answers fit this study's gene rules.",
  gene_rules_not_met: "Your answers do not fit this study's gene rules.",
  cannot_tell: "This study has a gene rule your answers cannot settle.",
  no_gene_rule: "This study names no gene rule to check.",
};

/** The badge's markup for a given state. Pure, so it can be tested without a browser. */
export function badgeHtml({ heading, leaves, questions = [], result = null, error = null }) {
  if (error) return `<p class="pb-err">${esc(error)}</p>`;
  const fields = questions.map((q, i) => {
    const options = q.kind === "phenotype"
      ? PHENOTYPES.map((p) => `<option value="${esc(p)}">${esc(p)}</option>`).join("")
      : Object.entries(REPORT_ANSWERS).map(([k, v]) => `<option value="${esc(k)}">${esc(v)}</option>`).join("");
    return `<label class="pb-q"><span>${esc(q.gene)}</span><select data-q="${i}"><option value="">Not answered</option>${options}</select></label>`;
  }).join("");
  const bars = (result?.barsToAsk || []).map((b) => `<li>${esc(b.bar)}: ${esc(b.means)}</li>`).join("");
  const verdict = result
    ? `<p class="pb-verdict pb-${esc(result.verdict)}">${esc(VERDICT_WORDS[result.verdict] || result.verdict)}</p>` +
      (result.summary ? `<p class="pb-why">${esc(result.summary)}</p>` : "") +
      (result.genes || []).map((g) => `<p class="pb-why">${esc(g.says)}</p>`).join("") +
      // A bar decides entry before any gene result does, and nothing here can answer one.
      // Leaving them out would turn "fits the gene rule" into a verdict it is not.
      (bars ? `<p class="pb-why"><b>This study also sets a bar this check cannot answer:</b></p><ul class="pb-bars">${bars}</ul>` : "") +
      (result.stillToCheck ? `<p class="pb-note">${esc(result.stillToCheck)}</p>` : "") +
      (result.eligibilityUrl ? `<p class="pb-note"><a href="${esc(result.eligibilityUrl)}" target="_blank" rel="noopener">The study's own criteria</a></p>` : "") +
      `<p class="pb-note">Checked in this browser. This check sends nothing. The page around it can see what you choose.</p>`
    : "";
  return `<p class="pb-head">${esc(heading)}</p>${fields}<p><button type="button" data-pb-run>Check in my browser</button></p><p class="pb-note">${esc(leaves)}</p>${verdict}`;
}

/**
 * Turn one element into a working badge.
 *
 * :param el: The element with the data attributes.
 * :param fetchImpl: Swappable for tests; only used for data-prescreen-nct.
 */
export async function mountBadge(el, fetchImpl = fetch) {
  const intent = plan(el);
  el.classList.add("prescreen-badge");
  if (!intent) {
    el.innerHTML = badgeHtml({ error: "This badge needs data-prescreen-nct=\"NCT…\" or a prescreenCode in data-prescreen-code." });
    return null;
  }
  let code = intent.value;
  const named = parsePrescreenCode(intent.value);
  // Name the study. On someone else's page the visitor has no other way to tell which
  // study this badge is about.
  let heading = `Does ${named?.nctId || intent.value}'s gene rule fit you?`;
  if (intent.source === "registry") {
    el.innerHTML = `<p class="pb-head">Reading ${esc(intent.value)} from ClinicalTrials.gov…</p>`;
    try {
      const got = await codeFromRegistry(intent.value, fetchImpl);
      code = got.code;
      heading = got.study.title ? `Does ${got.study.nctId} fit you? ${got.study.title}` : heading;
    } catch (err) {
      el.innerHTML = badgeHtml({ error: `Could not read ${intent.value} from ClinicalTrials.gov (${err.message}). Nothing about you was sent.` });
      return null;
    }
  }
  const questions = questionsFor(code);
  el.innerHTML = badgeHtml({ heading, leaves: intent.leaves, questions });
  el.querySelector("[data-pb-run]")?.addEventListener("click", () => {
    const answers = questions.map((_, i) => el.querySelector(`[data-q="${i}"]`)?.value || "");
    const result = comparePrescreen(code, markersFrom(questions, answers));
    el.innerHTML = badgeHtml({ heading, leaves: intent.leaves, questions, result });
    questions.forEach((_, i) => {
      const field = el.querySelector(`[data-q="${i}"]`);
      if (field) field.value = answers[i];
    });
    el.querySelector("[data-pb-run]")?.addEventListener("click", () => mountBadge(el, fetchImpl));
  });
  return code;
}

/** Mount every badge on the page. Runs by itself when the file is loaded in a browser. */
export function mountAll(doc = globalThis.document, fetchImpl = fetch) {
  if (!doc) return [];
  const nodes = [...doc.querySelectorAll("[data-prescreen-nct],[data-prescreen-code]")];
  nodes.forEach((el) => mountBadge(el, fetchImpl));
  return nodes;
}

if (typeof document !== "undefined" && !document.currentScript?.hasAttribute("data-no-auto")) {
  mountAll();
}
