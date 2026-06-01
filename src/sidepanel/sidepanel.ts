import type { AuditCompleteMessage, AuditProgressMessage, AuditReport, Settings, StartAuditMessage } from "@shared/types";
import { DEFAULT_SETTINGS } from "@shared/constants";
import { formatDateTime, hostFromUrl } from "@shared/utils";
import { getSettings, saveSettings } from "@config/settings";
import { renderScoreGauge } from "./components/ScoreGauge";
import { renderLeadScoreCard } from "./components/LeadScoreCard";
import { renderIssuesList } from "./components/IssuesList";
import { renderTechStack } from "./components/TechStackBadges";
import { setOutreach } from "./components/OutreachPanel";

const state = {
    tabId: 0,
    url: "",
    report: null as AuditReport | null,
    settings: DEFAULT_SETTINGS as Settings
};

const elements = {
    status: document.getElementById("status") as HTMLElement,
    siteUrl: document.getElementById("site-url") as HTMLElement,
    favicon: document.getElementById("site-favicon") as HTMLImageElement,
    runAudit: document.getElementById("run-audit") as HTMLButtonElement,
    downloadPdf: document.getElementById("download-pdf") as HTMLButtonElement,
    scoreGauge: document.getElementById("score-gauge") as HTMLElement,
    leadTier: document.getElementById("lead-tier") as HTMLElement,
    metricPerformance: document.getElementById("metric-performance") as HTMLElement,
    metricSeo: document.getElementById("metric-seo") as HTMLElement,
    metricUx: document.getElementById("metric-ux") as HTMLElement,
    metricAccessibility: document.getElementById("metric-accessibility") as HTMLElement,
    executiveSummary: document.getElementById("executive-summary") as HTMLElement,
    issuesCritical: document.getElementById("issues-critical") as HTMLElement,
    issuesMedium: document.getElementById("issues-medium") as HTMLElement,
    issuesQuick: document.getElementById("issues-quick") as HTMLElement,
    techStack: document.getElementById("tech-stack") as HTMLElement,
    techInsights: document.getElementById("tech-insights") as HTMLElement,
    leadCard: document.getElementById("lead-card") as HTMLElement,
    painSignals: document.getElementById("pain-signals") as HTMLElement,
    poweredBy: document.getElementById("powered-by") as HTMLElement,
    auditTimestamp: document.getElementById("audit-timestamp") as HTMLElement,
    settingsPanel: document.getElementById("settings-panel") as HTMLElement,
    openSettings: document.getElementById("open-settings") as HTMLButtonElement,
    settingsClose: document.getElementById("settings-close") as HTMLButtonElement,
    settingsSave: document.getElementById("settings-save") as HTMLButtonElement,
    settingsClear: document.getElementById("settings-clear") as HTMLButtonElement,
    settingsApiKey: document.getElementById("settings-api-key") as HTMLInputElement,
    settingsPsiKey: document.getElementById("settings-psi-key") as HTMLInputElement,
    settingsAgency: document.getElementById("settings-agency") as HTMLInputElement,
    settingsAccent: document.getElementById("settings-accent") as HTMLInputElement,
    settingsModel: document.getElementById("settings-model") as HTMLSelectElement,
    settingsAiAssist: document.getElementById("settings-ai-assist") as HTMLInputElement,
    settingsLighthouse: document.getElementById("settings-lighthouse") as HTMLInputElement,
    settingsAuto: document.getElementById("settings-auto") as HTMLInputElement
};

const setStatus = (text: string, type: "loading" | "ready" | "error" = "loading"): void => {
    elements.status.textContent = text;
    elements.status.className = `status status--${type}`;
};

const setLeadTier = (tier: string): void => {
    elements.leadTier.textContent = tier;
    elements.leadTier.className = `badge ${tier.toLowerCase()}`;
};

const renderReport = (report: AuditReport): void => {
    elements.scoreGauge.innerHTML = renderScoreGauge(report.leadScore.conversionProbability);
    setLeadTier(report.leadScore.leadTier);
    elements.metricPerformance.textContent = report.performance.lighthouseScore?.toString() || "-";
    elements.metricSeo.textContent = report.performance.seoScore?.toString() || "-";
    elements.metricUx.textContent = report.leadScore.icpFitScore.toString();
    elements.metricAccessibility.textContent = report.performance.accessibilityScore?.toString() || "-";
    elements.executiveSummary.textContent = report.aiReport?.executiveSummary || report.warnings[0] || "-";

    renderIssuesList(report.aiReport, report.rawIssues, elements.issuesCritical, elements.issuesMedium, elements.issuesQuick);
    elements.techStack.innerHTML = renderTechStack(report.techStack);
    elements.techInsights.textContent = report.aiReport?.techStackInsights || "-";
    elements.leadCard.innerHTML = renderLeadScoreCard(report.leadScore);
    elements.painSignals.innerHTML = report.leadScore.painSignals
        .map((signal) => `<li>${signal}</li>`)
        .join("");
    setOutreach(report.aiReport);
    elements.auditTimestamp.textContent = `Audited ${formatDateTime(report.auditedAt)}`;
    elements.downloadPdf.disabled = false;
};

