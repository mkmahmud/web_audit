import type { PerformanceData, Settings } from "@shared/types";
import { PSI_ENDPOINT } from "@shared/constants";

const formatMs = (value?: number): string => (value ? `${(value / 1000).toFixed(1)}s` : "");

const buildPsiUrl = (url: string, apiKey?: string): string => {
    const params = new URLSearchParams({ url, strategy: "mobile" });
    params.append("category", "performance");
    params.append("category", "accessibility");
    params.append("category", "best-practices");
    params.append("category", "seo");
    if (apiKey) {
        params.append("key", apiKey);
    }
    return `${PSI_ENDPOINT}?${params.toString()}`;
};

export const runPageSpeedInsights = async (
    url: string,
    settings: Settings
): Promise<PerformanceData> => {
    const response = await fetch(buildPsiUrl(url, settings.pageSpeedApiKey));
    if (!response.ok) {
        throw new Error("PageSpeed Insights request failed");
    }
    const data = await response.json();
    const lighthouse = data.lighthouseResult || {};
    const audits = lighthouse.audits || {};
    const categories = lighthouse.categories || {};

    return {
        lighthouseScore: Math.round((categories.performance?.score || 0) * 100),
        lcp: audits["largest-contentful-paint"]?.displayValue || "",
        cls: audits["cumulative-layout-shift"]?.numericValue ?? null,
        tbt: audits["total-blocking-time"]?.displayValue || "",
        fcp: audits["first-contentful-paint"]?.displayValue || "",
        speedIndex: audits["speed-index"]?.displayValue || "",
        tti: audits["interactive"]?.displayValue || "",
        bestPracticesScore: Math.round((categories["best-practices"]?.score || 0) * 100),
        accessibilityScore: Math.round((categories.accessibility?.score || 0) * 100),
        seoScore: Math.round((categories.seo?.score || 0) * 100),
        dataSource: "psi",
        warnings: []
    };
};

export const runWebVitalsFallback = async (tabId: number): Promise<PerformanceData> => {
    const [{ result }] = await chrome.scripting.executeScript({
        target: { tabId },
        func: () => {
            const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
            const fcpEntry = performance.getEntriesByType("paint").find((e) => e.name === "first-contentful-paint");
            return {
                ttfb: nav ? nav.responseStart - nav.startTime : 0,
                fcp: fcpEntry ? fcpEntry.startTime : 0,
                resourceCount: performance.getEntriesByType("resource").length
            };
        }
    });

    return {
        lighthouseScore: null,
        lcp: "",
        cls: null,
        tbt: "",
        fcp: formatMs(result?.fcp),
        speedIndex: "",
        tti: "",
        bestPracticesScore: null,
        accessibilityScore: null,
        seoScore: null,
        dataSource: "web-vitals",
        warnings: ["Estimated metrics (Lighthouse unavailable)"]
    };
};
