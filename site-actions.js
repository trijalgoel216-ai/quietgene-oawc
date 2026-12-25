import { App, COUNTRIES } from "./script.js?v=22";

class SiteActions {
  static registerActions(actions) {
    actions.register({
      name: "get_site_state",
      description: "Read the visitor's local genomic markers, region, sharing policy, active token, version number, and partner directory URL on QuietGene. Call it before answering about the user's genes, privacy settings, or before calling TrialRules.",
      effect: "read",
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: () => {
        const answer = App.page.getState();
        // Which fields went, never their contents: these lines are signed into the
        // receipt, and a receipt is a file somebody may hand to a doctor.
        const genes = (answer.markers || []).map((m) => m.gene).filter(Boolean);
        const fields = [...new Set((answer.markers || []).flatMap((m) => Object.keys(m).filter((k) => k !== "gene" && m[k] != null)))];
        const what = genes.length ? `${genes.length} marker${genes.length === 1 ? "" : "s"} (${genes.join(", ")}; fields: ${fields.join(", ")}) and settings` : "";
        return App.recordModelRead("get_site_state", what, answer);
      },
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
      execute: (args) => {
        const answer = App.page.lookupGuidance(args);
        // The answer carries the visitor's own phenotype whenever it was read from their
        // vault, so it leaves this browser with the rest of the answer.
        return App.recordModelRead("lookup_drug_gene_guidance", answer?.phenotype && `${args.gene} phenotype and its CPIC line`, answer);
      },
    });

    actions.register({
      name: "check_prescreen",
      description: "Compare a study's gene rules with the visitor's markers, in this browser, in code. Pass prescreenCode exactly as TrialRules gave it, such as \"NCT05926271 CYP2C19 in:normal ex:poor,intermediate\". Returns verdict, summary and each gene's outcome. The comparison runs in this browser; no site other than this one is sent it.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["prescreenCode"],
        properties: {
          prescreenCode: { type: "string", maxLength: 600, description: "TrialRules's prescreenCode for one study, copied exactly. The reader accepts up to 600 characters, which is what a study naming twenty genes needs." },
        },
      },
      execute: (args) => {
        const answer = App.page.checkPrescreen(args.prescreenCode);
        const genes = (answer?.genes || []).map((g) => g.gene).join(", ");
        return App.recordModelRead("check_prescreen", answer?.verdict && `${answer.nctId} ${answer.verdict.replace(/_/g, " ")}, read from ${genes || "no gene"}`, answer);
      },
    });

    actions.register({
      name: "set_search_country",
      description: "Call only when the visitor asks to search trials in another country. Sets the country used for TrialRules searches.",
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

    // Pausing narrows what may leave, so the assistant may do it on the visitor's word.
    // Switching sharing back on widens it, and widening what leaves this browser is the
    // visitor's own press, not something the model can be talked into.
    actions.register({
      name: "set_share_scope",
      description: "Call only when the visitor asks to pause anonymized biomarker sharing. This action can only pause it. To turn sharing back on, call website_resume_sharing, which asks the visitor in a dialog.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["enabled"],
        properties: {
          enabled: {
            type: "boolean",
            description: "Must be false. Pauses sharing. Turning sharing on is website_resume_sharing.",
          },
        },
      },
      execute: (args) => App.page.setShareScope(args.enabled),
    });

    actions.register({
      name: "resume_sharing",
      description: "Call only when the visitor asks to turn anonymized biomarker sharing back on. The browser asks the visitor to confirm before anything changes.",
      effect: "irreversible",
      inputSchema: { type: "object", additionalProperties: false, properties: {} },
      execute: () => App.page.resumeSharing(),
    });

    actions.register({
      name: "revoke_passport_access",
      description: "Call only when the visitor explicitly asks to permanently revoke their active QuietGene research token. First call website_get_site_state in this turn to get the current expectedVersion. The browser asks the visitor to confirm.",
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
