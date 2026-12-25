// Reads a study's own eligibility text and lists its rules about gene results. The same
// module runs on TrialNode (which shares the rules with any site) and here, where the
// guided demo reads them without a key. Only a public NCT ID is ever needed.
//
// Two kinds of rule are read, because trials write them in two different ways.
//   Phenotype rules  pick people by how fast they process a medicine
//                    ("CYP2C19 poor metabolizers are excluded").
//   Variant rules    pick people by what their genetic report found
//                    ("two (biallelic) pathogenic variants in the GJB2 gene").
// Rare-disease and gene-therapy trials nearly all use the second kind, and some add
// bars that decide entry before anything else: a gene therapy already received, or
// antibodies to the carrier virus. Those are read as well.

// Genes this reader always recognises, whatever the sentence around them says.
export const GENES = [
  "CYP2C19", "CYP2D6", "CYP2C9", "CYP3A5", "CYP3A4", "CYP2B6", "SLCO1B1", "VKORC1",
  "DPYD", "TPMT", "NUDT15", "UGT1A1", "HLA-B", "HLA-A", "G6PD", "NAT2", "ABCG2",
  "BRCA1", "BRCA2", "APOE",
];

const GENE_RE = new RegExp(`\\b(${GENES.map((g) => g.replace("-", "[- ]?")).join("|")})\\b`, "gi");

// Beyond that list, a gene symbol is only accepted where the sentence itself says it is a
// gene ("the LAMP2 gene", "variants in CAPB2", "GJB2 mutations"). Trial text is full of
// capitals that are not genes, so nothing is accepted on its shape alone.
const SYMBOL = "[A-Z][A-Z0-9]{1,8}";
// Gene names trials write out in words. Only names checked against the HGNC register
// (genenames.org, the body that approves human gene symbols) are turned into a symbol;
// read 21 Dec 2026. Any other name in words is reported as it stands and never matched.
const GENE_NAMES_IN_WORDS = { dystrophin: "DMD" };  // HGNC:2928, approved symbol DMD
const NAME_IN_WORDS_RE = /\b([a-z][a-z0-9-]{3,24})\s+gene\b/g;

const NAMED_GENE_PATTERNS = [
  new RegExp(`\\b(${SYMBOL})\\s+(?:gene|genes|variants?|mutations?|genotypes?)\\b`, "g"),
  new RegExp(`\\b(${SYMBOL})[- ]mediated\\b`, "g"),
  new RegExp(`\\b(?:variants?|mutations?|alterations?|deletions?)\\s+(?:of|in)\\s+(?:the\\s+)?(${SYMBOL})\\b`, "g"),
  new RegExp(`\\bnon-(${SYMBOL})\\b`, "g"),
];
// Inside a list that follows the word "gene" or "genes", each item is read on its own:
// "germline variant(s) in genes known to cause HLH (e.g., PRF1, UNC13D, Syntaxin 11
// (STX11), ... SLC7A7, ... Hermansky-Pudlak syndrome (HPS))". An item gives a gene when
// it is a bare symbol or ends in "(SYMBOL)", and the item does not name a condition,
// because trials list syndromes in the same breath as the genes that cause them.
const GENE_LIST_RE = new RegExp(`\\bgenes?\\b[^.]{0,80}?\\((?:e\\.g\\.,?\\s*)?([^.]{4,600})`, "gi");
const CONDITION_WORDS = /syndrome|disease|infection|deficiency|disorder|neoplasia|defect/i;
function genesInList(list) {
  const out = [];
  for (const item of list.split(",")) {
    let t = item.trim().replace(/^(?:and|or)\s+/i, "");
    // The list's own closing bracket rides on the last item: "MSH6, PMS2)".
    while (t.endsWith(")") && (t.match(/\(/g) || []).length < (t.match(/\)/g) || []).length) t = t.slice(0, -1).trim();
    if (!t) continue;
    const bare = new RegExp(`^${SYMBOL}$`).exec(t);
    if (bare) { out.push(bare[0]); continue; }
    const paren = new RegExp(`\\((${SYMBOL})\\)$`).exec(t);
    if (paren && !CONDITION_WORDS.test(t)) out.push(paren[1]);
  }
  return out;
}

// Capitals that appear in trial text and are not genes here.
const NOT_GENES = new Set([
  "DNA", "RNA", "MRNA", "PCR", "FDA", "EMA", "IRB", "IEC", "CLIA", "ULN", "LLN", "GFR",
  "ALT", "AST", "GGT", "INR", "PTT", "WBC", "ANC", "HIV", "HBV", "HCV", "MRI", "CT",
  "PET", "ECG", "ECOG", "NYHA", "BMI", "CNS", "GI", "IV", "PO", "AE", "SAE", "ICF",
  "US", "EU", "UK", "WHO", "PI", "ITT", "PK", "PD", "QD", "BID", "NCT", "AAV", "CAR",
  "TMB", "HRD", "MSI", "MMR", "PUL", "NSAA", "ABR", "HL", "IMP", "ICM", "TTR", "MWR",
  "AND", "OR", "NOT", "THE", "ALL", "ANY", "AS", "A", "I", "II", "III", "IV", "V",
]);

// Words that make a line a rule about a gene RESULT, not about drugs that act on a gene.
const RESULT_WORDS = /metaboli[sz]er|function|genotype|carrier|allele|variant|mutation|deletion|duplication|pathogenic|deleterious|\*\d+/i;

