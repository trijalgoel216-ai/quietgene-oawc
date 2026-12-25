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
  return (sentLog || []).filter((entry) => carriesResult(entry, words)).length;
}

function carriesResult(entry, words) {
  const text = String(entry?.text || "").toLowerCase();
  return words.some((w) => text.includes(w.toLowerCase()));
}

/**
 * Whether a send went to the visitor's own AI provider.
 *
 * That send is consented and expected: the assistant cannot answer without reading the
 * markers, and the page says so. Counting it the same as a result reaching a trial site
 * would cry wolf, and showing it as nothing at all would be a false zero.
 */
function toOwnProvider(entry) {
  return /ai provider/i.test(String(entry?.destination || ""));
}

/**
 * What the big first number says, in three states.
 * :return: {value, label, note, tone}
 */
function firstTile(sentLog, markers, keyConnected, sentCount = 0) {
  const words = resultWords(markers);
  const carrying = words.length ? sentLog.filter((e) => carriesResult(e, words)) : [];
  const elsewhere = carrying.filter((e) => !toOwnProvider(e));
  const toProvider = carrying.filter(toOwnProvider);
  const sent = sentLog.length;
  const requests = sent === 1 ? "1 request" : `${sent} requests`;
  // A vault saved before this count existed has requests behind it with no text to
  // search. Claiming a zero that covers them would be the false reassurance this number
  // exists to avoid, so the unchecked ones are named.
  const prior = Math.max(0, Number(sentCount || 0) - sent);
  const older = prior ? ` ${prior} earlier ${prior === 1 ? "request" : "requests"} went before this count existed and cannot be checked.` : "";
  const checked = sent
    ? `Checked against the ${requests} this page has sent, the assistant's reads included.${older}`
    : prior
      ? `Nothing has been sent since this count was added.${older}`
      : "Nothing has been sent from this page yet.";
  const typed = keyConnected ? " What you type in the chat box goes to your AI provider in your own words, and is not counted here." : "";

  if (elsewhere.length) {
    return {
      id: "leaked",
      value: String(elsewhere.length),
      label: elsewhere.length === 1 ? "result of yours went somewhere it should not have" : "results of yours went somewhere they should not have",
      note: `${checked}${typed}`,
      tone: "bad",
    };
  }
  if (toProvider.length) {
    return {
      id: "leaked",
      value: String(toProvider.length),
      label: toProvider.length === 1 ? "time your own AI provider has read your results" : "times your own AI provider has read your results",
      note: `Under your own account, because you connected a key. Nothing has gone to a trial site.${typed}`,
      tone: "plain",
    };
  }
  return {
    id: "leaked",
    value: "0",
    label: "results of yours have left this browser",
    note: `${checked}${typed}`,
    tone: "good",
  };
}

export const BENCHMARK_STUDIES = 22; // bench/cases.json (12) + bench/rare-cases.json (10)
export const GUARD_CASES = 33; //       18 outbound-guard, 4 injection, 11 answer-screen cases
export const POSITIONS_READ = 4; //     rs4244285, rs4986893, rs12248560, rs4149056

/**
 * The four tiles, in the order they are drawn.
 * :return: [{value, label, note, tone}]
 */
export function countersFrom(state = {}, markers = null, keyConnected = false) {
  const sentLog = Array.isArray(state.sentLog) ? state.sentLog : [];
  const mk = markers || state.markers || [];
  return [
    firstTile(sentLog, mk, keyConnected, state.sentCount),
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
      note: "Their rules are read from ClinicalTrials.gov. The benchmark runs on TrialRules, the partner site.",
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

export function renderCounters(doc, state, markers, keyConnected = false) {
  const host = doc?.querySelector?.("#counters");
  if (!host) return;
  host.innerHTML = countersHtml(countersFrom(state, markers, keyConnected));
}

/**
 * What the pre-screen has actually read for this visitor, in one sentence.
 *
 * Only what the tool can show: how many studies' own gene rules were read here, and what
 * those rules say about this visitor's result. No hours, money or journeys saved, because
 * nothing on this page can know any of those. Counted from pre-screens run against the
 * visitor's own result, never from the guided demo's example report. With nothing
 * pre-screened there is no sentence at all.
 *
 * :param tally: {total, ruledOut, fits, noRule, cannotTell}
 * :return: the sentence, or "" when there is nothing true to say.
 */
export function impactLine(tally) {
  const total = Number(tally?.total || 0);
  if (!total) return "";
  const ruledOut = Number(tally?.ruledOut || 0);
  const fits = Number(tally?.fits || 0);
  // A study that writes no gene rule at all is not a study asking for something this
  // passport does not hold: it asked nothing. Counting the two together told a visitor
  // their passport fell short when the study had simply stayed silent.
  const noRule = Number(tally?.noRule || 0);
  const open = total - ruledOut - fits - noRule;
  const studies = total === 1 ? "1 study" : `${total} studies`;
  if (noRule === total) {
    const none = total === 1 ? "The one study read here states no gene rule at all" : `All ${total} studies read here state no gene rule at all`;
    return `${none}, so your result neither includes nor excludes you. The study team still decides who joins.`;
  }
  const head = `Read in this browser against your own result: the gene rules of ${studies}, written by the studies themselves.`;
  const parts = [];
  if (ruledOut) parts.push(`your result does not fit ${ruledOut === total ? (total === 1 ? "it" : "any of them") : ruledOut}`);
  if (fits) parts.push(`it fits ${fits === total ? (total === 1 ? "it" : "all of them") : fits}`);
  if (noRule) parts.push(`${noRule === total ? (total === 1 ? "it states" : "they state") : `${noRule} state${noRule === 1 ? "s" : ""}`} no gene rule at all, so your result neither includes nor excludes you`);
  if (open) parts.push(`${open === total ? (total === 1 ? "it asks" : "they ask") : `${open} ask${open === 1 ? "s" : ""}`} for something this passport does not hold`);
  const list = parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}` : parts[0];
  return `${head} By them, ${list}. The study team still decides who joins.`;
}

export function renderImpact(doc, tally) {
  const host = doc?.querySelector?.("#impact-line");
  if (!host) return;
  const text = impactLine(tally);
  host.textContent = text;
  host.hidden = !text;
}
