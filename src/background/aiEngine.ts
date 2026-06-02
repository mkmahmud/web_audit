import type { AIReportOutput, AuditReport, ExtractedData, PerformanceData, Settings } from "@shared/types";

const SYSTEM_PROMPT =
    "You are a senior web agency consultant producing audit reports for prospective clients. " +
    "Your tone is professional, clear, and sales-consultative - not technical jargon. " +
    "Every recommendation must be actionable and tied to business outcomes (revenue, leads, rankings). " +
    "Write as if you are presenting findings to a business owner who is not technical but cares deeply about ROI.";

export const buildAiPayload = (
    url: string,
    extracted: ExtractedData,
    performance: PerformanceData,
    conversionProbability: number,
    painSignals: string[]
): Record<string, unknown> => {
    return {
        url,
        brand: {
            name: extracted.siteBrand.name,
            socialLinks: extracted.siteBrand.socialLinks.map((item) => item.url)
        },
        businessType: extracted.businessSignals.businessType,
        performance: {
            lighthouseScore: performance.lighthouseScore ?? 0,
            lcp: performance.lcp,
            cls: performance.cls ?? 0,
            tbt: performance.tbt,
            fcp: performance.fcp
        },
        seo: {
            titlePresent: !!extracted.seo.title,
            titleLength: extracted.seo.title?.length || 0,
            metaDescriptionPresent: !!extracted.seo.metaDescription,
            h1Count: extracted.content.h1Count,
            structuredDataTypes: extracted.seo.structuredDataTypes,
            canonicalPresent: !!extracted.seo.canonical,
            ogTagsPresent: Object.keys(extracted.seo.ogTags).length > 0
        },
        ux: {
            ctaCount: extracted.ux.ctaCount,
            formsDetected: extracted.ux.formsDetected,
            socialProofPresent: extracted.ux.socialProofDetected,
            liveChatPresent: extracted.ux.liveChatDetected,
            mobileViewportConfigured: extracted.mobile.viewportConfigured,
            httpsEnabled: extracted.mobile.httpsEnabled
        },
        techStack: extracted.techStack.map((item) => item.name),
        analyticsTools: extracted.techStack
            .filter((item) => item.category === "Analytics" || item.category === "Marketing")
            .map((item) => item.name),
        conversionProbability,
        painSignals,
        issuesDetected: extracted.rawIssues
    };
};

const extractJson = (text: string): AIReportOutput | null => {
    const match = text.match(/\{[\s\S]*\}/);
    if (!match) {
        return null;
    }
    try {
        return JSON.parse(match[0]) as AIReportOutput;
    } catch {
        return null;
    }
};

export const runAiAnalysis = async (
    payload: Record<string, unknown>,
    settings: Settings
): Promise<AIReportOutput | null> => {
    if (!settings.apiKey) {
        return null;
    }
    const controller = new AbortController();
    const timeoutId = globalThis.setTimeout(() => controller.abort(), 30000);
    const response = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${settings.apiKey}`
        },
        signal: controller.signal,
        body: JSON.stringify({
            model: settings.openAiModel,
            response_format: { type: "json_object" },
            messages: [
                { role: "system", content: SYSTEM_PROMPT },
                {
                    role: "user",
                    content:
                        "Return ONLY the strict JSON object described. Here is the input payload:\n" +
                        JSON.stringify(payload, null, 2)
                }
            ],
            temperature: 0.2
        })
    });

    try {
        if (!response.ok) {
            return null;
        }
        const data = await response.json();
        const content = data.choices?.[0]?.message?.content || "";
        return extractJson(content);
    } finally {
        globalThis.clearTimeout(timeoutId);
    }
};