// Phenotype words, as trials write them, mapped to CPIC's current terms.
// "Extensive" is the pre-2017 word for normal; in that older naming, "ultra-rapid"
// also covered *17 carriers that CPIC now calls rapid.
function phenotypesIn(line) {
  const text = line.toLowerCase();
  const out = new Set();
  const oldNaming = /extensive/.test(text);
  if (/ultra[- ]?rapid/.test(text)) {
    out.add("ultrarapid");
    if (oldNaming) out.add("rapid");
  }
  const withoutUltra = text.replace(/ultra[- ]?rapid/g, " ");
  if (/\brapid\b/.test(withoutUltra)) out.add("rapid");
  if (/\bextensive\b|\bnormal\b/.test(text)) out.add("normal");
  if (/\bintermediate\b/.test(text)) out.add("intermediate");
  if (/\bpoor\b/.test(text)) out.add("poor");
  if (/\bdecreased function\b|\breduced function\b/.test(text)) out.add("decreased function");
  if (/\bincreased function\b/.test(text)) out.add("increased function");
  if (/\bloss[- ]of[- ]function\b/.test(text) && /carrier|allele/.test(text)) {
    // A loss-of-function carrier is an intermediate or poor metabolizer in CPIC terms.
    out.add("intermediate");
    out.add("poor");
  }
  return [...out];
}

// What a genetic report has to say, in the words trials use for it. Only what the line
// states is returned: "pathogenic" is never read into a line that only says "mutation".
function variantStatusIn(line) {
  const text = line.toLowerCase();
  const out = new Set();
  if (/\bpathogenic\b|\bdeleterious\b/.test(text)) out.add("pathogenic");
  if (/\bbenign\b/.test(text)) out.add("benign");
  if (/\bbiallelic\b|\bhomozygous\b|\bcompound heterozygous\b|\btwo \(biallelic\)|\bat least two\b[^.]{0,30}\bvariants?\b/.test(text)) out.add("biallelic");
  if (/\bheterozygous\b/.test(text.replace(/compound heterozygous/g, " ")) || /\bmonoallelic\b/.test(text)) out.add("heterozygous");
  if (/\bgermline\b|\binherited\b/.test(text)) out.add("germline");
  if (/\bsomatic\b/.test(text)) out.add("somatic");
  if (/\bdeletion\b|\bduplication\b|\bdeleted\b/.test(text)) out.add("deletion");
  // "Known BRCA1/2 or PALB2 mutations" names no kind of variant, but it is still a rule
  // about what a report shows. It is read only where the line says the person has one,
  // so that a line about testing or about drugs is not read as a result.
  // Both halves have to stand in the same sentence, because one line of criteria often
  // holds two: "Known DPD deficiency. Pre-treatment testing for DPYD variants is ..."
  // asks for a test, and says nothing about what a report shows.
  const hasOne = (t) => /\bvariants?\b|\bmutations?\b|\balterations?\b/.test(t) &&
    /\bknown\b|\bdocumented\b|\bcarrier\b|\bpresence of\b|\bpositive for\b|\bpatients? with\b|\bsubjects? with\b|\bparticipants? with\b|\bconfirmation of\b|\bconfirm(?:ed|ing|s)\b/.test(t);
  if (!out.size && text.split(/(?<=\.)\s+/).some(hasOne)) out.add("a variant of any kind");
  return [...out];
}

// Whether the study says the result has to come from a lab report. This is a requirement
// on the paperwork, not a result the visitor can compare, so it is kept apart.
function needsReport(line) {
  return /\bmolecular genetic diagnosis\b|\bgenetic confirmation\b|\bgenetic test(?:ing)?\b|\bgenetic report\b|\bdocumented\b|\bdocumentation of\b|\bCLIA-certified\b|\bconfirm(?:ed|ing|s)\b/i.test(line);
}

// Exons a line names, as ranges: "exons 1 to 11, exons 42 to 45" and "exons 8 and/or 9".
function exonsIn(line) {
  const out = [];
  const re = /\bexons?\s+(\d+)\s*(?:(?:to|through|-|–|and\/or|and|or)\s*(\d+))?/gi;
  for (const m of line.matchAll(re)) {
    const from = Number(m[1]);
    const to = m[2] ? Number(m[2]) : from;
    out.push(to >= from ? `${from}-${to}` : `${to}-${from}`);
  }
  return [...new Set(out)];
}

// Bars that decide entry to a newer-therapy trial before any gene result does.
const THERAPY_BARS = [
  {
    kind: "a gene therapy already received",
    test: (t) => /\bgene (?:therapy|therapies|transfer|transfer drug)\b/.test(t) &&
      /\bprior\b|\bprevious\b|\bpreviously\b|\bhistory of\b|\balready\b|\bcurrent or prior\b/.test(t),
    means: "People who have had a gene therapy before cannot usually join. Ask the study team if you have had one.",
  },
  {
    kind: "antibodies to the carrier virus",
    test: (t) => /\banti-?aav\b|\baav\d*\s*(?:neutralizing\s*)?antibod/.test(t) ||
      /\bantibodies\s+(?:against|to)\s+aav/.test(t) || /\bnegative for aav\b/.test(t),
    means: "A blood test for antibodies to the virus that carries the gene decides entry. It is not on a genetic report, so only the study team can tell you.",
  },
  {
    kind: "other treatment already received for the same gene",
    test: (t) => /\bantisense oligonucleotide\b|\bexon[- ]skipping\b|\bstop codon read[- ]?through\b|\bdystrophin modifying\b/.test(t),
    means: "Treatments of this kind that you have already had can rule the study out, sometimes only for a set number of months.",
  },
];

function splitSections(criteria) {
  const text = String(criteria || "");
  const m = /exclusion criteria/i.exec(text);
  if (!m) return { inclusion: text, exclusion: "" };
  return { inclusion: text.slice(0, m.index), exclusion: text.slice(m.index) };
}

