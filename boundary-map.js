// boundary-map.js — draws what has actually crossed this browser's boundary.
//
// Every arrow here comes from a recorded event, never from a script of what should
// happen. App.recordSent() appends to the log once a request has really gone, and the
// vault read appends once the assistant has really read the markers. Before anything is
// sent, every lane is dormant and says so, which is the honest picture of a fresh visit.
//
// The same facts are written out underneath as a table, because a picture is no use to
// someone using a screen reader, and the table is the thing a judge can read aloud.

/** Lanes are drawn in this order, contacted or not, so the picture is stable. */
export const KNOWN = [
  { id: "trialnode", name: "TrialRules", what: "the partner trial-search site" },
  { id: "clinicaltrials", name: "ClinicalTrials.gov", what: "the public study registry" },
  { id: "rxguard", name: "RxGuard Commons", what: "another team's medicines site" },
  { id: "customs", name: "Agent Customs", what: "another team's inspector" },
  { id: "provider", name: "Your AI provider", what: "the model, under your account" },
];

/** What never leaves, by construction. Each line names the code that keeps it here. */
export const STAYS = [
  "Your raw DNA file: read in this browser, never stored or sent.",
  "Your name and alias: withheld from the model and from every partner site.",
  "Your sharing token's value: only whether a token is active ever leaves.",
];

/**
 * Work out which lane a recorded destination belongs to.
 *
 * :param destination: The destination string recordSent() was given.
 * :return: The lane id, or "other" when it is a site we do not name.
 */
export function laneFor(destination) {
  const d = String(destination || "").toLowerCase();
  // The partner is known by its host or by its network id, not by a word that happened to be
  // in an address it has since left.
  if (d.includes("trialrules") || d.includes("trialnode")) return "trialnode";
  if (d.includes("clinicaltrials")) return "clinicaltrials";
  if (d.includes("rxguard") || d.includes("ihnpop")) return "rxguard";
  if (d.includes("agent-customs") || d.includes("agent_customs") || d.includes("montbaga")) return "customs";
  if (d.includes("provider") || d.includes("model")) return "provider";
  return "other";
}

/**
 * Turn the recorded log into one lane per destination, in KNOWN order.
 *
 * :param log: Array of { at, destination, text } that really left.
 * :param keyConnected: True when an AI key is connected, so the model is hosted.
 * :return: Array of lanes with their events and a plain-words note.
 */
export function lanesFrom(log = [], keyConnected = false, prior = 0) {
  const events = Array.isArray(log) ? log : [];
  const lanes = KNOWN.map((lane) => {
    const mine = events.filter((e) => laneFor(e.destination) === lane.id);
    return { ...lane, events: mine, count: mine.length, last: mine.length ? mine[mine.length - 1] : null };
  });
  const others = events.filter((e) => laneFor(e.destination) === "other");
  if (others.length) {
    lanes.push({
      id: "other", name: others[others.length - 1].destination, what: "a site this page does not name",
      events: others, count: others.length, last: others[others.length - 1],
    });
  }
  return lanes.map((lane) => ({ ...lane, note: noteFor(lane, keyConnected, prior), wire: wireLabel(lane, keyConnected, prior) }));
}

/**
 * The few words that sit on the wire itself. The wire is short, so this is short: the
 * whole sentence is in the lane's note and the whole request is in the table.
 */
function wireLabel(lane, keyConnected, prior = 0) {
  if (lane.count) return short(lane.last.text, 26);
  if (lane.id === "provider") return keyConnected ? "key connected, not read yet" : "no key connected";
  return prior > 0 ? "not recorded here" : "nothing sent";
}

/** The one line under a lane's name, in plain words. */
function noteFor(lane, keyConnected, prior = 0) {
  if (lane.count) {
    const once = lane.count === 1 ? "1 request" : `${lane.count} requests`;
    return `${once} went, each one after you approved it`;
  }
  if (lane.id !== "provider" && prior > 0) {
    return "Nothing recorded here, though earlier requests went before this view existed";
  }
  if (lane.id === "provider") {
    return keyConnected
      ? "A key is connected, so the model reads your markers when you ask it something"
      : "No key connected, so no model has read anything";
  }
  return "Nothing sent yet";
}

/** Cut a long request to something a label can hold, without changing its start. */
function short(text, max = 72) {
  const t = String(text || "");
  return t.length > max ? `${t.slice(0, max - 1)}…` : t;
}

function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

/**
 * Draw the lanes as an SVG that scales to its box, so it works at phone width.
 *
 * :param lanes: Lanes from lanesFrom().
 * :return: SVG source. It is decorative: the table carries the same facts.
 */
/**
 * One sentence about where the picture stands now. The old wording said "with nothing
 * sent yet" whatever had been sent, which contradicted the counter at the top of the
 * page as soon as anything had.
 */
