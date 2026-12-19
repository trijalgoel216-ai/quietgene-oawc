const STORAGE_KEY = "biopassport_vault_v3";

const CPIC_NOTES = {
  CYP2C19: "CPIC: Poor metabolizer — alternative antiplatelet therapy",
  "BRCA1/2": "NCCN: Baseline hereditary risk",
  APOE: "Standard risk (no CPIC guideline)",
  "HLA-B*57:01": "CPIC: Abacavir hypersensitivity risk",
};

function defaultState() {
  return {
    version: 1,
    patientAlias: "User-8841 (Private Local Identity)",
    privateFullName: "Elena Rossi (NEVER SHARED EXTERNALLY)",
    region: "Italy (Bologna / Milan)",
    markers: [
      { gene: "CYP2C19", genotype: "*2/*2", phenotype: "Poor Metabolizer", isNew: false },
      { gene: "BRCA1/2", genotype: "Wild-Type", phenotype: "Negative", isNew: false },
      { gene: "APOE", genotype: "e3/e3", phenotype: "Standard Risk", isNew: false },
    ],

    shareAnonymizedMarkers: true,
    activeShareToken: "TOK-BIO-2026-994",
    partnerDirectoryUrl: "https://trijalgoel216-ai.github.io/trialnode-oawc",
    lastOutboundPredicate: "None sent yet — waiting for user consent",
    auditEvents: [
      "Vault initialized locally — Name, session token & API key isolated in browser sly_data.",
    ],
  };
}

function loadState() {
  if (typeof localStorage === "undefined") return defaultState();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : defaultState();
  } catch {
    return defaultState();
  }
}

export class App {
  static STATE = loadState();