function cleanLine(line) {
  return line
    .replace(/^\s*(?:[*•-]|\(?\d+[.)])\s*/, "")
    .replace(/\\([<>*[\]])/g, "$1")
    // Trials write the same gene several ways: "cytochrome P450 (CYP) 2D6" is CYP2D6.
    .replace(/cytochrome\s+p-?450\s*\(?\s*cyp\s*\)?[\s-]*/gi, "CYP")
    .replace(/\bCYP\s*-?\s*(\d[A-Z]\d+)/gi, "CYP$1")
    .replace(/\s+/g, " ")
    .trim();
}

// Every gene a line names, with where in the line it was named.
function genesIn(line) {
  const hits = [];
  const seen = new Set();
  const push = (raw, at) => {
    const gene = String(raw).toUpperCase().replace(/^HLA ?/, "HLA-");
    if (NOT_GENES.has(gene) || !/[A-Z]/.test(gene)) return;
    const key = `${gene}@${at}`;
    if (seen.has(key)) return;
    seen.add(key);
    hits.push({ gene, at });
  };
  for (const m of line.matchAll(GENE_RE)) push(m[1], m.index);
  for (const m of line.toLowerCase().matchAll(NAME_IN_WORDS_RE)) {
    const symbol = GENE_NAMES_IN_WORDS[m[1]];
    if (symbol) push(symbol, m.index);
  }
  for (const re of NAMED_GENE_PATTERNS) for (const m of line.matchAll(re)) push(m[1], m.index);
  for (const m of line.matchAll(GENE_LIST_RE)) {
    const listAt = m.index + m[0].indexOf(m[1]);
    for (const g of genesInList(m[1])) push(g, listAt);
  }
  // "BRCA1/2" and "MSH2/6" are two genes written once.
  for (const m of line.matchAll(/\b([A-Z]{2,6}\d)\/(\d)\b/g)) {
    push(m[1], m.index);
    push(m[1].replace(/\d$/, m[2]), m.index);
  }
  return hits.sort((a, b) => a.at - b.at);
}

// Where each phenotype's own words sit in the line, for the nearest-gene rule below.
const PHENOTYPE_WORD = {
  ultrarapid: "ultra", rapid: "rapid", normal: "normal", intermediate: "intermediate",
  poor: "poor", "decreased function": "decreased", "increased function": "increased",
};

// The rules about gene results, per section, with the study's own words.
export function geneticRules(criteria) {
  const sections = splitSections(criteria);
  const rules = [];
  const otherMentions = [];
  const therapyNotes = [];
  for (const [section, body] of Object.entries(sections)) {
    for (const raw of body.split(/\n+/)) {
      const line = cleanLine(raw);
      if (!line) continue;
      const lower = line.toLowerCase();
      for (const bar of THERAPY_BARS) {
        if (bar.test(lower)) therapyNotes.push({ kind: bar.kind, section, means: bar.means, text: line.slice(0, 200) });
      }
      let hits = genesIn(line);
      if (!hits.length) {
        // "DMD patients with any mutations affecting: exons 1 through 17" names exons but
        // no gene. The exons are kept, under "?", rather than guessed at or dropped.
        const loose = exonsIn(line);
        if (!loose.length) continue;
        rules.push({ gene: "?", section, phenotypes: [], alleles: [], variants: [], exons: loose, kind: "exon", text: line.slice(0, 200) });
        continue;
      }
      const genes = [...new Set(hits.map((h) => h.gene))];
      const phenotypes = phenotypesIn(line);
      const alleles = [...new Set(line.match(/\*\d+[A-Z]?/g) || [])];
      const variants = variantStatusIn(line);
      const exons = exonsIn(line);
      const report = needsReport(line);
      if (!RESULT_WORDS.test(line) || (!phenotypes.length && !alleles.length && !variants.length && !exons.length && !report)) {
        otherMentions.push({ genes, section, text: line.slice(0, 200) });
        continue;
      }
      // One line can name several genes ("DPYD variants ... UGT1A1 genotyping"). A result
      // belongs to the gene nearest to the words that state it, not to every gene named.
      const owner = (needle) => {
        const at = lower.indexOf(needle);
        if (at < 0 || hits.length === 1) return hits[0].gene;
        return hits.reduce((best, h) => (Math.abs(h.at - at) < Math.abs(best.at - at) ? h : best), hits[0]).gene;
      };
      const perGene = new Map();
      const entry = (gene) => {
        const e = perGene.get(gene) || { phenotypes: new Set(), alleles: new Set(), variants: new Set(), exons: new Set() };
        perGene.set(gene, e);
        return e;
      };
      for (const p of phenotypes) entry(owner(PHENOTYPE_WORD[p] || p)).phenotypes.add(p);
      for (const a of alleles) entry(owner(a.toLowerCase())).alleles.add(a);
      // A variant rule describes the report as a whole, so every gene the line names as a
      // gene carries it. A list of genes that can cause one disease is read that way too.
      for (const v of variants) for (const g of genes) entry(g).variants.add(v);
      for (const x of exons) for (const g of genes) entry(g).exons.add(x);
      if (report) for (const g of genes) entry(g);
      for (const [gene, e] of perGene) {
        rules.push({
          gene,
          section,
          phenotypes: [...e.phenotypes],
          alleles: [...e.alleles],
          variants: [...e.variants],
          exons: [...e.exons],
          needsReport: report,
          kind: e.phenotypes.size || e.alleles.size ? "phenotype" : "variant",
          text: line.slice(0, 200),
        });
      }
      for (const gene of genes) if (!perGene.has(gene)) otherMentions.push({ genes: [gene], section, text: line.slice(0, 200) });
    }
  }
  const seen = new Set();
  const notes = therapyNotes.filter((n) => !seen.has(n.kind + n.text) && seen.add(n.kind + n.text));
  return { rules, otherMentions, therapyNotes: notes };
}

