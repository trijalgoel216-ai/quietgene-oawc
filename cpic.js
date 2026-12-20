// cpic.js: drug-gene rules and a raw DNA file reader, in plain code with no page access.
// Every rule is copied from its CPIC source (checked 19 Dec 2026); "…" marks words left
// out between quoted sentences of one table cell. Anything not in this
// table gets "no entry", never a guess. Information only: no prescribing.

const CLOPIDOGREL = {
  indication: "in acute coronary syndrome or PCI",
  source: "CPIC Guideline for CYP2C19 Genotype and Clopidogrel Therapy: 2022 Update (ACS/PCI, Table 2)",
  url: "https://pmc.ncbi.nlm.nih.gov/articles/PMC9287492/",
};
const STATINS = {
  indication: "in adults on statin therapy",
  source: "CPIC Guideline for SLCO1B1, ABCG2 and CYP2C9 Genotypes and Statin-Associated Musculoskeletal Symptoms, 2022 (Table 2)",
  url: "https://pmc.ncbi.nlm.nih.gov/articles/PMC9035072/",
};

const DPYD = {
  indication: "before a fluorouracil or capecitabine regimen",
  source: "CPIC Guideline for Dihydropyrimidine Dehydrogenase Genotype and Fluoropyrimidine Dosing: 2017 Update (Table 2)",
  url: "https://pmc.ncbi.nlm.nih.gov/articles/PMC5760397/",
};

const SSRIS = {
  indication: "when starting one of these antidepressants",
  source: "CPIC Guideline for CYP2D6, CYP2C19, CYP2B6, SLC6A4, and HTR2A Genotypes and Serotonin Reuptake Inhibitor Antidepressants, 2023 (Table 3)",
  url: "https://files.cpicpgx.org/data/guideline/publication/serotonin_reuptake_inhibitor_antidepressants/2023/37032427.pdf",
};

