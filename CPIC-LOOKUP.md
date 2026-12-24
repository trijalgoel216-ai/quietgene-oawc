# The CPIC lookup

A drug–gene lookup that any agentic site can call, and any page can import. It takes a
gene, a medicine and optionally a CPIC phenotype, and returns the CPIC guideline line as
the guideline writes it, with its strength, the setting it is for, and its source. It
reads a fixed public table. It never reads a visitor's vault, and it never asks a model.

Apache-2.0, served from this origin, no dependencies.

## The two ways in

**As an agentic-web action.** The site declares `website_lookup_drug_gene_guidance` in
[biopassport.network.json](biopassport.network.json), and gives it to the
`pgx_explainer` agent in [agent-manifest.json](agent-manifest.json). An agent on another
site reaches it the way it reaches any website action of ours.

There is no MCP endpoint. [agent-mcp.json](agent-mcp.json) says `available: false`,
because this site is static: the six actions run in the visitor's own browser, so there
is no server for an MCP client to connect to.

**As one import.** The same table and the same function, with no runtime around them:

```js
import { cpicRule } from
  "https://trijalgoel216-ai.github.io/biopassport-oawc/cpic.js";

cpicRule("CYP2C19", "poor metabolizer", "clopidogrel");
```

returns

```js
{
  ok: true, found: true,
  gene: "CYP2C19", phenotype: "poor metabolizer", drug: "clopidogrel",
  guidance: "Avoid clopidogrel if possible. Use prasugrel or ticagrelor at standard dose if no contraindication.",
  strength: "strong",
  indication: "in acute coronary syndrome or PCI",
  source: "CPIC clopidogrel guideline, 2022 update",
  sourceUrl: "https://pmc.ncbi.nlm.nih.gov/articles/PMC9287492/",
  note: "Information only..."
}
```

`lookupDrugGene(gene, drug, markers, phenotype)` is the same lookup against a list of
markers, which is what the website action calls.

## What the table covers

27 rows across 4 genes and 7 gene–medicine pairs:

| Gene | Medicine |
| --- | --- |
| CYP2C19 | clopidogrel |
| CYP2C19 | citalopram |
| CYP2C19 | escitalopram |
| CYP2C19 | sertraline |
| SLCO1B1 | simvastatin |
| DPYD | fluorouracil |
| HLA-B*57:01 | abacavir |

Each row carries the guideline's own wording, its strength, the clinical setting the
guideline names, and a link to the guideline.

## What it will not do

- It does not guess. Anything outside those rows returns `found: false`, the reason, and
  the list of pairs the table does hold. It never fills a gap with a plausible sentence.
- It does not prescribe or diagnose. The lines are quoted for the setting the guideline
  names, and any change to a medicine is for the prescribing doctor.
- It does not read a visitor's results. The website action passes the gene and medicine
  only; the import takes what you give it.
- It is not the whole of CPIC. CPIC's full guideline list is at cpicpgx.org/guidelines.
- It is a table, not a live feed. When CPIC updates a guideline, this table has to be
  updated with it; the source link on every row is how you check.