// One short line the visitor's own site can check, such as
//   NCT05926271 CYP2C19 in:normal,rapid,ultrarapid ex:poor,intermediate
//   NCT07627971 GJB2 var-in:biallelic,pathogenic bars:a_gene_therapy_already_received
const slug = (s) => s.replace(/ /g, "_");

export function prescreenCode(nctId, rules, therapyNotes = []) {
  const byGene = new Map();
  for (const r of rules) {
    const g = byGene.get(r.gene) || { in: new Set(), ex: new Set(), varIn: new Set(), varEx: new Set(), exonIn: new Set(), exonEx: new Set() };
    const inc = r.section === "inclusion";
    for (const p of r.phenotypes) g[inc ? "in" : "ex"].add(slug(p));
    for (const v of r.variants) g[inc ? "varIn" : "varEx"].add(slug(v));
    for (const x of r.exons) g[inc ? "exonIn" : "exonEx"].add(x);
    // A gene the study asks for a lab report on, with no result named to compare.
    if (r.needsReport && !r.phenotypes.length && !r.variants.length && !r.exons.length) {
      g[inc ? "varIn" : "varEx"].add("report_required");
    }
    byGene.set(r.gene, g);
  }
  const parts = [...byGene]
    .map(([gene, g]) => [
      gene,
      g.in.size ? `in:${[...g.in].join(",")}` : "",
      g.ex.size ? `ex:${[...g.ex].join(",")}` : "",
      g.varIn.size ? `var-in:${[...g.varIn].join(",")}` : "",
      g.varEx.size ? `var-ex:${[...g.varEx].join(",")}` : "",
      g.exonIn.size ? `exon-in:${[...g.exonIn].join(",")}` : "",
      g.exonEx.size ? `exon-ex:${[...g.exonEx].join(",")}` : "",
    ].filter(Boolean).join(" "))
    .filter((p) => p.includes(":"));
  const bars = [...new Set(therapyNotes.map((n) => slug(n.kind)))];
  if (bars.length) parts.push(`bars:${bars.join(",")}`);
  return [nctId, ...parts].join(" ");
}


// A study's GENETIC intervention can be a therapy or a test, and ClinicalTrials.gov files
// both under the same type. Tuned by the TrialNode side on 138 real intervention names
// read from ClinicalTrials.gov (tests/fixtures/genetic-interventions.json): most were
// tests, samples, risk scores or genotypes such as "CYP2C19*2/*3", and the rest were gene
// and cell therapies. So a GENETIC intervention counts as a therapy only where its name
// says it is one (a vector, gene transfer, CAR-T or other modified cells, an injection or
// dose of a product) or is a product code such as "VNX-101", and never where its name
// says it is a test, a sample, an analysis, a genotype or an allele.
// Some gene therapies are filed as DRUG or BIOLOGICAL instead, such as ELEVIDYS
// (delandistrogene moxeparvovec). Those count only by a name that can mean nothing else:
// the USAN stems (a gene therapy's name ends in -gene with its vector in -vec, a cell
// therapy's in -cel) or the words gene or cell therapy. A brand name alone, such as
// HEMGENIX, is not marked, because nothing in the name says what it is.
// This is TrialNode's rule, kept identical on purpose: the two sites share one reader,
// and tests/sites-agree.mjs compares them on every name in that fixture.
const NOT_A_THERAPY = new RegExp([
  "genotyp", "genetic test", "\\btest(?:s|ing)?\\b", "guided", "pharmacogen", "screening",
  "sequenc", "\\bseq\\b", "\\w+seq\\b", "\\bpanel\\b", "analy[sz]", "\\bsampl", "biops", "\\bswab", "\\bblood\\b",
  "saliva", "profil", "polymorph", "\\bvariants?\\b", "variation", "\\balleles?\\b", "haplotype",
  "\\brisk\\b", "predisposition", "\\bgwas\\b", "\\bprs\\b", "polygenic", "exome", "\\bgenomic",
  "whole genome", "methylation", "biobank", "collection", "assessment", "diagnos", "detection",
  "\\bassay", "\\barray\\b", "\\bpcr\\b", "cfdna", "ctdna", "\\bstud(?:y|ies)\\b", "observation",
  "no intervention", "molecular", "cytogenetic", "\\bfish\\b", "transcriptom", "counsel",
  "autopsy", "specimen", "\\bfactors\\b", "family history", "\\bdata\\b", "previously treated",
  "including gene transfer", "\\*\\d",
].join("|"), "i");
const THERAPY_WORDS = /gene (?:therapy|transfer|edit)|gene-edit|epigenetic therapy|aav|adeno|lentivir|retrovir|\bvector\b|plasmid|\bcar\b|car[- ]?t(?:\b|\d)|-vec\b|\bt[- ]cells?\b|t-lymphocytes|\bnk cells\b|stem cells?\b|cell therapy|\baso\b|antisense|\bsirna\b|transgene|injection|infusion|administration|drug product|\bdose\b|[a-z]{5,}vec\b|[a-z]{6,}cel\b|-cel\b|\b[a-z]{5,}gene\s+[a-z]+/i;
const PRODUCT_CODE = /(?:^|[\s(,:])[A-Za-z]{1,6}[- ]?[A-Za-z]{0,6}\d{2,}[A-Za-z0-9.]*(?=$|[\s),:-])/;
// An adenoviral vector written as "Ad-hCMV-..." (letter case matters here).
const AD_VECTOR = /\bAd\d*-[A-Za-z]/;
const THERAPY_NAME = /\b[a-z]{5,}vec\b|\b[a-z]{5,}gene\s+[a-z]+\b|\b[a-z]{6,}cel\b|\bgene (?:therapy|transfer)\b|\bcell therapy\b|\bCAR[- ]?T\b/i;