export function introLine(lanes = [], priorCount = 0) {
  const live = lanes.filter((l) => l.count).length;
  if (!live && !priorCount) return "Nothing has been sent from this page yet, so every line is dashed and says so.";
  if (!live && priorCount) return "Nothing has been sent since this picture was added, so every line is dashed. The requests that went before it are counted below.";
  return live === 1
    ? "One line below is solid, because something really was sent along it."
    : `${live} lines below are solid, because something really was sent along each.`;
}

export function mapSvg(lanes = []) {
  const rowH = 58;
  const top = 16;
  const height = top + lanes.length * rowH + 12;
  const rows = lanes.map((lane, i) => {
    const y = top + i * rowH + 20;
    const live = lane.count > 0;
    const stroke = live ? "#0f766e" : "#64748b";
    const dash = live ? "" : ' stroke-dasharray="4 4"';
    const label = esc(lane.wire);
    return `
    <line x1="150" y1="${y}" x2="300" y2="${y}" stroke="${stroke}" stroke-width="${live ? 2 : 1.5}"${dash} />
    <polygon points="300,${y - 4} 308,${y} 300,${y + 4}" fill="${stroke}" />
    <rect x="312" y="${y - 17}" width="172" height="34" rx="6" fill="${live ? "#f0fdfa" : "#f8fafc"}" stroke="${stroke}" stroke-width="1" />
    <text x="320" y="${y - 3}" class="bm-name">${esc(lane.name)}</text>
    <text x="320" y="${y + 11}" class="bm-note">${esc(short(lane.what, 30))}</text>
    <text x="155" y="${y - 6}" class="bm-wire">${label}</text>`;
  }).join("");
  return `<svg viewBox="0 0 496 ${height}" role="presentation" focusable="false" style="width:100%;height:auto;">
    <rect x="8" y="${top}" width="134" height="${lanes.length * rowH - 10}" rx="8" fill="#f0f9ff" stroke="#0369a1" stroke-width="1.5" />
    <text x="20" y="${top + 24}" class="bm-name">This browser</text>
    <text x="20" y="${top + 40}" class="bm-note">your markers,</text>
    <text x="20" y="${top + 54}" class="bm-note">name, token, file</text>
    ${rows}
  </svg>`;
}

/**
 * The same facts as a table, for screen readers and for anyone who wants the exact text.
 *
 * :param lanes: Lanes from lanesFrom().
 * :return: HTML for a table that stands on its own.
 */
export function mapTable(lanes = [], priorCount = 0) {
  const rows = lanes.map((lane) => {
    const text = lane.count
      ? `<code>${esc(lane.last.text)}</code>`
      : `<span class="bm-note">${esc(lane.note)}</span>`;
    return `<tr><th scope="row">${esc(lane.name)}</th><td>${lane.count}</td><td>${text}</td></tr>`;
  }).join("");
  return `<table class="bm-table">
    <caption>Everything this browser has sent, and to which site</caption>
    <thead><tr><th scope="col">Site</th><th scope="col">Requests</th><th scope="col">Most recent, exactly as sent</th></tr></thead>
    <tbody>${rows}</tbody>
  </table>
  ${priorCount > 0 ? `<p class="bm-note" style="margin:8px 0 0;">${priorCount} earlier request${priorCount === 1 ? "" : "s"} went before this view existed, so ${priorCount === 1 ? "it is" : "they are"} counted in the guard log below rather than itemised here.</p>` : ""}
  <p class="bm-note" style="margin:8px 0 0;">What stayed here: ${STAYS.map((s) => esc(s)).join(" ")}</p>`;
}

/**
 * Write the picture and its table into the page.
 *
 * :param doc: The document to write into.
 * :param log: The recorded outbound events.
 * :param keyConnected: True when an AI key is connected.
 */
export function renderBoundaryMap(doc, log, keyConnected, sentCount = 0) {
  if (!doc) return;
  const picture = doc.querySelector("#boundary-map");
  const table = doc.querySelector("#boundary-table");
  if (!picture && !table) return;
  // A vault saved before this view existed has a count but no log. Say so under the
  // picture, where it is read, rather than let the lines and the guard log below them
  // disagree in front of a visitor.
  const prior = Math.max(0, Number(sentCount || 0) - (Array.isArray(log) ? log.length : 0));
  const lanes = lanesFrom(log, keyConnected, prior);
  const intro = doc.querySelector("#boundary-intro");
  if (intro) {
    intro.textContent =
      "The study's rules come to your data, so your data does not go to the study. This picture is drawn from what has really been sent on this device, not from a script of what should happen. " +
      introLine(lanes, prior);
  }
  if (picture) picture.innerHTML = mapSvg(lanes) + priorLine(prior);
  if (table) table.innerHTML = mapTable(lanes, prior);
}

/** The visible sentence about requests this view could not record. Empty when there are none. */
export function priorLine(prior = 0) {
  if (!prior) return "";
  const n = `${prior} earlier request${prior === 1 ? "" : "s"}`;
  return `<p class="bm-note" style="margin:6px 0 0;">${n} went from this browser before this view existed, so ${prior === 1 ? "it is" : "they are"} not on the lines above. The guard log further down still lists ${prior === 1 ? "it" : "them"}.</p>`;
}