  static saveState() {
    if (typeof localStorage === "undefined") return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(App.STATE));
    } catch {
      // Ignore storage quota errors
    }
  }

  static showFeedback(text) {
    if (typeof document === "undefined") return;
    const bar = document.querySelector("#feedback-bar");
    if (!bar) return;
    bar.textContent = text;
    bar.style.display = "block";
    clearTimeout(App._fbTimer);
    App._fbTimer = setTimeout(() => {
      bar.style.display = "none";
    }, 5000);
  }

  static logAudit(message) {
    const time = new Date().toLocaleTimeString();
    App.STATE.auditEvents.unshift(`[${time}] ${message}`);
    if (App.STATE.auditEvents.length > 4) {
      App.STATE.auditEvents.pop();
    }
    App.saveState();
    App.render();
  }

  static page = {
    getState() {
      const topGenes = App.STATE.markers.map((m) => m.gene).join(", ");
      App.STATE.lastOutboundPredicate =
        App.STATE.shareAnonymizedMarkers && App.STATE.activeShareToken
          ? JSON.stringify({ eligibleGenes: topGenes, region: "Italy", tokenForwarded: false, identityForwarded: false }, null, 2)
          : "BLOCKED (Sharing Paused or Token Revoked)";
      App.logAudit(
        "Local state read — Identity, token & API key kept in browser sly_data; only approved gene marker + region cross to TrialNode."
      );
      return structuredClone(App.STATE);
    },

    addMarker(gene, genotype, phenotype) {
      if (!gene || !genotype || !phenotype) return;
      App.STATE.markers.forEach((m) => { m.isNew = false; });
      App.STATE.markers.unshift({
        gene: gene.trim(),
        genotype: genotype.trim(),
        phenotype: phenotype.trim(),
        isNew: true,
      });
      App.STATE.version += 1;
      App.logAudit(`Added local marker ${gene.trim()} (${genotype.trim()}) to vault (v${App.STATE.version}).`);
      App.showFeedback(`Added ${gene.trim()} (${genotype.trim()}) to your local vault.`);
    },

    removeMarker(index) {
      const removed = App.STATE.markers.splice(index, 1)[0];
      if (!removed) return;
      App.STATE.version += 1;
      App.logAudit(`Removed local marker ${removed.gene} (v${App.STATE.version}).`);
      App.showFeedback(`Removed ${removed.gene} from your local vault.`);
    },

    setShareScope(enabled) {
      if (typeof enabled !== "boolean") {
        return { ok: false, reason: "enabled must be true or false." };
      }
      if (!App.STATE.activeShareToken && enabled) {
        App.showFeedback("Token was permanently revoked. Click 'Issue Scoped Token' to create a new token.");
        return { ok: false, reason: "Sharing token was permanently revoked. Issue a new scoped token first." };
      }
      App.STATE.shareAnonymizedMarkers = enabled;
      App.STATE.version += 1;
      App.logAudit(
        `Sharing scope set to ${enabled ? "ON (anonymized gene marker + region allowed)" : "PAUSED (external TrialNode calls blocked)"} (v${App.STATE.version}).`
      );
      App.showFeedback(
        enabled
          ? "Anonymized Sharing is now ON — TrialNode trial matching is enabled."
          : "Anonymized Sharing is now PAUSED — External TrialNode requests are blocked."
      );
      return {
        ok: true,
        version: App.STATE.version,
        shareAnonymizedMarkers: App.STATE.shareAnonymizedMarkers,
      };
    },

    issueScopedToken() {
      const rand = Math.floor(1000 + Math.random() * 9000);
      const newToken = `TOK-BIO-2026-${rand}`;
      App.STATE.activeShareToken = newToken;
      App.STATE.shareAnonymizedMarkers = true;
      App.STATE.version += 1;
      App.logAudit(`Issued new scoped research token ${newToken} (v${App.STATE.version}).`);
      App.showFeedback(`Issued new scoped token ${newToken} — Anonymized Sharing is ON.`);
    },

    checkRevoke(args) {
      if (!App.STATE.activeShareToken) {
        return { ok: false, reason: "No active sharing token exists to revoke." };
      }
      if (args.expectedVersion !== App.STATE.version) {
        return {
          ok: false,
          reason: `Passport state changed (expected version ${args.expectedVersion}, current is ${App.STATE.version}). Read state again first.`,
        };
      }
      return {
        ok: true,
        token: App.STATE.activeShareToken,
        region: App.STATE.region,
      };
    },

    revokeToken(args) {
      const check = App.page.checkRevoke(args);
      if (!check.ok) {
        return check;
      }
      const revoked = App.STATE.activeShareToken;
      App.STATE.activeShareToken = null;
      App.STATE.shareAnonymizedMarkers = false;
      App.STATE.version += 1;
      App.STATE.lastOutboundPredicate = "BLOCKED (Token Irreversibly Revoked)";
      App.logAudit(
        `IRREVERSIBLE REVOKE confirmed by user — Token ${revoked} invalidated (v${App.STATE.version}).`
      );
      App.showFeedback(`Token ${revoked} permanently revoked. Click 'Issue Scoped Token' to rotate a fresh token.`);
      return {
        ok: true,
        revokedToken: revoked,
        version: App.STATE.version,
        status: "Irreversibly revoked all external research tokens.",
      };
    },

    async downloadReceipt() {
      const payload = {
        protocol: "Open Agentic Web MVP 0.3",
        callerSite: "BioPassport (Site A)",
        partnerSite: "TrialNode (Site B)",
        timestamp: new Date().toISOString(),
        stateVersion: App.STATE.version,
        sharingEnabled: App.STATE.shareAnonymizedMarkers,
        tokenStatus: App.STATE.activeShareToken ? "ACTIVE (withheld locally)" : "REVOKED",
        privateFieldsKeptLocal: ["privateFullName", "patientAlias", "activeShareToken", "llmApiKey"],
        allowedCrossOriginFields: ["geneSymbol", "countryRegion"],
        auditTrail: App.STATE.auditEvents,
      };
      const raw = JSON.stringify(payload, null, 2);
      let hashHex = "unavailable-in-non-secure-context";
      if (typeof crypto !== "undefined" && crypto.subtle) {
        const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(raw));
        hashHex = Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
      }
      const signedReceipt = JSON.stringify({ ...payload, sha256IntegrityHash: hashHex }, null, 2);
      const blob = new Blob([signedReceipt], { type: "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `biopassport-consent-receipt-v${App.STATE.version}.json`;
      a.click();
      App.showFeedback(`Downloaded signed SHA-256 Consent Receipt (v${App.STATE.version}).`);
    },

    resetDemo() {
      App.STATE = defaultState();
      App.saveState();
      App.render();
      App.showFeedback("Demo vault reset to default state (Token TOK-BIO-2026-994 active, Sharing ON).");
    },
  };

  static render() {
    if (typeof document === "undefined") return;

    const markersEl = document.querySelector("#marker-list");
    if (markersEl) {
      markersEl.innerHTML = App.STATE.markers
        .map((m, idx) => {
          const cpic = CPIC_NOTES[m.gene] || "Local pharmacogenomic marker";
          return `
          <li class="marker-item ${m.isNew ? "is-new" : ""}">
            <button type="button" class="remove-btn" data-remove-idx="${idx}" title="Remove marker">×</button>
            <div class="marker-gene">${m.gene} ${m.isNew ? '<span style="font-size:10px;background:#2563eb;color:#fff;padding:1px 6px;border-radius:999px;">NEW</span>' : ""}</div>
            <div class="marker-meta"><code>${m.genotype}</code> · ${m.phenotype}</div>
            <div class="cpic-tag">${cpic}</div>
          </li>`;
        })
        .join("");
    }

    const pillEl = document.querySelector("#sharing-pill");
    const tokenEl = document.querySelector("#token-status");
    const helpEl = document.querySelector("#sharing-help");
    const toggleBtn = document.querySelector("#toggle-share-btn");
    const issueBtn = document.querySelector("#issue-token-btn");

    const isRevoked = !App.STATE.activeShareToken;
    const isOn = App.STATE.shareAnonymizedMarkers && !isRevoked;

    if (pillEl) {
      pillEl.className = `status-pill ${isRevoked ? "status-revoked" : isOn ? "status-on" : "status-off"}`;
      pillEl.textContent = isRevoked ? "✕ TOKEN REVOKED" : isOn ? "● SHARING ON" : "❚❚ SHARING PAUSED";
    }

    if (tokenEl) {
      tokenEl.textContent = isRevoked
        ? `Token: REVOKED (v${App.STATE.version})`
        : `Active Token: ${App.STATE.activeShareToken} (v${App.STATE.version})`;
    }

    if (helpEl) {
      helpEl.textContent = isRevoked
        ? "External TrialNode matching is locked until you issue a new scoped token."
        : isOn
          ? "Ready: Only anonymized gene symbols + region cross to TrialNode after your consent."
          : "Paused: Outbound TrialNode calls are blocked until you resume sharing.";
    }

    if (toggleBtn) {
      toggleBtn.style.display = isRevoked ? "none" : "inline-block";
      toggleBtn.className = isOn ? "btn-toggle-on" : "btn-toggle-off";
      toggleBtn.textContent = isOn ? "Pause Sharing" : "Resume Sharing";
    }

    if (issueBtn) {
      issueBtn.style.display = isRevoked ? "inline-block" : "none";
    }

    const blockedEl = document.querySelector("#wire-blocked");
    if (blockedEl) {
      blockedEl.textContent =
        "BLOCKED IN BROWSER sly_data:\n" +
        JSON.stringify(
          {
            name: "Elena Rossi",
            alias: App.STATE.patientAlias,
            token: App.STATE.activeShareToken || "REVOKED",
            llmApiKey: "sk-•••• (withheld)",
          },
          null,
          2
        );
    }

    const sentEl = document.querySelector("#wire-sent");
    if (sentEl) {
      sentEl.textContent =
        "ALLOWED CROSS-ORIGIN PAYLOAD:\n" + App.STATE.lastOutboundPredicate;
    }

    const auditEl = document.querySelector("#audit-log");
    if (auditEl) {
      auditEl.innerHTML = App.STATE.auditEvents
        .map((entry) => `<li>${entry}</li>`)
        .join("");
    }
  }
}