// Names that describe who is in the study, or a record of something, rather than a
// treatment given in it. "Previously treated CAR-T patients" is a group of people.
// These always win, because an explicit therapy phrase inside them is describing the
// people, not the intervention.
const NAMES_A_GROUP_OR_RECORD = /previously treated|family history|counsel|observation|no intervention|biobank|collection|specimen|autopsy|\bstud(?:y|ies)\b/i;
// Said outright, these can mean nothing else. A name that says "gene therapy" is one,
// even where it also says which genotype it is for. This is the one place this reader
// goes further than TrialNode's, which vetoes on "genotyp" before reading any further.
const SAYS_IT_OUTRIGHT = /\bgene therapy\b|\bcell therapy\b|\bCAR[- ]?T\b/i;

/** The shared rule. Identical to TrialNode's but for SAYS_IT_OUTRIGHT above. */
export function isGeneOrCellTherapy(interventions = []) {
  return interventions.some((i) => {
    const names = [i?.name, ...(i?.otherNames || [])].filter(Boolean).join(" ; ");
    if (!names || NAMES_A_GROUP_OR_RECORD.test(names)) return false;
    if (SAYS_IT_OUTRIGHT.test(names)) return true;
    if (NOT_A_THERAPY.test(names)) return false;
    if (i?.type === "GENETIC") return THERAPY_WORDS.test(names) || PRODUCT_CODE.test(names) || AD_VECTOR.test(names);
    return THERAPY_NAME.test(names);
  });
}

/**
 * What a study's interventions say, in words a visitor can read.
 *
 * :param interventions: The study's interventions, as ClinicalTrials.gov lists them.
 * :return: {isGeneTherapy, geneticKind} where geneticKind is "gene_or_cell_therapy",
 *     "genetic_test", "unclear", or "" when the study lists no GENETIC intervention and
 *     nothing else reads as a therapy.
 */
export function geneticKind(interventions = []) {
  if (isGeneOrCellTherapy(interventions)) return { isGeneTherapy: true, geneticKind: "gene_or_cell_therapy" };
  const genetic = interventions.filter((i) => i?.type === "GENETIC");
  if (!genetic.length) return { isGeneTherapy: false, geneticKind: "" };
  // It is filed as genetic and is not a therapy. Where its own name says what it is, say
  // so; where it says nothing either way, say that rather than guess.
  const names = genetic.map((i) => [i?.name, ...(i?.otherNames || [])].filter(Boolean).join(" ; "));
  if (names.some((n) => NOT_A_THERAPY.test(n))) return { isGeneTherapy: false, geneticKind: "genetic_test" };
  return { isGeneTherapy: false, geneticKind: "unclear" };
}

/**
 * Count the words in a study's participation criteria, as the registry wrote them.
 *
 * :param text: The eligibilityCriteria string, or nothing.
 * :return: The number of words, or 0 when the record carries no criteria text.
 */
function countWords(text) {
  const value = typeof text === "string" ? text.trim() : "";
  return value ? value.split(/\s+/).length : 0;
}

export function readStudy(study) {
  const p = study?.protocolSection || {};
  const id = p.identificationModule?.nctId || "";
  const elig = p.eligibilityModule || {};
  const { rules, otherMentions, therapyNotes } = geneticRules(elig.eligibilityCriteria);
  const ages = [elig.minimumAge, elig.maximumAge].filter(Boolean);
  const interventions = p.armsInterventionsModule?.interventions || [];
  return {
    nctId: id,
    title: p.identificationModule?.briefTitle || "",
    status: p.statusModule?.overallStatus || "",
    age: ages.length === 2 ? `${ages[0]} to ${ages[1]}` : elig.minimumAge ? `${elig.minimumAge} or older` : elig.maximumAge ? `up to ${elig.maximumAge}` : "not listed",
    sex: elig.sex === "FEMALE" ? "women only" : elig.sex === "MALE" ? "men only" : "all",
    geneticRules: rules,
    otherGeneMentions: otherMentions,
    therapyNotes,
    // ClinicalTrials.gov files genotyping and sequencing under the same intervention type
    // as gene therapy, GENETIC, so the type alone cannot tell them apart. Calling a
    // CYP2C19 genotyping study a gene therapy would be a real error to show a patient.
    ...geneticKind(interventions),
    prescreenCode: prescreenCode(id, rules, therapyNotes),
    hasGeneticRule: rules.length > 0,
    hasPhenotypeRule: rules.some((r) => r.kind === "phenotype"),
    hasVariantRule: rules.some((r) => r.kind === "variant"),
    // How much of the study's own criteria a person would have to read to answer the
    // gene question themselves. It is counted from the record, not estimated, and it is
    // 0 when the record carries no criteria text, so nothing is claimed in that case.
    criteriaWords: countWords(elig.eligibilityCriteria),
    eligibilityUrl: `https://clinicaltrials.gov/study/${id}#participation-criteria`,
  };
}

// ---- The visitor's side: compare a prescreenCode with the markers in this browser. ----

const KNOWN = new Set(["poor", "intermediate", "normal", "rapid", "ultrarapid", "decreased_function", "increased_function"]);

// What a study can ask of a genetic report, in the words the reader produces.
const KNOWN_VARIANT = new Set([
  "pathogenic", "benign", "biallelic", "heterozygous", "germline", "somatic",
  "deletion", "a_variant_of_any_kind", "report_required",
]);

// What a visitor can honestly say their own report shows. Nothing else is accepted,
// because a free-text answer would be guessed at rather than compared.
export const REPORT_ANSWERS = {
  two_pathogenic: "Two pathogenic variants (one on each copy)",
  one_pathogenic: "One pathogenic variant",
  uncertain: "A variant of uncertain significance",
  none_found: "No variant found",
};