const getActiveTab = async (): Promise<void> => {
    const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
    if (!tab?.id || !tab.url) {
        setStatus("No active tab", "error");
        return;
    }
    state.tabId = tab.id;
    state.url = tab.url;
    elements.siteUrl.textContent = hostFromUrl(tab.url);
    elements.favicon.src = tab.favIconUrl || "";
};

const startAudit = async (force = false): Promise<void> => {
    await getActiveTab();
    if (!state.tabId || !state.url) {
        setStatus("No active tab", "error");
        return;
    }
    setStatus("Analyzing...", "loading");
    const message: StartAuditMessage = { type: "START_AUDIT", tabId: state.tabId, url: state.url, force };
    await chrome.runtime.sendMessage(message);
};

const updateSettingsForm = (settings: Settings): void => {
    elements.settingsApiKey.value = settings.apiKey || "";
    elements.settingsPsiKey.value = settings.pageSpeedApiKey || "";
    elements.settingsAgency.value = settings.agencyName || "";
    elements.settingsAccent.value = settings.accentColor || "";
    elements.settingsModel.value = settings.openAiModel;
    elements.settingsAiAssist.checked = settings.aiAssist;
    elements.settingsLighthouse.checked = settings.includeLighthouse;
    elements.settingsAuto.checked = settings.autoAudit;
    elements.poweredBy.textContent = `Powered by ${settings.agencyName}`;
    document.documentElement.style.setProperty("--accent", settings.accentColor || "#6366f1");
};

const bindTabs = (): void => {
    document.querySelectorAll(".tab").forEach((tab) => {
        tab.addEventListener("click", () => {
            document.querySelectorAll(".tab").forEach((item) => item.classList.remove("is-active"));
            document.querySelectorAll(".tab-panel").forEach((item) => item.classList.remove("is-active"));
            tab.classList.add("is-active");
            const target = document.getElementById(`tab-${tab.getAttribute("data-tab")}`);
            target?.classList.add("is-active");
        });
    });
};

const bindOutreachCopy = (): void => {
    document.querySelectorAll("[data-copy]").forEach((button) => {
        button.addEventListener("click", async () => {
            const type = (button as HTMLElement).dataset.copy;
            const value = type === "email"
                ? `Subject: ${(document.getElementById("email-subject") as HTMLInputElement).value}\n\n${(document.getElementById("email-body") as HTMLTextAreaElement).value}`
                : type === "linkedin"
                    ? (document.getElementById("linkedin-body") as HTMLTextAreaElement).value
                    : (document.getElementById("call-script") as HTMLTextAreaElement).value;
            await navigator.clipboard.writeText(value);
        });
    });
};

const bindSettings = (): void => {
    elements.openSettings.addEventListener("click", () => {
        elements.settingsPanel.classList.remove("hidden");
    });
    elements.settingsClose.addEventListener("click", () => {
        elements.settingsPanel.classList.add("hidden");
    });
    elements.settingsSave.addEventListener("click", async () => {
        state.settings = {
            apiKey: elements.settingsApiKey.value.trim(),
            pageSpeedApiKey: elements.settingsPsiKey.value.trim(),
            agencyName: elements.settingsAgency.value.trim() || "Codexmine",
            accentColor: elements.settingsAccent.value.trim() || "#6366f1",
            openAiModel: elements.settingsModel.value as Settings["openAiModel"],
            aiAssist: elements.settingsAiAssist.checked,
            includeLighthouse: elements.settingsLighthouse.checked,
            autoAudit: elements.settingsAuto.checked
        };
        await saveSettings(state.settings);
        updateSettingsForm(state.settings);
        elements.settingsPanel.classList.add("hidden");
    });
    elements.settingsClear.addEventListener("click", async () => {
        if (!state.tabId || !state.url) {
            return;
        }
        await chrome.storage.session.clear();
    });
};

chrome.runtime.onMessage.addListener((message: AuditProgressMessage | AuditCompleteMessage | { type: "AUDIT_ERROR"; error: string }) => {
    if (message?.type === "AUDIT_PROGRESS") {
        setStatus(message.message, "loading");
    }
    if (message?.type === "AUDIT_COMPLETE") {
        state.report = message.report;
        setStatus("Ready", "ready");
        renderReport(message.report);
    }
    if (message?.type === "AUDIT_ERROR") {
        setStatus(message.error, "error");
    }
});

const init = async (): Promise<void> => {
    bindTabs();
    bindSettings();
    bindOutreachCopy();
    await getActiveTab();
    state.settings = await getSettings();
    updateSettingsForm(state.settings);

    elements.runAudit.addEventListener("click", () => startAudit(true));
    elements.downloadPdf.addEventListener("click", async () => {
        if (!state.report) return;
        await chrome.runtime.sendMessage({
            type: "DOWNLOAD_PDF",
            tabId: state.tabId,
            report: state.report
        });
    });

    if (state.settings.autoAudit) {
        await startAudit(false);
    }
};

init();
