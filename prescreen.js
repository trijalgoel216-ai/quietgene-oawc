// Reads a study's own eligibility text and lists its rules about gene results. The same
// module runs on TrialNode (which shares the rules with any site) and here, where the
// guided demo reads them without a key. Only a public NCT ID is ever needed.

// Pharmacogenes and other genes that trials select people by.
export const GENES = [
  "CYP2C19", "CYP2D6", "CYP2C9", "CYP3A5", "CYP3A4", "CYP2B6", "SLCO1B1", "VKORC1",
  "DPYD", "TPMT", "NUDT15", "UGT1A1", "HLA-B", "HLA-A", "G6PD", "NAT2", "ABCG2",
  "BRCA1", "BRCA2", "APOE",
];

const GENE_RE = new RegExp(`\\b(${GENES.map((g) => g.replace("-", "[- ]?")).join("|")})\\b`, "gi");

// Words that make a line a rule about a gene RESULT, not about drugs that act on a gene.
const RESULT_WORDS = /metaboli[sz]er|function|genotype|carrier|allele|variant|mutation|\*\d+/i;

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

// Where each phenotype's own words sit in the line, for the nearest-gene rule above.
const PHENOTYPE_WORD = {
  ultrarapid: "ultra", rapid: "rapid", normal: "normal", intermediate: "intermediate",
  poor: "poor", "decreased function": "decreased", "increased function": "increased",
};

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

// The rules about gene results, per section, with the study's own words.
export function geneticRules(criteria) {
  const sections = splitSections(criteria);
  const rules = [];
  const otherMentions = [];
  for (const [section, body] of Object.entries(sections)) {
    for (const raw of body.split(/\n+/)) {
      const line = cleanLine(raw);
      if (!line) continue;
      const hits = [...line.matchAll(GENE_RE)].map((g) => ({ gene: g[1].toUpperCase().replace(/^HLA ?/, "HLA-"), at: g.index }));
      if (!hits.length) continue;
      const genes = [...new Set(hits.map((h) => h.gene))];
      const phenotypes = phenotypesIn(line);
      const alleles = [...new Set(line.match(/\*\d+[A-Z]?/g) || [])];
      if (!RESULT_WORDS.test(line) || (!phenotypes.length && !alleles.length)) {
        otherMentions.push({ genes, section, text: line.slice(0, 200) });
        continue;
      }
      // One line can name several genes ("DPYD variants ... UGT1A1 genotyping"). A result
      // belongs to the gene nearest to the words that state it, not to every gene named.
      const owner = (needle) => {
        const at = line.toLowerCase().indexOf(needle);
        if (at < 0 || hits.length === 1) return hits[0].gene;
        return hits.reduce((best, h) => (Math.abs(h.at - at) < Math.abs(best.at - at) ? h : best), hits[0]).gene;
      };
      const perGene = new Map();
      const add = (gene, key, value) => {
        const e = perGene.get(gene) || { phenotypes: new Set(), alleles: new Set() };
        e[key].add(value);
        perGene.set(gene, e);
      };
      for (const p of phenotypes) add(owner(PHENOTYPE_WORD[p] || p), "phenotypes", p);
      for (const a of alleles) add(owner(a.toLowerCase()), "alleles", a);
      for (const [gene, e] of perGene) rules.push({ gene, section, phenotypes: [...e.phenotypes], alleles: [...e.alleles], text: line.slice(0, 200) });
      for (const gene of genes) if (!perGene.has(gene)) otherMentions.push({ genes: [gene], section, text: line.slice(0, 200) });
    }
  }
  return { rules, otherMentions };
}

// One short line the visitor's own site can check, such as
// "NCT05926271 CYP2C19 in:normal,rapid,ultrarapid ex:poor,intermediate".
export function prescreenCode(nctId, rules) {
  const byGene = new Map();
  for (const r of rules) {
    if (!r.phenotypes.length) continue;
    const g = byGene.get(r.gene) || { in: new Set(), ex: new Set() };
    for (const p of r.phenotypes) g[r.section === "inclusion" ? "in" : "ex"].add(p.replace(/ /g, "_"));
    byGene.set(r.gene, g);
  }
  const parts = [...byGene].map(([gene, g]) =>
    [gene, g.in.size ? `in:${[...g.in].join(",")}` : "", g.ex.size ? `ex:${[...g.ex].join(",")}` : ""].filter(Boolean).join(" "));
  return [nctId, ...parts].join(" ; ").replace(" ; ", " ");
}