// "Poor Metabolizer" -> "poor", "Decreased Function" -> "decreased_function".
export function visitorTerm(phenotype) {
  const t = String(phenotype || "").toLowerCase().trim();
  if (/ultra[- ]?rapid/.test(t)) return "ultrarapid";
  if (/\brapid\b/.test(t)) return "rapid";
  if (/\bpoor\b/.test(t)) return "poor";
  if (/\bintermediate\b/.test(t)) return "intermediate";
  if (/\bnormal\b|\bextensive\b/.test(t)) return "normal";
  if (/decreased function/.test(t)) return "decreased_function";
  if (/increased function/.test(t)) return "increased_function";
  return null;
}

const GENE_TOKEN = /^(?:\?|[A-Z][A-Z0-9]{1,8}(?:-[A-Z0-9]{1,3})?)$/;

// Strict reading of a code such as
//   "NCT05926271 CYP2C19 in:normal,rapid ex:poor"
//   "NCT07627971 GJB2 var-in:pathogenic,biallelic bars:a_gene_therapy_already_received"
// It is a partner's text, so anything outside this shape is refused.
// The bars this page can explain. The parser accepts no others, so nothing a partner
// writes can reach the visitor as a bar.
export const KNOWN_BARS = new Set([
  "a_gene_therapy_already_received",
  "antibodies_to_the_carrier_virus",
  "other_treatment_already_received_for_the_same_gene",
]);

export function parsePrescreenCode(code) {
  const text = String(code || "").trim();
  const m = /^(NCT\d{8})(?:\s+(.*))?$/.exec(text);
  if (!m || text.length > 600) return null;
  const rules = [];
  const bars = [];
  let current = null;
  for (const token of (m[2] || "").split(/[\s;]+/).filter(Boolean)) {
    const barMatch = /^bars:([a-z_,]+)$/.exec(token);
    if (barMatch) {
      // A bar is one of the kinds this page can explain, never a partner's own words.
      // The page reads a bar out to the visitor, so free text there is a way to put a
      // sentence on this page from another site.
      const asked = barMatch[1].split(",");
      if (asked.some((b) => !KNOWN_BARS.has(b))) return null;
      bars.push(...asked);
      current = null;
      continue;
    }
    const part = /^(in|ex|var-in|var-ex|exon-in|exon-ex):([a-z0-9_,-]+)$/.exec(token);
    if (!part) {
      if (!GENE_TOKEN.test(token)) return null;
      current = { gene: token, in: [], ex: [], varIn: [], varEx: [], exonIn: [], exonEx: [] };
      rules.push(current);
      continue;
    }
    if (!current) return null;
    const terms = part[2].split(",");
    const field = { "in": "in", "ex": "ex", "var-in": "varIn", "var-ex": "varEx", "exon-in": "exonIn", "exon-ex": "exonEx" }[part[1]];
    if (field === "in" || field === "ex") {
      if (terms.some((x) => !KNOWN.has(x))) return null;
    } else if (field === "varIn" || field === "varEx") {
      if (terms.some((x) => !KNOWN_VARIANT.has(x))) return null;
    } else if (terms.some((x) => !/^\d{1,3}-\d{1,3}$/.test(x))) {
      return null;
    }
    current[field].push(...terms);
  }
  return { nctId: m[1], rules, bars };
}

const words = (t) => String(t).replace(/_/g, " ").replace("a variant of any kind", "a variant of any kind at all");

// Whether what the visitor's own report says answers one thing a study asks for.
// "yes", "no" or "unknown": unknown means this passport cannot answer it, never that
// the answer is no.
function answersAsk(ask, marker) {
  const report = marker?.report;
  const found = report === "two_pathogenic" || report === "one_pathogenic" || report === "uncertain";
  switch (ask) {
    case "pathogenic":
      if (!report) return "unknown";
      return report === "two_pathogenic" || report === "one_pathogenic" ? "yes" : "no";
    case "benign":
      return report ? (report === "none_found" ? "yes" : "no") : "unknown";
    case "biallelic":
      if (!report) return "unknown";
      return report === "two_pathogenic" ? "yes" : "no";
    case "heterozygous":
      if (!report) return "unknown";
      return report === "one_pathogenic" ? "yes" : "no";
    case "a_variant_of_any_kind":
      if (!report) return "unknown";
      return found ? "yes" : "no";
    case "germline":
    case "somatic":
      return marker?.source ? (marker.source === ask ? "yes" : "no") : "unknown";
    case "report_required":
      return marker?.fromLabReport === true ? "yes" : marker?.fromLabReport === false ? "no" : "unknown";
    case "deletion":
    default:
      // A passport holds what kind of result was found, not how the DNA changed.
      return "unknown";
  }
}

const exonWords = (r) => {
  const [from, to] = String(r).split("-");
  return from === to ? from : `${from} to ${to}`;
};

