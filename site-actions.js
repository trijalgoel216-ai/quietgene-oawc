import { App, COUNTRIES } from "./script.js";

class SiteActions {
  static registerActions(actions) {
    actions.register({
      name: "get_site_state",
      description: "Read the visitor's local genomic markers, region, sharing policy, active token, version number, and partner directory URL on BioPassport. Call it before answering about the user's genes, privacy settings, or before calling TrialNode.",
      effect: "read",
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: () => App.page.getState(),
    });

    actions.register({
      name: "lookup_drug_gene_guidance",
      description: "Look up what CPIC says about one of the visitor's markers and a medicine, from this site's own table (plain code, not a guess). Give gene as on the marker card, such as CYP2C19, and the drug, such as clopidogrel. Returns found false when the table has no entry.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["gene"],
        properties: {
          gene: { type: "string", maxLength: 20, description: "Gene symbol from the visitor's markers, such as CYP2C19." },
          drug: { type: "string", maxLength: 40, description: "Medicine name in lower case, such as clopidogrel, simvastatin, fluorouracil, citalopram, escitalopram or sertraline." },
          phenotype: { type: "string", maxLength: 40, description: "Optional CPIC phenotype. Leave out to use the visitor's own marker." },
        },
      },
      execute: (args) => App.page.lookupGuidance(args),
    });

    actions.register({
      name: "check_prescreen",
      description: "Compare a study's gene rules with the visitor's markers, in this browser, in code. Pass prescreenCode exactly as TrialNode gave it, such as \"NCT05926271 CYP2C19 in:normal ex:poor,intermediate\". Returns verdict, summary and each gene's outcome. The comparison runs in this browser; no site other than this one is sent it.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["prescreenCode"],
        properties: {
          prescreenCode: { type: "string", maxLength: 300, description: "TrialNode's prescreenCode for one study, copied exactly." },
        },
      },
      execute: (args) => App.page.checkPrescreen(args.prescreenCode),
    });

    actions.register({
      name: "set_search_country",
      description: "Call only when the visitor asks to search trials in another country. Sets the country used for TrialNode searches.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["country"],
        properties: {
          country: { type: "string", enum: COUNTRIES, description: "Country to search trials in." },
        },
      },
      execute: (args) => App.page.setCountry(args.country),
    });

    actions.register({
      name: "set_share_scope",
      description: "Call only when the visitor asks to turn anonymized biomarker sharing on or off. Updates shareAnonymizedMarkers and increments version.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["enabled"],
        properties: {
          enabled: {
            type: "boolean",
            description: "True to allow anonymized biomarker queries, false to pause sharing.",
          },
        },
      },
      execute: (args) => App.page.setShareScope(args.enabled),
    });

    actions.register({
      name: "revoke_passport_access",
      description: "Call only when the visitor explicitly asks to permanently revoke their active BioPassport research token. First call website_get_site_state in this turn to get the current expectedVersion. The browser asks the visitor to confirm.",
      effect: "irreversible",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["expectedVersion"],
        properties: {
          expectedVersion: {
            type: "integer",
            minimum: 1,
            description: "Latest version from website_get_site_state in this turn.",
          },
        },
      },
      execute: (args) => App.page.revokeToken(args),
    });
  }
}

export const registerActions = SiteActions.registerActions;
