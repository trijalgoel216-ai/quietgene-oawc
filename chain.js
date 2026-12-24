// A tamper-evident log for what this page did.
//
// The signed receipt already proves the file was not edited after it was signed. It does
// not prove the log inside it was not trimmed before signing, and the page keeps only the
// most recent entries anyway (8 guard decisions, 4 audit lines), so a receipt that called
// its contents an audit trail was claiming more than it held.
//
// So each entry carries its own hash over the entry before it. Remove one, reorder two or
// change a word, and the chain no longer joins up, and the page says where it broke. The
// receipt carries the head of the chain and how many entries there have ever been, so a
// reader can see that the kept entries are consecutive and how many fell out of the window.
//
// What this does NOT prove: a chain built in this browser cannot show someone who distrusts
// this browser that the log is complete, because whoever controls the browser could build a
// different chain from the start. It proves nothing was changed after it was written. Saying
// more than that would be the kind of claim this project exists to avoid.

/** SHA-256 of a string, as lower-case hex. */
export async function sha256Hex(text, subtle) {
  const bytes = new TextEncoder().encode(String(text));
  const digest = await subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** The exact string an entry's hash is taken over. Order and separator are fixed. */
export function entryMaterial(entry) {
  return `${entry.seq}\u001f${entry.at}\u001f${entry.text}\u001f${entry.prev}`;
}

/**
 * Add one line to a chained log.
 *
 * :param log: {entries: [...], head: string, total: number}, or undefined to start one.
 * :param text: What happened, in the page's own words.
 * :param subtle: crypto.subtle.
 * :param keep: How many entries to hold in the window.
 * :param at: The time string, passed in so tests are not at the mercy of the clock.
 * :return: A new log object. The old one is not changed.
 */
export async function appendEntry(log, text, subtle, keep = 8, at = new Date().toLocaleTimeString()) {
  const base = normalize(log);
  const entry = { seq: base.total + 1, at, text: String(text), prev: base.head };
  entry.hash = await sha256Hex(entryMaterial(entry), subtle);
  const entries = [entry, ...base.entries].slice(0, keep);
  return { entries, head: entry.hash, total: entry.seq };
}

/** Accept an old saved log (plain strings) or a new one, and return the new shape. */
export function normalize(log) {
  if (!log) return { entries: [], head: "", total: 0 };
  if (Array.isArray(log)) {
    // A vault saved before the chain existed. Its lines are kept and shown, but they
    // were never chained, so they are not counted as links.
    return { entries: log.map((text) => ({ text: String(text), unchained: true })), head: "", total: 0 };
  }
  return { entries: log.entries || [], head: log.head || "", total: log.total || 0 };
}

/** The text of each entry, newest first, for drawing the log. */
export function lines(log) {
  return normalize(log).entries.map((e) => (e.unchained ? e.text : `[${e.at}] ${e.text}`));
}

/**
 * Check that the kept entries still join up.
 *
 * :return: {ok, checked, reason, brokenAt} — brokenAt is the seq of the first entry whose
 *     hash does not match, or whose prev does not match the entry before it.
 */
export async function verifyChain(log, subtle) {
  const { entries, head, total } = normalize(log);
  const linked = entries.filter((e) => !e.unchained);
  const legacy = entries.length - linked.length;
  // Lines from a vault saved before the chain existed are shown in the log but were never
  // hashed. Filtering them out quietly would make the check look like it covered them.
  const legacyNote = legacy
    ? ` ${legacy} older ${legacy === 1 ? "line was" : "lines were"} written before this page chained its log, so ${legacy === 1 ? "it is" : "they are"} shown but cannot be checked.`
    : "";
  if (!linked.length) {
    return { ok: true, checked: 0, legacy, reason: `Nothing chained has been written to this log yet.${legacyNote}` };
  }
  // entries are newest first, so walk them oldest first.
  const oldestFirst = [...linked].reverse();
  for (let i = 0; i < oldestFirst.length; i += 1) {
    const entry = oldestFirst[i];
    const expected = await sha256Hex(entryMaterial(entry), subtle);
    if (expected !== entry.hash) {
      return { ok: false, checked: i, brokenAt: entry.seq, reason: `Entry ${entry.seq} is not the entry that was hashed: its words or its time changed after it was written.` };
    }
    const next = oldestFirst[i + 1];
    if (next && next.prev !== entry.hash) {
      return { ok: false, checked: i + 1, brokenAt: next.seq, reason: `Entry ${next.seq} does not follow entry ${entry.seq}: an entry between them was removed, or they were reordered.` };
    }
  }
  if (head !== linked[0].hash) {
    return { ok: false, checked: linked.length, brokenAt: linked[0].seq, reason: "The newest entry is not the head of the chain, so an entry was removed from the end." };
  }
  const dropped = total - linked.length;
  const many = linked.length !== 1;
  const kept = many
    ? `All ${linked.length} chained entries are consecutive and unchanged`
    : "The one chained entry is unchanged";
  return {
    ok: true,
    checked: linked.length,
    dropped,
    legacy,
    reason: dropped > 0
      ? `${kept}. ${dropped} older ${dropped === 1 ? "entry has" : "entries have"} fallen out of the window this page keeps, and cannot be checked from here.${legacyNote}`
      : `${kept}, and none has fallen out of the window.${legacyNote}`,
  };
}

/** What the receipt carries about the log, beside the entries themselves. */
export function receiptChain(log) {
  const { head, total, entries } = normalize(log);
  const linked = entries.filter((e) => !e.unchained);
  return {
    chainHead: head || "(nothing written yet)",
    entriesEverWritten: total,
    entriesInThisReceipt: linked.length,
    note: "Each entry is hashed over the one before it, so a removed or reordered entry breaks the chain. This page keeps only the most recent entries, so older ones are counted but not carried. A chain made in a browser proves nothing was changed after it was written; it cannot prove to someone who distrusts that browser that the log is complete.",
  };
}
