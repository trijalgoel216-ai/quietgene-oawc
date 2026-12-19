import { App } from "./script.js";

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
