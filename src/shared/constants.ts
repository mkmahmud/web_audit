import type { Settings } from "./types";

export const CTA_KEYWORDS = [
    "buy",
    "get started",
    "contact",
    "book",
    "schedule",
    "free trial",
    "sign up",
    "request a quote",
    "call now"
];

export const CACHE_TTL_MS = 5 * 60 * 1000;

export const DEFAULT_SETTINGS: Settings = {
    apiKey: "",
    openAiModel: "gpt-4o",
    agencyName: "Codexmine",
    accentColor: "#6366f1",
    aiAssist: true,
    includeLighthouse: true,
    autoAudit: true,
    pageSpeedApiKey: ""
};

export const PSI_ENDPOINT = "https://www.googleapis.com/pagespeedonline/v5/runPagespeed";