function exonVerdict(rule, marker) {
  const inRange = (list) => list.some((r) => {
    const [from, to] = r.split("-").map(Number);
    return marker.exon >= from && marker.exon <= to;
  });
  const hasExonRule = rule.exonEx.length || rule.exonIn.length;
  if (typeof marker?.exon !== "number") {
    // An exon rule this passport cannot answer is not a pass. BP: a report with no exon
    // named used to drop the rule and leave the gene reading as a fit.
    if (!hasExonRule) return null;
    const asked = [...rule.exonIn, ...rule.exonEx].map(exonWords).join(", ");
    return { outcome: "unknown", says: `This study has a rule about exon ${asked} in ${rule.gene}, and your report does not name an exon, so the pre-screen cannot tell.` };
  }
  if (rule.exonEx.length && inRange(rule.exonEx)) {
    return { outcome: "listed_as_exclusion", says: `Your report names exon ${marker.exon}, and this study excludes exon ${rule.exonEx.map(exonWords).join(", ")}.` };
  }
  if (rule.exonIn.length && !inRange(rule.exonIn)) {
    return { outcome: "not_in_inclusion", says: `This study includes exon ${rule.exonIn.map(exonWords).join(", ")} only, and your report names exon ${marker.exon}.` };
  }
  if (rule.exonEx.length || rule.exonIn.length) {
    return { outcome: "fits_inclusion", says: `Exon ${marker.exon} is not one this study rules out.` };
  }
  return null;
}

// Words that say how many copies a finding sits on. They qualify the finding beside them.
const ZYGOSITY = ["biallelic", "heterozygous"];

// Reads a list of asks as ONE phrase: every ask has to hold, and any zygosity words in it
// are alternatives of each other. "yes", "no" or "unknown". An empty list answers "no",
// because a phrase with nothing in it asks nothing.
// Where no zygosity word is present the list may be separate exclusions merged from
// separate lines, so the caller falls back to "any one of them is enough".
function groupAnswer(asks, marker) {
  if (!asks.length) return "no";
  const zyg = asks.filter((a) => ZYGOSITY.includes(a));
  if (!zyg.length) {
    const each = asks.map((a) => answersAsk(a, marker));
    if (each.includes("yes")) return "yes";
    return each.includes("unknown") ? "unknown" : "no";
  }
  const answers = asks.filter((a) => !ZYGOSITY.includes(a)).map((a) => answersAsk(a, marker));
  const got = zyg.map((a) => answersAsk(a, marker));
  answers.push(got.includes("yes") ? "yes" : got.includes("unknown") ? "unknown" : "no");
  if (answers.includes("no")) return "no";
  return answers.includes("unknown") ? "unknown" : "yes";
}

// What this study asks of a report, compared with what the visitor's report says.
function variantVerdict(rule, marker) {
  if (!rule.varIn.length && !rule.varEx.length) return null;
  const name = marker?.gene ? `your ${rule.gene} report` : `a ${rule.gene} report`;
  // "biallelic" and "heterozygous" say how many copies a finding is on, so they belong to
  // the finding beside them rather than standing as exclusions of their own. Where one is
  // present the exclusion is read as a single phrase and every word of it has to hold:
  // "two (biallelic) pathogenic variants" does not exclude one pathogenic variant.
  const exGroup = groupAnswer(rule.varEx, marker);
  if (exGroup === "yes") {
    return { outcome: "listed_as_exclusion", says: `This study excludes ${rule.varEx.map(words).join(" and ")} in ${rule.gene}, and ${name} says that is what it found.` };
  }
  // An exclusion this passport cannot answer is not a pass. It is said so plainly,
  // rather than counted as met.
  const openEx = exGroup === "unknown" ? [rule.varEx.map(words).join(" and ")] : [];
  // Where a study names germline and somatic together it means either one, as in
  // "documented variant (tumor or germline)". They are checked as alternatives.
  const sources = rule.varIn.filter((a) => a === "germline" || a === "somatic");
  // "Heterozygous or homozygous pathogenic variants" asks for either number of copies,
  // so the zygosity words are alternatives and the rest of the phrase still has to hold.
  const zyg = rule.varIn.filter((a) => ZYGOSITY.includes(a));
  const asked = rule.varIn.filter((a) => !(sources.length > 1 && sources.includes(a)) && !(zyg.length > 1 && zyg.includes(a)));
  const answers = asked.map((ask) => answersAsk(ask, marker));
  if (zyg.length > 1) {
    const got = zyg.map((a) => answersAsk(a, marker));
    if (!got.includes("yes")) {
      if (got.includes("unknown")) openEx.push(`${zyg.map(words).join(" or ")}`);
      else return { outcome: "not_in_inclusion", says: `This study asks for a ${zyg.map(words).join(" or ")} result in ${rule.gene}, and ${name} does not say either.` };
    }
  }
  if (sources.length > 1) {
    const got = sources.map((a) => answersAsk(a, marker));
    if (!got.includes("yes")) {
      if (got.includes("unknown")) openEx.push(`${sources.join(" or ")}`);
      else return { outcome: "not_in_inclusion", says: `This study asks for a ${sources.join(" or ")} result in ${rule.gene}, and ${name} does not say either.` };
    }
  }
  if (answers.includes("no")) {
    const missed = asked.filter((_, i) => answers[i] === "no");
    return { outcome: "not_in_inclusion", says: `This study asks for ${missed.map(words).join(" and ")} in ${rule.gene}, and ${name} does not say that.` };
  }
  const open = [...asked.filter((_, i) => answers[i] === "unknown"), ...openEx];
  if (open.length) {
    return { outcome: "unknown", says: `This study has a rule about ${open.map(words).join(" and ")} in ${rule.gene}. This passport cannot answer that, so read the study's own criteria or ask the study team.` };
  }
  if (!asked.length) {
    return { outcome: "fits_inclusion", says: `Nothing ${name} says is on this study's list of exclusions for ${rule.gene}.` };
  }
  return { outcome: "fits_inclusion", says: `${name.charAt(0).toUpperCase() + name.slice(1)} says ${asked.map(words).join(" and ")}, which is what this study asks for in ${rule.gene}.` };
}