export const DRUG_GENE_RULES = [
  { gene: "CYP2C19", phenotype: "ultrarapid metabolizer", drug: "clopidogrel", strength: "strong", ...CLOPIDOGREL,
    guidance: "If considering clopidogrel, use at standard dose (75 mg/day)." },
  { gene: "CYP2C19", phenotype: "rapid metabolizer", drug: "clopidogrel", strength: "strong", ...CLOPIDOGREL,
    guidance: "If considering clopidogrel, use at standard dose (75 mg/day)." },
  { gene: "CYP2C19", phenotype: "normal metabolizer", drug: "clopidogrel", strength: "strong", ...CLOPIDOGREL,
    guidance: "If considering clopidogrel, use at standard dose (75 mg/day)." },
  { gene: "CYP2C19", phenotype: "intermediate metabolizer", drug: "clopidogrel", strength: "strong", ...CLOPIDOGREL,
    guidance: "Avoid standard dose (75 mg) clopidogrel if possible. Use prasugrel or ticagrelor at standard dose if no contraindication." },
  { gene: "CYP2C19", phenotype: "poor metabolizer", drug: "clopidogrel", strength: "strong", ...CLOPIDOGREL,
    guidance: "Avoid clopidogrel if possible. Use prasugrel or ticagrelor at standard dose if no contraindication." },
  { gene: "SLCO1B1", phenotype: "normal function", drug: "simvastatin", strength: "strong", ...STATINS,
    guidance: "Prescribe desired starting dose and adjust doses based on disease-specific guidelines (CPIC row for all statins)." },
  { gene: "SLCO1B1", phenotype: "decreased function", drug: "simvastatin", strength: "strong", ...STATINS,
    guidance: "Prescribe an alternative statin depending on the desired potency. If simvastatin therapy is warranted, limit dose to under 20 mg/day." },
  { gene: "SLCO1B1", phenotype: "poor function", drug: "simvastatin", strength: "strong", ...STATINS,
    guidance: "Prescribe an alternative statin depending on the desired potency." },
  { gene: "CYP2C19", phenotype: "ultrarapid metabolizer", drug: "citalopram", strength: "strong", ...SSRIS,
    guidance: "Consider a clinically appropriate alternative antidepressant not predominantly metabolized by CYP2C19. … If citalopram or escitalopram are clinically appropriate, and adequate efficacy is not achieved at standard maintenance dosing, consider titrating to a higher maintenance dose." },
  { gene: "CYP2C19", phenotype: "rapid metabolizer", drug: "citalopram", strength: "optional", ...SSRIS,
    guidance: "Initiate therapy with recommended starting dose. … If patient does not adequately respond to recommended maintenance dosing, consider titrating to a higher maintenance dose." },
  { gene: "CYP2C19", phenotype: "normal metabolizer", drug: "citalopram", strength: "strong", ...SSRIS,
    guidance: "Initiate therapy with recommended starting dose." },
  { gene: "CYP2C19", phenotype: "intermediate metabolizer", drug: "citalopram", strength: "moderate", ...SSRIS,
    guidance: "Initiate therapy with recommended starting dose. … Consider a slower titration schedule and lower maintenance dose than normal metabolizers." },
  { gene: "CYP2C19", phenotype: "poor metabolizer", drug: "citalopram", strength: "strong", ...SSRIS,
    guidance: "Consider a clinically appropriate antidepressant not predominantly metabolized by CYP2C19. … If citalopram or escitalopram are clinically appropriate, consider a lower starting dose, slower titration schedule, and 50% reduction of the standard maintenance dose." },
  { gene: "CYP2C19", phenotype: "ultrarapid metabolizer", drug: "escitalopram", strength: "strong", ...SSRIS,
    guidance: "Consider a clinically appropriate alternative antidepressant not predominantly metabolized by CYP2C19. … If citalopram or escitalopram are clinically appropriate, and adequate efficacy is not achieved at standard maintenance dosing, consider titrating to a higher maintenance dose." },
  { gene: "CYP2C19", phenotype: "rapid metabolizer", drug: "escitalopram", strength: "optional", ...SSRIS,
    guidance: "Initiate therapy with recommended starting dose. … If patient does not adequately respond to recommended maintenance dosing, consider titrating to a higher maintenance dose." },
  { gene: "CYP2C19", phenotype: "normal metabolizer", drug: "escitalopram", strength: "strong", ...SSRIS,
    guidance: "Initiate therapy with recommended starting dose." },
  { gene: "CYP2C19", phenotype: "intermediate metabolizer", drug: "escitalopram", strength: "moderate", ...SSRIS,
    guidance: "Initiate therapy with recommended starting dose. … Consider a slower titration schedule and lower maintenance dose than normal metabolizers." },
  { gene: "CYP2C19", phenotype: "poor metabolizer", drug: "escitalopram", strength: "strong", ...SSRIS,
    guidance: "Consider a clinically appropriate antidepressant not predominantly metabolized by CYP2C19. … If citalopram or escitalopram are clinically appropriate, consider a lower starting dose, slower titration schedule, and 50% reduction of the standard maintenance dose." },
  { gene: "CYP2C19", phenotype: "ultrarapid metabolizer", drug: "sertraline", strength: "strong", ...SSRIS,
    guidance: "Initiate therapy with recommended starting dose." },
  { gene: "CYP2C19", phenotype: "rapid metabolizer", drug: "sertraline", strength: "strong", ...SSRIS,
    guidance: "Initiate therapy with recommended starting dose." },
  { gene: "CYP2C19", phenotype: "normal metabolizer", drug: "sertraline", strength: "strong", ...SSRIS,
    guidance: "Initiate therapy with recommended starting dose." },
  { gene: "CYP2C19", phenotype: "intermediate metabolizer", drug: "sertraline", strength: "moderate", ...SSRIS,
    guidance: "Initiate therapy with recommended starting dose. … Consider a slower titration schedule and lower maintenance dose than CYP2C19 normal metabolizers." },
  { gene: "CYP2C19", phenotype: "poor metabolizer", drug: "sertraline", strength: "moderate", ...SSRIS,
    guidance: "Consider a lower starting dose, slower titration schedule, and 50% reduction of standard maintenance dose … or select a clinically appropriate alternative antidepressant not predominantly metabolized by CYP2C19." },
  { gene: "DPYD", phenotype: "normal metabolizer", drug: "fluorouracil", strength: "strong", ...DPYD,
    guidance: "Based on genotype, there is no indication to change dose or therapy. Use label-recommended dosage and administration." },
  { gene: "DPYD", phenotype: "intermediate metabolizer", drug: "fluorouracil", strength: "strong", ...DPYD,
    guidance: "Reduce starting dose based on activity score followed by titration of dose based on toxicity … At activity score 1, reduce dose by 50%; at activity score 1.5, reduce dose by 25% to 50%. (CPIC calls the activity score 1.5 row moderate.)" },
  { gene: "DPYD", phenotype: "poor metabolizer", drug: "fluorouracil", strength: "strong", ...DPYD,
    guidance: "Avoid use of 5-fluorouracil or 5-fluorouracil prodrug-based regimens. … At activity score 0.5, if no suitable alternative exists, 5-fluorouracil should be administered at a strongly reduced dose with early therapeutic drug monitoring." },
  { gene: "HLA-B*57:01", phenotype: "positive", drug: "abacavir", strength: "strong",
    source: "CPIC guideline for HLA-B genotype and abacavir", url: "https://cpicpgx.org/guidelines/",
    guidance: "Abacavir is not recommended (hypersensitivity risk)." },
];

export const CPIC_GENES = [...new Set(DRUG_GENE_RULES.map((r) => r.gene))];

const NOTE = "Information only. Any change to a medicine is decided by the prescribing doctor.";

