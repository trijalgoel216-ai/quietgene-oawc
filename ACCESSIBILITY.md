# Accessibility: what was checked, how, and what is still open

Checked on 20 December 2026 against WCAG 2.1 AA. Each row says how it was
checked, so you can tell a measured result from a read of the code.

## Checked by running something

| What | How | Result |
| --- | --- | --- |
| Colour contrast | `node tests/contrast.mjs` scores every text and control colour pair the page uses | 18 of 18 meet AA. It found one real failure: the card's "×" remove button was 2.45:1 against the card, below the 3:1 a control needs. It is now #64748b, 4.55:1. The script exits non-zero, so a colour change cannot quietly break this again. |
| Names and roles of every control | Read the browser's own accessibility tree for the published page | Every control is exposed with a name: each icon-only remove button as "Remove CYP2C19 marker" and so on, the country list as "Search trials in", the three marker fields as Gene, Genotype and Phenotype, both file inputs as "Load my raw DNA file" and "Verify a receipt". None is announced as a bare "button". The demo log is exposed as a log, the feedback bar and the DNA-file result as status. |
| Reflow | Loaded the published page in a 500px-wide window, again on 22 Dec after the genetic-report form was added | The layout collapses to one column, nothing is cut off, and no sideways scrolling. The breakpoints are 960px (two columns to one), 700px and 600px (the step boxes and the forms). |

## Checked by reading the page's code

| What | Where | Result |
| --- | --- | --- |
| Visible focus | `:focus-visible` and `label:focus-within` in `index.html` | A 3px #1d4ed8 ring, 6.41:1 against the page, on every control, including the two file inputs that sit inside their labels. |
| Every control reachable by keyboard | `index.html` | Every control is a real `button`, `input` or `select`. Nothing is a clickable `div`, and nothing sets a positive `tabindex`. |
| Changes announced | `role="status"`, `role="log"`, `aria-live` | The demo's steps, the feedback bar, the DNA-file result, the marker list, the trial list and the security-test table all announce their changes. |
| Colour is never the only signal | `script.js` | The security table prints PASS or FAIL as words; the guard prints PASSED or BLOCKED; the sharing state is written out, not only coloured. |
| Table structure | `index.html` | The security-test table has a caption and `scope="col"` headers. |
| Motion | `prefers-reduced-motion` | The page's one transition is switched off for a visitor who asks for less motion. |
| Language and headings | `index.html` | `lang="en"`, one `h1`, then one `h2` per section, in order. |

## Still open

- **A keyboard walkthrough by a person.** The focus styles are in the page and
  every control is a native element, but a synthesized Tab in a headless
  browser does not reliably show the focus ring, so this has not been
  confirmed by watching it. Tab through the page, and the ring should follow
  every control in order.
- **A screen-reader pass.** The accessibility tree reads correctly, which is
  not the same as hearing it in NVDA or VoiceOver.
- **A zoom test below 500px.** 500px is the narrowest window the browser used
  here allows; 320px has not been seen.
