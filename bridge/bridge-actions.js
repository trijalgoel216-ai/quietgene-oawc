import { App } from "../script.js";

class BridgeActions {
  static registerActions(actions) {
    actions.register({
      name: "get_site_state",
      description: "Read public BioPassport protocol capabilities and supported gene panels (excludes private user identity and tokens).",
      effect: "read",
      availability: "bridge",
      callerOrigins: ["*"],
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: () => ({
        siteName: "BioPassport Genomics Vault",
        supportedPanels: ["CYP2C19", "BRCA1/2", "APOE"],
        privacyModel: "Zero-leak local sly_data vault; private identity never leaves caller origin.",
      }),
    });
  }
}

export const registerActions = BridgeActions.registerActions;