export function readStudy(study) {
  const p = study?.protocolSection || {};
  const id = p.identificationModule?.nctId || "";
  const elig = p.eligibilityModule || {};
  const { rules, otherMentions } = geneticRules(elig.eligibilityCriteria);
  const ages = [elig.minimumAge, elig.maximumAge].filter(Boolean);
  return {
    nctId: id,
    title: p.identificationModule?.briefTitle || "",
    status: p.statusModule?.overallStatus || "",
    age: ages.length === 2 ? `${ages[0]} to ${ages[1]}` : elig.minimumAge ? `${elig.minimumAge} or older` : elig.maximumAge ? `up to ${elig.maximumAge}` : "not listed",
    sex: elig.sex === "FEMALE" ? "women only" : elig.sex === "MALE" ? "men only" : "all",
    geneticRules: rules,
    otherGeneMentions: otherMentions,
    prescreenCode: prescreenCode(id, rules),
    hasGeneticRule: rules.some((r) => r.phenotypes.length),
    eligibilityUrl: `https://clinicaltrials.gov/study/${id}#participation-criteria`,
  };
}

// ---- The visitor's side: compare a prescreenCode with the markers in this browser. ----

const KNOWN = new Set(["poor", "intermediate", "normal", "rapid", "ultrarapid", "decreased_function", "increased_function"]);

// "Poor Metabolizer" -> "poor", "Decreased Function" -> "decreased_function".
export function visitorTerm(phenotype) {
  const t = String(phenotype || "").toLowerCase().replace(/ultra[- ]?rapid/, "ultrarapid");
  if (/decreased function|reduced function/.test(t)) return "decreased_function";
  if (/increased function/.test(t)) return "increased_function";
  for (const w of ["ultrarapid", "rapid", "intermediate", "poor", "normal", "extensive"]) {
    if (new RegExp(`\\b${w}\\b`).test(t)) return w === "extensive" ? "normal" : w;
  }
  return null;
}

// Strict reading of a code such as "NCT05926271 CYP2C19 in:normal,rapid ex:poor".
// It is a partner's text, so anything outside this shape is refused.
export function parsePrescreenCode(code) {
  const text = String(code || "").trim();
  const m = /^(NCT\d{8})(?:\s+(.*))?$/.exec(text);
  if (!m || text.length > 300) return null;
  const rules = [];
  for (const seg of (m[2] || "").split(/\s*;\s*/).filter(Boolean)) {
    const parts = seg.trim().split(/\s+/);
    const gene = parts.shift()?.toUpperCase();
    if (!GENES.includes(gene)) return null;
    const rule = { gene, in: [], ex: [] };
    for (const p of parts) {
      const pm = /^(in|ex):([a-z_,]+)$/.exec(p);
      if (!pm) return null;
      const terms = pm[2].split(",");
      if (terms.some((x) => !KNOWN.has(x))) return null;
      rule[pm[1]].push(...terms);
    }
    rules.push(rule);
  }
  return { nctId: m[1], rules };
}

export function comparePrescreen(code, markers) {
  const parsed = parsePrescreenCode(code);
  if (!parsed) return { ok: false, reason: "That is not a prescreenCode from TrialNode. Ask TrialNode for the study's gene rules and pass its prescreenCode exactly." };
  const genes = parsed.rules.map((r) => {
    const marker = (markers || []).find((mk) => String(mk.gene).toUpperCase() === r.gene);
    const yours = marker ? visitorTerm(marker.phenotype) : null;
    const words = (t) => t.replace(/_/g, " ");
    if (!marker || !yours) {
      return { gene: r.gene, yourResult: marker ? marker.phenotype : "no result in this passport", outcome: "unknown", says: `This study has a ${r.gene} rule, and this passport has no ${r.gene} result to compare.` };
    }
    if (r.ex.includes(yours)) {
      return { gene: r.gene, yourResult: marker.phenotype, outcome: "listed_as_exclusion", says: `Your ${r.gene} result (${marker.phenotype}) is listed under this study's exclusion criteria (${r.ex.map(words).join(", ")}).` };
    }
    if (r.in.length && !r.in.includes(yours)) {
      return { gene: r.gene, yourResult: marker.phenotype, outcome: "not_in_inclusion", says: `This study includes ${r.gene} ${r.in.map(words).join(", ")} only, and your result is ${marker.phenotype}.` };
    }
    if (r.in.includes(yours)) {
      return { gene: r.gene, yourResult: marker.phenotype, outcome: "fits_inclusion", says: `Your ${r.gene} result (${marker.phenotype}) is one the study includes.` };
    }
    return { gene: r.gene, yourResult: marker.phenotype, outcome: "fits_inclusion", says: `Your ${r.gene} result (${marker.phenotype}) is not among the types this study excludes.` };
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
  return {
    ok: true,
    nctId: parsed.nctId,
    verdict,
    summary,
    genes,
    stillToCheck: "Age, sex and the study's other criteria are on its page; only the study team decides who can join.",
    eligibilityUrl: `https://clinicaltrials.gov/study/${parsed.nctId}#participation-criteria`,
    checkedWhere: "In this browser. Your result was not sent to TrialNode or anywhere else.",
  };
}
