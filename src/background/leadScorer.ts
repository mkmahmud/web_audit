import type { ExtractedData, LeadScoreResult, PerformanceData, TechStackItem } from "@shared/types";
import { clamp } from "@shared/utils";

const hasTech = (techStack: TechStackItem[], keyword: string): boolean =>
    techStack.some((item) => item.name.toLowerCase().includes(keyword));

export const scoreLead = (
    extracted: ExtractedData,
    performance: PerformanceData,
    techStack: TechStackItem[]
): LeadScoreResult => {
    let score = 35;
    const painSignals: string[] = [];

    const lighthouseScore = performance.lighthouseScore ?? 100;
    if (lighthouseScore < 50) {
        score += 15;
        painSignals.push(`Performance score ${lighthouseScore}/100 - costing conversions daily`);
    }
    if (!extracted.seo.metaDescription) {
        score += 5;
        painSignals.push("Missing meta description - lower search CTR");
    }
    if (!extracted.mobile.httpsEnabled) {
        score += 10;
        painSignals.push("No HTTPS - trust and rankings impacted");
    }
    if (!extracted.seo.structuredDataTypes.length) {
        score += 5;
        painSignals.push("No structured data - rich results missed");
    }
    if (extracted.mobile.consoleErrorCount > 0) {
        score += 5;
        painSignals.push("Console errors detected - broken user flows likely");
    }
    if ((performance.cls ?? 0) > 0.25) {
        score += 5;
        painSignals.push("CLS instability - layout shifts frustrate visitors");
    }

    if (extracted.businessSignals.pricingPage) score += 10;
    if (extracted.businessSignals.blogPage) score += 5;
    if (extracted.businessSignals.jobsPage) score += 8;
    if (extracted.businessSignals.ecommerceSignals && extracted.ux.ctaCount < 2) score += 12;
    if (extracted.businessSignals.lastUpdatedYear && new Date().getFullYear() - extracted.businessSignals.lastUpdatedYear >= 2) {
        score += 8;
    }

    if (/saas|e-commerce/i.test(extracted.businessSignals.businessType)) score += 10;
    if (hasTech(techStack, "cloudflare") && lighthouseScore < 60) score += 12;
    if (hasTech(techStack, "google analytics") && lighthouseScore < 60) score += 8;
    if (hasTech(techStack, "hubspot") || hasTech(techStack, "mailchimp")) score += 10;

    if (!extracted.ux.socialProofDetected) score += 8;
    if (!extracted.ux.liveChatDetected && !extracted.ux.formsDetected) score += 6;
    if (!extracted.mobile.viewportConfigured || extracted.mobile.baseFontSize < 16) score += 8;
    if (hasTech(techStack, "wordpress") && extracted.businessSignals.lastUpdatedYear && new Date().getFullYear() - extracted.businessSignals.lastUpdatedYear >= 3) {
        score += 5;
    }

    if (painSignals.length === 0) {
        painSignals.push("Strong foundation - conversion testing could unlock new growth.");
    }

    const conversionProbability = clamp(score, 0, 100);
    const leadTier = conversionProbability >= 70 ? "Hot" : conversionProbability >= 40 ? "Warm" : "Cold";

    const icpFitScore = clamp(
        20 +
        Math.round(extracted.businessSignals.brandQualityScore / 2) +
        (extracted.businessSignals.ecommerceSignals ? 15 : 0) +
        (extracted.businessSignals.pricingPage ? 15 : 0) +
        (extracted.businessSignals.blogPage ? 10 : 0) +
        (hasTech(techStack, "hubspot") || hasTech(techStack, "google analytics") ? 10 : 0),
        0,
        100
    );

    const estimatedProjectValue = leadTier === "Hot"
        ? "$3,000-$8,000"
        : leadTier === "Warm"
            ? "$1,500-$4,000"
            : "$500-$1,500";

    const urgencyLevel = conversionProbability >= 80
        ? "Critical"
        : conversionProbability >= 60
            ? "High"
            : conversionProbability >= 40
                ? "Medium"
                : "Low";

    return {
        conversionProbability,
        leadTier,
        icpFitScore,
        estimatedProjectValue,
        urgencyLevel,
        painSignals,
        recommendedService: "Performance Optimization + SEO Audit Package",
        outreachAngle: "Focus on lost revenue from speed, trust, and conversion gaps"
    };
};