// How fast a medicine is processed. Null when this study states no such rule.
function phenotypeVerdict(rule, marker) {
  if (!rule.in.length && !rule.ex.length) return null;
  const yours = marker ? visitorTerm(marker.phenotype) : null;
  if (!marker || !yours) {
    return { outcome: "unknown", says: `This study has a ${rule.gene} rule about how fast a medicine is processed, and this passport has no ${rule.gene} result to compare.` };
  }
  if (rule.ex.includes(yours)) {
    return { outcome: "listed_as_exclusion", says: `Your ${rule.gene} result (${marker.phenotype}) is listed under this study's exclusion criteria (${rule.ex.map(words).join(", ")}).` };
  }
  if (rule.in.length && !rule.in.includes(yours)) {
    return { outcome: "not_in_inclusion", says: `This study includes ${rule.gene} ${rule.in.map(words).join(", ")} only, and your result is ${marker.phenotype}.` };
  }
  if (rule.in.includes(yours)) {
    return { outcome: "fits_inclusion", says: `Your ${rule.gene} result (${marker.phenotype}) is one the study includes.` };
  }
  return { outcome: "fits_inclusion", says: `Your ${rule.gene} result (${marker.phenotype}) is not among the types this study excludes.` };
}

// A rule about what a report found, where this passport holds no result for that gene.
function reportRuleUnanswered(rule) {
  if (!rule.varIn.length && !rule.varEx.length && !rule.exonIn.length && !rule.exonEx.length) return null;
  const asked = [...rule.varIn, ...rule.varEx].map(words);
  if (rule.exonIn.length || rule.exonEx.length) asked.push(`exon ${[...rule.exonIn, ...rule.exonEx].map(exonWords).join(", ")}`);
  return { outcome: "unknown", says: `This study asks what a ${rule.gene} report shows (${asked.join(", ")}), and this passport has no ${rule.gene} result.` };
}

export function comparePrescreen(code, markers) {
  const parsed = parsePrescreenCode(code);
  if (!parsed) return { ok: false, reason: "That is not a prescreenCode from TrialNode. Ask TrialNode for the study's gene rules and pass its prescreenCode exactly." };
  const genes = parsed.rules.map((r) => {
    const marker = (markers || []).find((mk) => String(mk.gene).toUpperCase() === r.gene);
    const shown = marker?.report ? REPORT_ANSWERS[marker.report] : marker?.phenotype || "no result in this passport";
    // A gene can carry more than one kind of rule at once: how fast a medicine is
    // processed, what a report found, and which exon it names. Every kind this study
    // states is answered, and the hardest answer stands. Returning on the first kind
    // used to drop the others silently, exclusions included.
    const parts = [
      phenotypeVerdict(r, marker),
      marker ? variantVerdict(r, marker) : reportRuleUnanswered(r),
      marker ? exonVerdict(r, marker) : null,
    ].filter(Boolean);
    if (!parts.length) {
      return { gene: r.gene, yourResult: shown, outcome: "unknown", says: `This study names ${r.gene} without saying what a result has to show, so nothing can be compared.` };
    }
    const worst = parts.find((p) => p.outcome === "listed_as_exclusion")
      || parts.find((p) => p.outcome === "not_in_inclusion")
      || parts.find((p) => p.outcome === "unknown")
      || parts[0];
    // Where several rules speak, every sentence is kept, so the reason shown is the
    // whole of what this study says about the gene and not just its first half.
    const says = parts.length > 1 ? [worst.says, ...parts.filter((p) => p !== worst).map((p) => p.says)].join(" ") : worst.says;
    return { gene: r.gene, yourResult: shown, outcome: worst.outcome, says };
  });
  const out = genes.map((g) => g.outcome);
  const verdict = !genes.length ? "no_gene_rule"
    : out.some((o) => o === "listed_as_exclusion" || o === "not_in_inclusion") ? "gene_rules_not_met"
    : out.includes("unknown") ? "cannot_tell"
    : "gene_rules_met";
  const firstMiss = genes.find((g) => g.outcome === "listed_as_exclusion" || g.outcome === "not_in_inclusion");
  const summary = {
    no_gene_rule: `${parsed.nctId} lists no rule about a gene result, so your result neither includes nor excludes you.`,
    gene_rules_not_met: `By its own gene rules, ${parsed.nctId} does not fit your gene result. ${firstMiss?.says}`,
    cannot_tell: `This passport lacks a result that ${parsed.nctId}'s gene rules need, so the pre-screen cannot tell.`,
    gene_rules_met: `Your gene results fit ${parsed.nctId}'s gene rules. Its other criteria (age, diagnosis, medicines) are for the study team to check.`,
  }[verdict];
  // Bars that decide entry before any gene result does. They are never a verdict here,
  // because nothing in this browser can answer them.
  const BAR_MEANS = {
    a_gene_therapy_already_received: "People who have had a gene therapy before cannot usually join this study.",
    antibodies_to_the_carrier_virus: "A blood test for antibodies to the virus that carries the gene decides entry. It is not on a genetic report.",
    other_treatment_already_received_for_the_same_gene: "A treatment you have already had for the same gene can rule this study out, sometimes only for a set number of months.",
  };
  const barsToAsk = parsed.bars.map((b) => ({ bar: words(b), means: BAR_MEANS[b] || "Only the study team can check this." }));
  return {
    ok: true,
    nctId: parsed.nctId,
    verdict,
    summary,
    genes,
    barsToAsk,
    stillToCheck: (barsToAsk.length
      ? `This study also sets ${barsToAsk.length} ${barsToAsk.length === 1 ? "bar" : "bars"} that nothing in this browser can answer. `
      : "") + "Age, sex and the study's other criteria are on its page; only the study team decides who can join.",
    eligibilityUrl: `https://clinicaltrials.gov/study/${parsed.nctId}#participation-criteria`,
    checkedWhere: "In this browser. Your result was not sent to TrialNode or anywhere else.",
  };
}
