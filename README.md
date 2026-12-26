# QuietGene

QuietGene was called BioPassport until 25 December 2026, and the web address moved with the name on the same day. Links shared under the old address still forward to the new one, deeper links included.

Four things still read `biopassport`, and are meant to: the network id and the two protocol ids, which a partner site and the action bridge address us by; the key the vault is saved under in your browser, which a visitor would lose if it changed; and the name of the key store beside it. They are identifiers, not the site's name.

QuietGene is a private genomics vault and an agentic website for the Open Agentic Web Challenge. It explains what your DNA test results mean for a medicine, using CPIC guidelines, and finds **real recruiting clinical trials** through its partner site [TrialRules](https://trialrules-oawc.github.io/), sending TrialRules only a gene and a country, and only after you approve each request. With an AI key connected the assistant's model is hosted, so the markers it reads go to that provider under your own account; with no key no model is involved.

- **Live site:** https://trijalgoel216-ai.github.io/quietgene-oawc/
- **Demo data:** "Elena Rossi" and her results are made up. The trial search is real.

## Put the pre-screen on your own site

The part that reads a study's own gene rules is one file with no dependencies, and it is
a reader TrialRules runs its own copy of, checked against ours on every build. Any site can drop it in with one script tag, and the
visitor's answer stays in their browser:

```html
<div data-prescreen-nct="NCT07627971"></div>
<script type="module"
  src="https://trijalgoel216-ai.github.io/quietgene-oawc/prescreen-badge.js"></script>
```

[PRESCREEN.md](PRESCREEN.md) has the code format, the API and exactly what leaves the
browser in each case. A live badge runs near the foot of the site.

## Why
Fewer than a third (31%) of trials reach their recruitment target ([McDonald et al., Trials 2006](https://pubmed.ncbi.nlm.nih.gov/16603070/)). Many people already hold a DNA test result that could match them to a study, but genetic data cannot be changed once it leaks.

## How it works
| Part | What it does |
| --- | --- |
| `passport_coordinator` agent | Reads the vault (without the name, alias or token value), asks TrialRules for trials, calls the specialist. |
| `pgx_explainer` agent | Answers drug-gene questions from a CPIC table in plain code (`lookup_drug_gene_guidance`), never from the model's memory. |
| `trial_screener` agent | Pre-screens one study: asks TrialRules for the study's own gene rules by NCT ID only, then compares them with the visitor's result in this browser (`check_prescreen`, plain code in `prescreen.js`). The comparison runs here, not at the study, and the screener never says anyone can join: the study team decides. With an AI key connected the model is hosted, so the markers it reads and the verdict go to that provider under the visitor's own account; with no key no AI provider is involved, and the only thing that leaves is what the consent card shows: a gene and a country, or a study ID. |
| Outbound guard (`EgressGuard`) | Reads the exact request before the consent card and blocks names, tokens, emails, phone numbers, key-like strings, long text and unapproved sites. |
| Injection screen (`InjectionScreen`) | Fences any partner reply that tries to give orders, so the model reads it as data. |
| Answer screen (`output-screen.js`), shared with the community | Fencing a planted order only labels it, and a model small enough to run cheaply can read past the label and obey anyway. So the assistant's own answer is checked at the one place it is drawn on screen, by fixed code the model never sees: a code word that came in with an order and is echoed back, a role swap stated outright, a link to a host that is not one of this page's sources, and a verdict about a study that contradicts what this browser read from the study's own rules. A caught answer is replaced whole, and the visitor is told which of the four it was. Its cases are recorded answers of the kind small models are reported to give, not answers from a model run here. It is one file with no imports, and `createAnswerScreen` is the shape any agentic site drops in: you give it your own hosts, your own vocabulary and what your own code decided. This page runs that same file, not a copy. [ANSWER-SCREEN.md](ANSWER-SCREEN.md) says what it refuses and what it will not do. |
| The runtime is the organisers' own | Every site here ships a copy of the same browser runtime, and a copy can fall behind the original or gain a change nobody wrote down. Ours had done both: it was missing two upstream hardening changes (no cookies on public-file fetches, no cross-origin redirect for an MCP call) and the Otari EU sign-in. It is now up to date, and `tests/runtime-untouched.mjs` clones the organisers' repository on every build and diffs all 39 files: 34 match byte for byte, and the five that differ are the four edits `runtime/README.md` names, plus that file. Any other difference fails the build. |
| Tamper-evident log (`chain.js`) | Each guard and audit line is hashed over the line before it, so a removed, reordered or edited entry breaks the chain and the page says where. The receipt carries the chain's head and how many lines there have ever been, because the page keeps only the most recent 8. A chain made in a browser proves nothing was changed after it was written; it cannot prove the log is complete to someone who distrusts that browser. |
| Signed receipts (`ReceiptSigner`) | ECDSA P-256 via Web Crypto; the private key is non-extractable in IndexedDB. "Verify a receipt" checks any copy. |
| Raw DNA file reader (`cpic.js`) | Reads a 23andMe or AncestryDNA raw text file in the browser, keeps only 4 positions (CYP2C19 *2 rs4244285, *3 rs4986893, *17 rs12248560; SLCO1B1 rs4149056) and calls the CPIC phenotype. The file is never stored or sent. A made-up sample is in `samples/`. |
| Public CPIC lookup for other sites | `bridge/bridge-actions.js` lets any agentic site ask what CPIC says for a gene, phenotype and medicine. It reads only the public table, never a visitor's vault. |
| Guided demo | Runs the same site code with no AI key: vault read, CPIC lookup, guard, your approval, live ClinicalTrials.gov search, and a pre-screen of each study's gene rules against your result. |
| Sheet for your doctor | Prints (or saves as PDF) a one-page summary built in this browser: the visitor's results, the CPIC rows that apply with their sources, and the last pre-screen. No name, alias or token is printed, and nothing is sent. |
| Security tests | 33 attack and normal cases against the real guard, the injection screen and the answer screen, in the browser, with no AI key. The injection and answer cases include Hindi, both an attack and an ordinary sentence. |

## Sources for every clinical statement
- CPIC Guideline for CYP2C19 and Clopidogrel, 2022 update: https://pmc.ncbi.nlm.nih.gov/articles/PMC9287492/
- CPIC Guideline for SLCO1B1, ABCG2, CYP2C9 and statins, 2022: https://pmc.ncbi.nlm.nih.gov/articles/PMC9035072/
- CPIC Guideline for DPYD and fluoropyrimidine dosing, 2017 update: https://pmc.ncbi.nlm.nih.gov/articles/PMC5760397/
- Information only: the site does not prescribe, diagnose or enroll anyone.

## Tests
```shell
node --test tests/*.test.mjs
```
341 checks: the security cases, the check on the assistant’s own answer (a planted code word echoed back, a role swap stated outright, a link to a host that is not one of this page’s sources, a verdict that contradicts what this browser read from the study’s own rules, the ordinary answers that must still get through, and the words a study writes about its own participants, which are never read as orders, and the shareable shape of it: no imports, its gene words held to the reader’s own list, and one site’s vocabulary never changing another’s), what the model may read, exact CPIC matching, both raw-file layouts, the sample file, each agent's tools built by the site's own runtime, the consent card before each partner site, the pre-screen with the network switched off (a result listed under a study's exclusion, a fit, no gene rule, a partner's text refused), the rules a rare-disease or gene-therapy study writes (a report with two pathogenic variants, one, an exon a study rules out, and an exclusion this browser cannot answer), the guided demo's rare-disease leg, the doctor sheet, the indication on each CPIC line, the DPYD rows, the chat's rendering of star alleles, the origins picture (what it claims before anything has been sent, and that an unknown destination is shown rather than dropped), the partner hash check (a one-byte change refused, an unreachable file not counted as a pass, and the wording never asserting an attack), the reusable badge (both privacy routes, a rubbish attribute naming no study, and host-page text escaped), the guided demo's claims about where the results came from, a DNA file that holds only some of the four positions, a genotyping study not being called a gene therapy, the tamper-evident log (an entry removed from the middle, two reordered, a word changed, the newest one dropped, and entries that fall out of the window counted rather than hidden), the rule that no wording may be true only while the site is used one way, the demo’s next step naming what the site is for rather than a panel that inspects it and never a control that needs an AI key, this README's own count of the checks and of the security cases, that what the page says a file holds is what that file holds, that each shared piece links a document, that the CPIC document's table is the table the code holds, that the request a server-side matcher would need is always refused by the real guard and names no other site, that a study's criteria are counted from the record and no count is claimed when the record carries none, that nothing claims the two sites run one and the same pre-screen file, that every rule a study states about a gene is answered rather than the first kind only (a variant or exon exclusion beside a phenotype rule, a rule this passport cannot answer, a zygosity word read as part of the finding it sits beside), that the outbound guard holds a request to one of a few exact shapes, so every wording that used to carry a result past it is refused and the requests this site really sends still go, that the answer screen never holds back a sentence the pre-screen itself produced, that an address in an answer is read the way a browser reads it, that a partner's reply is data until its files have been checked and refused when they could not be read, that a code word is remembered from any reply and not only a flagged one, that both screens read one list of order shapes, that a bar is one of the kinds this page can explain, that no token value or result reaches the assistant, the receipt or a log line, that the assistant can pause sharing but only the visitor can turn it back on, that starting the demo again neither revives a revoked token nor empties the record of what was sent, that one gene holds one result, that a star-allele rule and a rule the reader could not read for certain both end in cannot tell and name what was not compared, while a definite miss from another rule for the same gene still stands, that a signed receipt carries no genotype and no phenotype whatever the assistant read, that every read of a result by a hosted model is counted and a read the page makes of itself is not, that the demo records the address it really asked, that a medicine question is answered from this site's own table whether or not the other team's site is up, that a widget is screened with the answer it is drawn beside and neither is drawn when one is held back, that the licence the page claims is the one the repository carries, that no piece is called dependency-free while it imports its neighbour, that the badge says the page around it can see what a visitor chooses, that the chat's limit on a study code is the reader's own limit, that the page says which code the browser may run and where it may send things, and that nothing in the page or the runtime would be broken by that, the two-signature rule for an inherited result (two different keys accepted, one key signing twice refused, a single approval refused, a request with no inherited result let through on one, a word of the request changed after signing, a study added between the two signatures, a public key attached with no signature behind it, forged signature bytes, a signature borrowed from another request, a fingerprint read from the key rather than from what the sender claimed, a key that cannot be read, which of the two keys this browser holds, and that the page's claim about what two signatures prove never grows into the claim it is not allowed to make), the second person's page (every element its script reaches for, no element named twice, every panel starting hidden and only one ever on screen, every word that arrived from another browser escaped on its way into the page, no button offered when the link says nothing to agree to, the first signer's own browser told so rather than let through, a first approval checked before anything is offered, no word a stranger would have to look up, and declining saying plainly that nothing was sent), that the receipt's key and the second person's key come from one place, and that every page this site serves carries a version on every address it asks for, the referral slip (that it carries met or not met and never the result itself, that it says what it still gives away because the study's rule is public, that a verdict which decided nothing cannot make one, that the person handed it can check both signatures without trusting the browser they came from, that its five limits travel with it, that it says no study asks for one, and that it names where this already exists so the entry never claims the idea is new), and that no page or document of this project claims a study asks for a slip, or claims the idea behind it is ours, what a live walk of the published site found (that every run which reads a study offers the slip, because the worked example did not and that is the path a visitor takes whose own country has no rule-stating study, that no signature is called yours unless this browser holds its key, and that a signing time is shown as a person reads it rather than as the file stores it), and the accessibility note's count of the colour pairs.

```shell
node tests/sites-agree.mjs
```
Reads TrialRules's published reader and checks that both sites still turn the same study into the same prescreenCode, and that this site's pre-screen accepts it. Each site runs its own copy of that reader and the copies are not identical, so if one changes how it reads a study and the other does not, the pre-screen quietly stops working. With no network it says so and exits 0.

```shell
node tests/contrast.mjs
```
Scores the page's text and control colour pairs against WCAG 2.1 AA and exits non-zero if one falls below. What was and was not checked for accessibility is in [ACCESSIBILITY.md](ACCESSIBILITY.md).

## Files
- `agent-manifest.json`, `quietgene.network.json` (built with the agentify-website skill)
- `cpic.js` (CPIC table and raw DNA file reader, no page access), `script.js` (vault, guard, screen, signer), `site-actions.js` (website actions), `site.js` (consent and dialogs)
- `runtime/`: the reference browser runtime (Apache 2.0) with two small documented hooks (see `runtime/README.md`)

## Check it
```shell
node conformance/check_site.mjs https://trijalgoel216-ai.github.io/quietgene-oawc/
```
(from a clone of cognizant-ai-labs/agentic-web)
