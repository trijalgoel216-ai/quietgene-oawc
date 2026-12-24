// Every text and control colour pair the page uses, against WCAG 2.1 AA:
// 4.5:1 for text, 3:1 for a control's own graphic. Run: node tests/contrast.mjs
// It exits 1 if any pair falls below, so a colour change cannot quietly break it.
const hex = (h) => { h = h.replace('#',''); if (h.length===3) h = [...h].map(c=>c+c).join(''); return [0,2,4].map(i=>parseInt(h.slice(i,i+2),16)/255); };
const lum = (h) => { const [r,g,b] = hex(h).map(c => c <= 0.03928 ? c/12.92 : ((c+0.055)/1.055)**2.4); return 0.2126*r + 0.7152*g + 0.0722*b; };
const ratio = (a,b) => { const [x,y] = [lum(a), lum(b)].sort((p,q)=>q-p); return (x+0.05)/(y+0.05); };
const pairs = [
  ["body text", "#0f172a", "#f8fafc", 4.5],
  ["card text", "#0f172a", "#ffffff", 4.5],
  ["muted text (12px+)", "#475569", "#f8fafc", 4.5],
  ["lead paragraph", "#475569", "#ffffff", 4.5],
  ["marker gene name", "#1e3a8a", "#f8fafc", 4.5],
  ["cpic tag", "#0369a1", "#e0f2fe", 4.5],
  ["primary button", "#ffffff", "#1d4ed8", 4.5],
  ["secondary button", "#ffffff", "#0f766e", 4.5],
  ["reset button", "#334155", "#e2e8f0", 4.5],
  ["green status", "#15803d", "#dcfce7", 4.5],
  ["amber status", "#b45309", "#fef3c7", 4.5],
  ["red status", "#b91c1c", "#fee2e2", 4.5],
  ["blocked wire text", "#991b1b", "#fef2f2", 4.5],
  ["feedback bar", "#1d4ed8", "#eff6ff", 4.5],
  ["remove x button", "#64748b", "#f8fafc", 3],
  ["remove x button on a new card", "#64748b", "#eff6ff", 3],
  ["security test table header", "#475569", "#ffffff", 4.5],
  ["focus ring", "#1d4ed8", "#f8fafc", 3],
  ["boundary map, this browser", "#0f172a", "#f0f9ff", 4.5],
  ["boundary map, what the box holds", "#475569", "#f0f9ff", 4.5],
  ["boundary map, a site contacted", "#0f172a", "#f0fdfa", 4.5],
  ["boundary map, what that site is", "#475569", "#f0fdfa", 4.5],
  ["boundary map, a site not yet contacted", "#0f172a", "#f8fafc", 4.5],
  ["boundary map, the request on the wire", "#0f766e", "#ffffff", 4.5],
  ["boundary map, a live arrow", "#0f766e", "#ffffff", 3],
  ["boundary map, a dormant arrow", "#64748b", "#ffffff", 3],
  ["reuse badge, heading", "#0f172a", "#f8fafc", 4.5],
  ["reuse badge, what leaves", "#475569", "#f8fafc", 4.5],
  ["reuse badge, a reason", "#334155", "#f8fafc", 4.5],
  ["reuse badge, rules met", "#15803d", "#f8fafc", 4.5],
  ["reuse badge, rules not met", "#b91c1c", "#f8fafc", 4.5],
  ["reuse badge, cannot tell", "#92400e", "#f8fafc", 4.5],
  ["reuse badge, error", "#b91c1c", "#f8fafc", 4.5],
  ["reuse badge, button label", "#ffffff", "#1d4ed8", 4.5],
  ["reuse snippet, code on dark", "#e2e8f0", "#0f172a", 4.5],
  ["reuse badge, a bar it cannot answer", "#334155", "#f8fafc", 4.5],
  ["trial list, a genetic test or unclear kind", "#475569", "#ffffff", 4.5],
  ["counter number, plain", "#0f172a", "#f8fafc", 4.5],
  ["counter number, nothing has left", "#15803d", "#f8fafc", 4.5],
  ["counter number, something has left", "#b91c1c", "#f8fafc", 4.5],
  ["counter label", "#334155", "#f8fafc", 4.5],
  ["counter note", "#475569", "#f8fafc", 4.5],
  ["section links at the top", "#334155", "#ffffff", 4.5],
  ["section link, hovered", "#1d4ed8", "#ffffff", 4.5],
  ["try to break it, on its amber panel", "#334155", "#fef3c7", 4.5],
  ["try to break it, the note beside the button", "#475569", "#fef3c7", 4.5],
  ["what the pre-screen did for you", "#14532d", "#f0fdf4", 4.5],
  ["reuse badge, link to the study's criteria", "#1d4ed8", "#f8fafc", 4.5],
];
let failures = 0;
for (const [name, fg, bg, need] of pairs) {
  const r = ratio(fg, bg);
  if (r < need) failures += 1;
  console.log(`${r >= need ? "pass" : "FAIL"}  ${r.toFixed(2)}:1 (needs ${need}:1)  ${name}`);
}
console.log(failures ? `\n${failures} pair(s) below the AA minimum.` : `\nAll ${pairs.length} pairs meet WCAG 2.1 AA.`);
process.exitCode = failures ? 1 : 0;
