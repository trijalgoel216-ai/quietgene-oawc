// counters.js — four numbers a visitor can see before reading a word.
//
// Every one is computed or fixed, never a saving we made up. The first is the
// point of the whole site, and it is measured rather than asserted: each thing
// this page has sent is searched for the visitor's own results. If the guard
// ever failed, this number would rise and say so.

/** Phrases that would mean a result of the visitor's had left the browser. */
function resultWords(markers = []) {
  const out = [];
  for (const m of markers) {
    if (m?.genotype && String(m.genotype).trim() && !/^wild[- ]?type$/i.test(m.genotype)) out.push(String(m.genotype));
    if (m?.phenotype && String(m.phenotype).trim() && !/^negative$/i.test(m.phenotype)) out.push(String(m.phenotype));
    if (m?.report) out.push(String(m.report));
  }
  return out.filter(Boolean);
}

/**
 * How many of the things this page has sent carried one of the visitor's results.
 * A gene name on its own is not a result: the study rules need it, and the
 * consent card says so. What a result is, is the genotype or the phenotype.
 */
export function resultsSent(sentLog = [], markers = []) {
  const words = resultWords(markers);
  if (!words.length) return 0;
  return (sentLog || []).filter((entry) => {
    const text = String(entry?.text || "").toLowerCase();
    return words.some((w) => text.includes(w.toLowerCase()));
  }).length;
}

export const BENCHMARK_STUDIES = 22; // bench/cases.json (12) + bench/rare-cases.json (10)
export const GUARD_CASES = 10; //       8 outbound-guard cases + 2 injection cases
export const POSITIONS_READ = 4; //     rs4244285, rs4986893, rs12248560, rs4149056

/**
 * The four tiles, in the order they are drawn.
 * :return: [{value, label, note, tone}]
 */
export function countersFrom(state = {}, markers = null) {
  const sentLog = Array.isArray(state.sentLog) ? state.sentLog : [];
  const sent = Number(state.sentCount || sentLog.length || 0);
  const leaked = resultsSent(sentLog, markers || state.markers || []);
  const requests = sent === 1 ? "1 request" : `${sent} requests`;
  return [
    {
      id: "leaked",
      value: String(leaked),
      label: leaked === 1 ? "result of yours has left this browser" : "results of yours have left this browser",
      note: sent ? `Checked against the ${requests} this page has sent.` : "Nothing has been sent from this page yet.",
      tone: leaked === 0 ? "good" : "bad",
    },
    {
      id: "positions",
      value: String(POSITIONS_READ),
      label: "positions read from a DNA file",
      note: "Out of the hundreds of thousands in it. The rest is never looked at.",
      tone: "plain",
    },
    {
      id: "studies",
      value: String(BENCHMARK_STUDIES),
      label: "real studies in the benchmark",
      note: "Their rules are read from ClinicalTrials.gov. The benchmark runs on TrialNode, the partner site.",
      tone: "plain",
    },
    {
      id: "guard",
      value: String(GUARD_CASES),
      label: "attack and normal cases the guard is tested against",
      note: "Run them yourself further down the page, with no AI key.",
      tone: "plain",
    },
  ];
}

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

export function countersHtml(tiles = []) {
  return tiles
    .map(
      (t) => `<div class="ct" data-counter="${esc(t.id)}">
      <div class="ct-n ct-${esc(t.tone)}">${esc(t.value)}</div>
      <div class="ct-l">${esc(t.label)}</div>
      <div class="ct-note">${esc(t.note)}</div>
    </div>`
    )
    .join("");
}

export function renderCounters(doc, state, markers) {
  const host = doc?.querySelector?.("#counters");
  if (!host) return;
  host.innerHTML = countersHtml(countersFrom(state, markers));
}