// The rule for one gene, phenotype and (optional) drug, matched exactly.
export function cpicRule(gene, phenotype, drug) {
  const g = String(gene || "").trim().toUpperCase();
  const p = String(phenotype || "").trim().toLowerCase();
  const d = String(drug || "").trim().toLowerCase();
  const rule = DRUG_GENE_RULES.find((r) => r.gene.toUpperCase() === g && r.phenotype === p && (!d || r.drug === d));
  if (!rule) {
    return {
      ok: true, found: false, gene: gene || null, phenotype: phenotype || null, drug: drug || null,
      guidance: "This site's CPIC table has no entry for this gene, result and drug. Ask a pharmacist or doctor; CPIC's guideline list is at cpicpgx.org/guidelines.",
      tableCovers: DRUG_GENE_RULES.map((r) => `${r.gene} ${r.phenotype} + ${r.drug}`),
      note: NOTE,
    };
  }
  return {
    ok: true, found: true, gene: rule.gene, phenotype: rule.phenotype, drug: rule.drug,
    guidance: rule.guidance, strength: rule.strength, indication: rule.indication,
    source: rule.source, sourceUrl: rule.url, note: NOTE,
  };
}

// The rule for the visitor's own marker.
export function lookupDrugGene(gene, drug, markers = [], phenotype = null) {
  if (phenotype) return cpicRule(gene, phenotype, drug);
  const g = String(gene || "").trim().toUpperCase();
  const marker = markers.find((m) => m.gene.toUpperCase() === g);
  if (!marker) return { ok: false, reason: `No ${gene || "such"} marker is in this vault.` };
  const result = cpicRule(marker.gene, marker.phenotype, drug);
  return { ...result, genotype: marker.genotype };
}

// ---- Raw DNA file reader (23andMe and AncestryDNA text exports) ----
// Positions read, all on the plus strand as both companies report them:
//   rs4244285 A = CYP2C19*2 (no function), rs4986893 A = CYP2C19*3 (no function),
//   rs12248560 T = CYP2C19*17 (increased function), rs4149056 C = SLCO1B1 c.521T>C.
export const TARGET_SNPS = {
  rs4244285: { gene: "CYP2C19", allele: "A", star: "*2", kind: "no" },
  rs4986893: { gene: "CYP2C19", allele: "A", star: "*3", kind: "no" },
  rs12248560: { gene: "CYP2C19", allele: "T", star: "*17", kind: "increased" },
  rs4149056: { gene: "SLCO1B1", allele: "C", star: "521C", kind: "decreased" },
};

// Read only the target positions. Everything else in the file is skipped and never kept.
export function readRawGenotypes(text) {
  const found = {};
  for (const line of String(text).split(/\r?\n/)) {
    if (!line || line.startsWith("#") || /^rsid\b/i.test(line)) continue;
    const cols = line.trim().split(/\s+/);
    const rsid = cols[0];
    if (!Object.hasOwn(TARGET_SNPS, rsid)) continue;
    // 23andMe: rsid chrom pos GT ; AncestryDNA: rsid chrom pos allele1 allele2
    const gt = cols.length >= 5 ? `${cols[3]}${cols[4]}` : String(cols[3] || "");
    if (/^[ACGT]{2}$/i.test(gt)) found[rsid] = gt.toUpperCase();
  }
  return found;
}

function count(gt, allele) {
  return gt ? [...gt].filter((a) => a === allele).length : 0;
}

// Turn the target genotypes into CPIC phenotypes. Unphased SNP data, so the diplotype is
// the usual inference; a clinical test can differ (CPIC notes rare variants are missed).
export function callFromGenotypes(found) {
  const markers = [];
  const missing = Object.keys(TARGET_SNPS).filter((rs) => !found[rs]);
  const c2 = found.rs4244285, c3 = found.rs4986893, c17 = found.rs12248560;
  if (c2 && c17) {
    const noFn = count(c2, "A") + count(c3, "A");
    const inc = count(c17, "T");
    const noStars = [...Array(count(c2, "A")).fill("*2"), ...Array(count(c3, "A")).fill("*3")];
    let phenotype;
    let diplotype;
    if (noFn >= 2) {
      phenotype = "Poor Metabolizer";
      diplotype = noStars.slice(0, 2).join("/");
    } else if (noFn === 1) {
      phenotype = "Intermediate Metabolizer";
      diplotype = inc >= 1 ? `${noStars[0]}/*17` : `*1/${noStars[0]}`;
    } else if (inc === 2) {
      phenotype = "Ultrarapid Metabolizer";
      diplotype = "*17/*17";
    } else if (inc === 1) {
      phenotype = "Rapid Metabolizer";
      diplotype = "*1/*17";
    } else {
      phenotype = "Normal Metabolizer";
      diplotype = "*1/*1";
    }
    markers.push({ gene: "CYP2C19", genotype: diplotype, phenotype, isNew: true, fromFile: true });
  }
  if (found.rs4149056) {
    const c = count(found.rs4149056, "C");
    const phenotype = c === 2 ? "Poor Function" : c === 1 ? "Decreased Function" : "Normal Function";
    markers.push({ gene: "SLCO1B1", genotype: `rs4149056 ${found.rs4149056[0]};${found.rs4149056[1]}`, phenotype, isNew: true, fromFile: true });
  }
  return { markers, missing };
}
