// Actions BioPassport shares with other sites. They read only public CPIC rules in code:
// no caller ever reaches this browser's vault, name, token or markers.
import { cpicRule, CPIC_GENES, DRUG_GENE_RULES } from "../cpic.js";

class BridgeActions {
  static registerActions(actions) {
    actions.register({
      name: "get_site_state",
      description: "Read what BioPassport offers other sites: the CPIC gene-drug pairs its table covers and its privacy model. Holds no visitor data.",
      effect: "read",
      availability: "bridge",
      callerOrigins: ["*"],
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: () => ({
        siteName: "BioPassport",
        genesCovered: CPIC_GENES,
        pairsCovered: DRUG_GENE_RULES.map((r) => `${r.gene} ${r.phenotype} + ${r.drug}`),
        privacyModel: "Callers get public CPIC rules only. A visitor's markers, name and keys stay in their own browser on BioPassport.",
        siteUrl: "https://trijalgoel216-ai.github.io/biopassport-oawc/",
      }),
    });

    actions.register({
      name: "lookup_drug_gene_guidance",
      description: "Look up what CPIC says for a gene, a phenotype and a medicine, from BioPassport's table in plain code. Give the phenotype in CPIC words, such as poor metabolizer or decreased function. Returns found false when the table has no entry.",
      effect: "read",
      availability: "bridge",
      callerOrigins: ["*"],
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["gene", "phenotype"],
        properties: {
          gene: { type: "string", maxLength: 20, description: "Gene symbol, such as CYP2C19 or SLCO1B1." },
          phenotype: { type: "string", maxLength: 40, description: "CPIC phenotype, such as intermediate metabolizer or decreased function." },
          drug: { type: "string", maxLength: 40, description: "Medicine in lower case, such as clopidogrel, simvastatin, fluorouracil, citalopram, escitalopram or sertraline." },
        },
      },
      execute: (args) => cpicRule(args.gene, args.phenotype, args.drug),
    });
  }
}

export const registerActions = BridgeActions.registerActions;
