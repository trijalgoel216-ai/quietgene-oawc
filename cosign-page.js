// The second person's page.
//
// Whoever opens this has never seen this site, is not the one with the gene result, and
// is being asked to approve something about someone else. So the page says four short
// lines about what is being sent, one about why they are the one being asked, one about
// what approving actually does, and then gives them two buttons. Nothing more.
//
// The request arrives in the part of the address after the #, which no browser sends to a
// server. It is read here and nowhere else.
import { approve, verifyCoSigned, fromFragment, toFragment, pack, summaryLines, approvalsNeeded, sameKey, PROVES, DOES_NOT_PROVE } from "./cosign.js?v=32";
import { keyPair, publicJwk } from "./browser-key.js?v=32";

const escapeHtml = (text) => String(text).replace(/[&<>"']/g, (c) => (
  { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const el = (id) => document.getElementById(id);

/**
 * What the heading says, per panel.
 *
 * It used to say one thing for all six. A walk of the published site opened the link in
 * the browser that had signed first and read "Someone is asking you to approve this with
 * them. You are the second", directly above a panel saying this browser made the first
 * approval. A page that contradicts itself in two lines is not one anyone should trust
 * with a gene result, so the heading now belongs to the panel.
 */
const HEADINGS = {
  "same-browser": {
    title: "This is your own slip, opened on your own phone",
    standfirst: "Nothing is wrong. This browser signed first, and the second approval has to come from somebody else's.",
  },
  "no-link": {
    title: "This page needs a link to work on",
    standfirst: "It reads a request out of the address it was opened with, and this address carries none.",
  },
  "bad-link": {
    title: "This link does not check out",
    standfirst: "Nothing here was approved, and nothing was sent.",
  },
  declined: {
    title: "Nothing was approved",
    standfirst: "You said no, and nothing left this browser.",
  },
};

/** Draw one panel and hide the others, so only one thing is ever on screen. */
function show(which) {
  for (const name of ["no-link", "bad-link", "same-browser", "ready", "approved", "declined"]) {
    const panel = el(`panel-${name}`);
    if (panel) panel.hidden = name !== which;
  }
  // The heading follows the panel, so the top of the page can never say the opposite of
  // the words under it. The two panels addressed to the second person keep the original.
  const head = HEADINGS[which];
  const title = el("page-title");
  const standfirst = el("page-standfirst");
  if (title) {
    title.textContent = head ? head.title : "Someone is asking you to approve this with them";
  }
  if (standfirst) {
    standfirst.textContent = head
      ? head.standfirst
      : "A gene result is partly yours too, so this request cannot be sent with one approval. You are the second.";
  }
}

function drawSummary(request) {
  const rows = summaryLines(request);
  // Two panels show the same four lines, so both are filled from the one place that
  // builds them. Every value came from another browser, so every value is escaped.
  const html = rows.map((row) => `<div class="row"><span class="label">${escapeHtml(row.label)}</span><span class="value">${escapeHtml(row.value)}</span></div>`).join("");
  for (const id of ["summary-ready", "summary-same"]) {
    const box = el(id);
    if (box) box.innerHTML = html;
  }
  return rows.length > 0;
}

/** The whole page's state for this visit. Nothing here is saved anywhere. */
const Page = { signed: null, mine: null };

async function start() {
  const fragment = (location.hash || "").replace(/^#/, "");
  if (!fragment) return show("no-link");

  try {
    Page.signed = fromFragment(fragment);
  } catch {
    return show("bad-link");
  }

  const request = Page.signed.request;
  const need = approvalsNeeded(request);
  const first = Page.signed.approvals.find((a) => a.role === "first") || Page.signed.approvals[0];

  // Make this browser's key before anything else, because whether it is the key that made
  // the first approval decides which panel the page shows.
  try {
    Page.mine = await publicJwk();
  } catch (error) {
    el("bad-link-why").textContent = `This browser cannot make a key to sign with: ${error.message}`;
    return show("bad-link");
  }

  if (first && sameKey(first.publicKey, Page.mine)) {
    // The visitor opened their own handoff link. The check further down would refuse the
    // result anyway, but it is kinder to say so here than to let them press and fail.
    drawSummary(request);
    return show("same-browser");
  }

  const checked = await verifyCoSigned(Page.signed, window.crypto.subtle, Page.mine);
  const firstApproval = checked.approvals.find((a) => a.role === "first") || checked.approvals[0];
  if (!firstApproval || !firstApproval.valid) {
    el("bad-link-why").textContent = firstApproval?.note
      || "The approval already in this link does not check out, so the request was changed after it was signed.";
    return show("bad-link");
  }

  if (!drawSummary(request)) {
    // Nothing to agree to is not something to press a button about.
    el("bad-link-why").textContent = "This link does not say what it wants to send, so there is nothing here you could agree to. Ask the person who sent it to make it again.";
    return show("bad-link");
  }
  el("why-you").textContent = need.needsTwo
    ? `${need.because} That is the only reason you are being asked.`
    : "This request says nothing about anyone but the person who sent it, so it does not need you. You can still approve it if they asked you to.";
  el("first-key").textContent = firstApproval.fingerprint;
  // The stored time is what gets signed; what a person reads is their own clock.
  const when = new Date(firstApproval.at);
  el("first-at").textContent = Number.isNaN(when.getTime()) ? "a time it does not state" : when.toLocaleString();
  el("proves").textContent = PROVES;
  el("does-not-prove").textContent = DOES_NOT_PROVE;
  show("ready");
}

async function onApprove() {
  el("approve-btn").disabled = true;
  el("decline-btn").disabled = true;
  try {
    const mine = await keyPair();
    const second = await approve(Page.signed.request, "second", mine, window.crypto.subtle);
    const both = pack(Page.signed.request, [...Page.signed.approvals, second]);
    const result = await verifyCoSigned(both, window.crypto.subtle, Page.mine);
    if (!result.ok) {
      el("bad-link-why").textContent = result.reason;
      return show("bad-link");
    }
    const back = new URL("index.html", location.href);
    back.hash = `cosigned=${toFragment(both)}`;
    el("return-link").href = back.href;
    el("return-text").value = back.href;
    el("your-key").textContent = second.keyFingerprint;
    show("approved");
  } catch (error) {
    el("bad-link-why").textContent = `This browser could not sign: ${error.message}`;
    show("bad-link");
  }
}

function onDecline() {
  // Nothing to undo and nothing to tell anyone: no approval was made, so the request
  // cannot go anywhere. Saying that plainly is the whole panel.
  Page.signed = null;
  show("declined");
}

function onCopy() {
  const field = el("return-text");
  field.select();
  navigator.clipboard?.writeText(field.value).then(
    () => { el("copy-btn").textContent = "Copied"; },
    () => { el("copy-btn").textContent = "Press and hold to copy"; },
  );
}

el("approve-btn")?.addEventListener("click", onApprove);
el("decline-btn")?.addEventListener("click", onDecline);
el("copy-btn")?.addEventListener("click", onCopy);
start();