function isAssistantIdle() {
  const sendBtn = document.querySelector("#ns-send");
  if (!sendBtn || sendBtn.disabled) return false;
  return sendBtn.textContent.trim().toLowerCase() === "send";
}

function syncBusyState() {
  const idle = isAssistantIdle();
  const busyBadge = document.querySelector("#busy-badge");
  if (busyBadge) busyBadge.style.display = idle ? "none" : "inline-block";
  document.querySelectorAll(".chip[data-prompt]").forEach((chip) => {
    chip.disabled = !idle;
  });
}

if (typeof document !== "undefined") {
  setInterval(syncBusyState, 250);

  const form = document.querySelector("#add-marker-form");
  if (form) {
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const geneEl = document.querySelector("#gene-input");
      const genoEl = document.querySelector("#genotype-input");
      const phenoEl = document.querySelector("#phenotype-input");
      App.page.addMarker(geneEl.value, genoEl.value, phenoEl.value);
      geneEl.value = "";
      genoEl.value = "";
      phenoEl.value = "";
    });
  }

  const markerList = document.querySelector("#marker-list");
  if (markerList) {
    markerList.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-remove-idx]");
      if (btn) {
        App.page.removeMarker(Number(btn.dataset.removeIdx));
      }
    });
  }

  const toggleBtn = document.querySelector("#toggle-share-btn");
  if (toggleBtn) {
    toggleBtn.addEventListener("click", () => {
      App.page.setShareScope(!App.STATE.shareAnonymizedMarkers);
    });
  }

  const issueBtn = document.querySelector("#issue-token-btn");
  if (issueBtn) {
    issueBtn.addEventListener("click", () => {
      App.page.issueScopedToken();
    });
  }

  const receiptBtn = document.querySelector("#export-receipt-btn");
  if (receiptBtn) {
    receiptBtn.addEventListener("click", () => {
      App.page.downloadReceipt();
    });
  }

  const resetBtn = document.querySelector("#reset-demo-btn");
  if (resetBtn) {
    resetBtn.addEventListener("click", () => {
      App.page.resetDemo();
    });
  }

  document.querySelectorAll(".chip[data-prompt]").forEach((chip) => {
    chip.addEventListener("click", () => {
      if (!isAssistantIdle()) {
        App.showFeedback("Assistant is still finishing the current request — wait for the 'Send' button to reappear.");
        return;
      }
      const prompt = chip.dataset.prompt;
      const input = document.querySelector("#ns-input");
      const sendBtn = document.querySelector("#ns-send");
      if (!input || !sendBtn) return;
      input.value = prompt;
      input.dispatchEvent(new Event("input", { bubbles: true }));
      sendBtn.click();
      syncBusyState();
    });
  });
}

App.render();
