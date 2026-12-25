# The gene-rule pre-screen, for any site

Most clinical trials that pick people by a genetic result write that rule in plain
English in their eligibility criteria. The usual way to act on it is to collect the
visitor's result and compare it on a server. This module does the opposite: it brings
the study's rule to the visitor's browser and compares it there, so the result never
travels.

[BioPassport](https://trijalgoel216-ai.github.io/biopassport-oawc/) and
[TrialNode](https://trialnode-agent.github.io/trialnode-oawc/) each run their own copy of
this reader, and the two copies are not byte for byte the same: BioPassport's has grown
to cover what a genetic report says, which TrialNode does not need. What is held is that
they read a study the same way. `tests/sites-agree.mjs` fetches TrialNode's published
copy on every build and checks that both produce the same `prescreenCode` for the same
study, over 5 named studies and 138 real intervention names, so the two cannot drift
apart unnoticed.

## The one-line way

```html
<div data-prescreen-nct="NCT07627971"></div>
<script type="module"
  src="https://trijalgoel216-ai.github.io/biopassport-oawc/prescreen-badge.js"></script>
```

The badge reads the study, asks the visitor about their own genetic report, and shows
the verdict. The badge sends nothing about the visitor. The page it sits on is a different matter: it is
ordinary script on the same document, so it can see what the visitor chooses, exactly as it
could see anything else they type. Put the badge only on a page you trust.

Two ways to name a study, with different privacy, and the badge says which it is using:

| Attribute | What leaves the browser |
| --- | --- |
| `data-prescreen-code="NCT07627971 GJB2 var-in:biallelic,pathogenic"` | Nothing. The rules are already on the page. |
| `data-prescreen-nct="NCT07627971"` | The study's public ID goes to ClinicalTrials.gov, which learns which study your page is showing, as it would if the visitor opened the study's own page. Their answers are not part of that request. |

If you already hold the study's rules, use `data-prescreen-code`: it makes no network
request at all.

## The module, without the badge

```js
import { readStudy, prescreenCode, comparePrescreen } from "./prescreen.js";

const study = readStudy(await (await fetch(
  "https://clinicaltrials.gov/api/v2/studies/NCT07627971?format=json")).json());

const code = prescreenCode(study.nctId, study.geneticRules, study.therapyNotes);
// "NCT07627971 GJB2 var-in:biallelic,pathogenic bars:a_gene_therapy_already_received"

comparePrescreen(code, [{ gene: "GJB2", report: "biallelic" }]);
// { verdict: "gene_rules_met", genes: [ { gene: "GJB2", says: "…" } ], … }
```

`prescreenCode` is one short line, which is the point: a site can pass a study's gene
rules to another site, or print them in a page, without passing anything about a person.

### What a code says

```
NCT05926271 CYP2C19 in:normal,rapid,ultrarapid ex:poor,intermediate
NCT07627971 GJB2 var-in:biallelic,pathogenic bars:a_gene_therapy_already_received
```

- `in:` / `ex:` — metabolizer types the study includes or excludes.
- `var-in:` / `var-ex:` — what a genetic report has to show, which is how rare-disease
  and gene-therapy studies pick people.
- `exon-in:` / `exon-ex:` — an exon range the report has to name.
- `bars:` — something that decides entry before the gene rule, such as a gene therapy
  already received, or antibodies to the carrier virus.

### What comes back

`verdict` is one of `gene_rules_met`, `gene_rules_not_met`, `cannot_tell` or
`no_gene_rule`, and every gene carries a sentence saying why. `cannot_tell` is a real
answer here, not a failure: a study often asks something a consumer DNA file cannot
settle, and saying so is more use than a guess.

## What it does not do

- It reads only the gene rules. Age, diagnosis, medicines and everything else on the
  study page are untouched, and the study team decides who joins.
- It reads what the study wrote. A study that words its gene rule in an unusual way may
  be read as having no rule, which shows as `no_gene_rule` rather than as a match.
- It is not a clinical test, and it does not prescribe or diagnose.

## Copying it

`prescreen.js` has no dependencies and is one file. Copy it into your own site if you
would rather not load it from here. `tests/prescreen-badge.test.mjs` covers the badge,
and `tests/biopassport.test.mjs` and `tests/flow.test.mjs` cover the reader itself.

This repository is Apache-2.0 (see LICENSE), so you can ship a copy in a product.
