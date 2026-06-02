import type {
    AuditCompleteMessage,
    AuditErrorMessage,
    AuditProgressMessage,
    AuditReport,
    AIReportOutput,
    DownloadPdfMessage,
    ExtractedData,
    Issue,
    PerformanceData,
    StartAuditMessage
} from "@shared/types";
import { CACHE_TTL_MS, DEFAULT_SETTINGS } from "@shared/constants";
import { clamp, nowIso, withTimeout, isRestrictedUrl } from "@shared/utils";
import { getSettings } from "@config/settings";
import { runPageSpeedInsights, runWebVitalsFallback } from "./lighthouse";
import { scoreLead } from "./leadScorer";
import { buildAiPayload, runAiAnalysis } from "./aiEngine";
import { generatePdf, getPdfFilename } from "./pdfGenerator";

const sendProgress = (tabId: number, stage: AuditProgressMessage["stage"], message: string): void => {
    const payload: AuditProgressMessage = { type: "AUDIT_PROGRESS", stage, message, tabId };
    chrome.runtime.sendMessage(payload);
};

const sendError = (tabId: number, error: string): void => {
    const payload: AuditErrorMessage = { type: "AUDIT_ERROR", error, tabId };
    chrome.runtime.sendMessage(payload);
};

const cacheKey = (tabId: number, url: string): string => `audit:${tabId}:${url}`;

const fetchImageDataUrl = async (url: string): Promise<string | null> => {
    if (!url) return null;
    try {
        const response = await fetch(url);
        if (!response.ok) return null;
        const contentType = response.headers.get("content-type") || "image/png";
        const buffer = await response.arrayBuffer();
        const bytes = new Uint8Array(buffer);
        let binary = "";
        bytes.forEach((byte) => {
            binary += String.fromCharCode(byte);
        });
        const base64 = btoa(binary);
        return `data:${contentType};base64,${base64}`;
    } catch {
        return null;
    }
};

const getCachedReport = async (tabId: number, url: string): Promise<AuditReport | null> => {
    const key = cacheKey(tabId, url);
    const stored = await chrome.storage.session.get(key);
    const cached = stored[key] as { report: AuditReport; timestamp: number } | undefined;
    if (!cached) return null;
    if (Date.now() - cached.timestamp > CACHE_TTL_MS) return null;
    const report = cached.report;
    if (!report.aiReport || report.rawIssues.length === 0) {
        return null;
    }
    if (report.performance.lighthouseScore === null || report.performance.seoScore === null || report.performance.accessibilityScore === null) {
        return null;
    }
    return report;
};

const setCachedReport = async (tabId: number, url: string, report: AuditReport): Promise<void> => {
    const key = cacheKey(tabId, url);
    await chrome.storage.session.set({ [key]: { report, timestamp: Date.now() } });
};

const extractData = async (tabId: number): Promise<ExtractedData> => {
    const [{ result }] = await chrome.scripting.executeScript({
        target: { tabId },
        world: "ISOLATED",
        func: () => {
            try {
                const toAbsoluteUrl = (value: string): string => {
                    try {
                        return new URL(value, location.href).toString();
                    } catch {
                        return value;
                    }
                };
                const CTA_KEYWORDS = [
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

                const getMeta = (name: string): string =>
                    document.querySelector(`meta[name='${name}']`)?.getAttribute("content") || "";
                const getProperty = (property: string): string =>
                    document.querySelector(`meta[property='${property}']`)?.getAttribute("content") || "";

                const getTagMap = (prefix: string): Record<string, string> => {
                    const tags: Record<string, string> = {};
                    document.querySelectorAll(`meta[property^='${prefix}']`).forEach((el) => {
                        const property = el.getAttribute("property") || "";
                        const content = el.getAttribute("content") || "";
                        if (property) {
                            tags[property] = content;
                        }
                    });
                    return tags;
                };

                const getStructuredDataTypes = (): string[] => {
                    const types: string[] = [];
                    document.querySelectorAll("script[type='application/ld+json']").forEach((el) => {
                        try {
                            const json = JSON.parse(el.textContent || "{}");
                            if (Array.isArray(json)) {
                                json.forEach((item) => item["@type"] && types.push(item["@type"]));
                            } else if (json["@type"]) {
                                types.push(json["@type"]);
                            }
                        } catch {
                            return;
                        }
                    });
                    return Array.from(new Set(types));
                };

                const estimateReadingLevel = (text: string): string => {
                    const sentences = text.split(/[.!?]+/).filter(Boolean).length || 1;
                    const words = text.split(/\s+/).filter(Boolean);
                    const syllables = words.reduce(
                        (count, word) => count + Math.max(1, word.replace(/[^aeiouy]/gi, "").length),
                        0
                    );
                    const wordsCount = words.length || 1;
                    const score = 206.835 - 1.015 * (wordsCount / sentences) - 84.6 * (syllables / wordsCount);
                    if (score >= 90) return "Very easy";
                    if (score >= 80) return "Easy";
                    if (score >= 70) return "Fairly easy";
                    if (score >= 60) return "Standard";
                    if (score >= 50) return "Fairly difficult";
                    return "Difficult";
                };

                const seo = {
                    title: document.title || "",
                    metaDescription: getMeta("description"),
                    metaKeywords: getMeta("keywords"),
                    ogTags: getTagMap("og:"),
                    twitterTags: getTagMap("twitter:"),
                    canonical: document.querySelector("link[rel='canonical']")?.getAttribute("href") || "",
                    robots: getMeta("robots"),
                    structuredDataTypes: getStructuredDataTypes(),
                    sitemapLink: document.querySelector("link[rel='sitemap']")?.getAttribute("href") || ""
                };

                const getBrandName = (): string => {
                    return (
                        getProperty("og:site_name") ||
                        getMeta("application-name") ||
                        document
                            .querySelector("meta[name='apple-mobile-web-app-title']")
                            ?.getAttribute("content") ||
                        document.querySelector("header img[alt]")?.getAttribute("alt") ||
                        document.title ||
                        location.hostname
                    );
                };

                const getLogoUrl = (): string => {
                    const iconLink =
                        document.querySelector("link[rel='icon']") ||
                        document.querySelector("link[rel='shortcut icon']") ||
                        document.querySelector("link[rel='apple-touch-icon']");
                    const iconHref = iconLink?.getAttribute("href") || "";
                    if (iconHref) return toAbsoluteUrl(iconHref);
                    const logoImg = document.querySelector("img[alt*='logo'], img[src*='logo']") as HTMLImageElement | null;
                    if (logoImg?.src) return toAbsoluteUrl(logoImg.src);
                    return "";
                };

                const SOCIAL_MAP: Array<[string, RegExp]> = [
                    ["LinkedIn", /linkedin\.com/i],
                    ["X", /x\.com|twitter\.com/i],
                    ["Facebook", /facebook\.com/i],
                    ["Instagram", /instagram\.com/i],
                    ["YouTube", /youtube\.com|youtu\.be/i],
                    ["TikTok", /tiktok\.com/i],
                    ["Pinterest", /pinterest\.com/i],
                    ["GitHub", /github\.com/i]
                ];
                const socialLinks = Array.from(document.querySelectorAll("a"))
                    .map((link) => link.getAttribute("href") || "")
                    .filter((href) => href.startsWith("http"))
                    .map((href) => {
                        const match = SOCIAL_MAP.find(([, pattern]) => pattern.test(href));
                        return match ? { platform: match[0], url: toAbsoluteUrl(href) } : null;
                    })
                    .filter((item): item is { platform: string; url: string } => !!item)
                    .reduce((acc: Array<{ platform: string; url: string }>, item) => {
                        if (!acc.find((existing) => existing.platform === item.platform && existing.url === item.url)) {
                            acc.push(item);
                        }
                        return acc;
                    }, []);

                const siteBrand = {
                    name: getBrandName(),
                    logoUrl: getLogoUrl(),
                    socialLinks
                };

                const headings: Record<string, number> = {};
                ["h1", "h2", "h3", "h4", "h5", "h6"].forEach((tag) => {
                    headings[tag] = document.querySelectorAll(tag).length;
                });
                const text = document.body.innerText || "";
                const links = Array.from(document.querySelectorAll("a"));
                const internalLinks = links.filter((link) => {
                    const href = link.getAttribute("href") || "";
                    return href.startsWith("/") || href.includes(location.hostname);
                }).length;
                const content = {
                    h1Count: headings.h1 || 0,
                    headings,
                    wordCount: text.split(/\s+/).filter(Boolean).length,
                    paragraphCount: document.querySelectorAll("p").length,
                    internalLinks,
                    externalLinks: links.length - internalLinks,
                    brokenLinkHints: links.filter((link) => /404|not found/i.test(link.textContent || "")).length,
                    duplicateContentHints: (() => {
                        const hints: string[] = [];
                        const h1Text = document.querySelector("h1")?.textContent?.trim() || "";
                        if (h1Text && h1Text === document.title) {
                            hints.push("Title matches H1");
                        }
                        return hints;
                    })(),
                    readingLevel: estimateReadingLevel(text)
                };

                const images = Array.from(document.querySelectorAll("img"));
                const media = {
                    imageCount: images.length,
                    imagesMissingAlt: images.filter((img) => !img.getAttribute("alt")).length,
                    imagesMissingDimensions: images.filter(
                        (img) => !img.getAttribute("width") || !img.getAttribute("height")
                    ).length,
                    lazyLoadedImages: images.filter((img) => img.getAttribute("loading") === "lazy").length,
                    videoEmbeds: document.querySelectorAll("iframe[src*='youtube'], iframe[src*='vimeo'], video").length,
                    largeImageHints: images.filter((img) => !/\.webp|\.avif/i.test(img.src || "")).length
                };

                const textIncludes = (value: string, keywords: string[]): boolean => {
                    const lower = value.toLowerCase();
                    return keywords.some((keyword) => lower.includes(keyword));
                };
                const isAboveFold = (el: Element): boolean => {
                    const rect = el.getBoundingClientRect();
                    return rect.top >= 0 && rect.top <= window.innerHeight * 0.9;
                };
                const buttons = Array.from(
                    document.querySelectorAll("button, a, input[type='button'], input[type='submit']")
                );
                const ctaElements = buttons.filter((el) => textIncludes(el.textContent || "", CTA_KEYWORDS));
                const ux = {
                    ctaCount: ctaElements.length,
                    ctaAboveFoldCount: ctaElements.filter(isAboveFold).length,
                    formsDetected: document.querySelectorAll("form").length > 0,
                    phoneDetected: /\+?\d[\d\s().-]{7,}/.test(document.body.innerText),
                    addressDetected: /\d{2,5}\s+\w+\s+(Street|St|Avenue|Ave|Road|Rd|Boulevard|Blvd|Lane|Ln|Drive|Dr)\b/i.test(
                        document.body.innerText
                    ),
                    liveChatDetected: !!document.querySelector(
                        "[id*='chat'], [class*='chat'], [id*='intercom'], [class*='intercom'], [id*='drift'], [class*='drift'], [id*='crisp'], [class*='crisp']"
                    ),
                    socialProofDetected: /testimonial|reviews|trusted by|case study|rating|stars/i.test(
                        document.body.innerText
                    ),
                    exitIntentDetected: !!document.querySelector("[class*='exit'], [id*='exit'], [data-exit-intent]"),
                    stickyHeaderDetected: !!document.querySelector("[style*='position: sticky'], [class*='sticky']"),
                    cookieBannerDetected: /cookie|gdpr|consent/i.test(document.body.innerText)
                };

                const viewportMeta = document.querySelector("meta[name='viewport']")?.getAttribute("content") || "";
                const mobile = {
                    viewportConfigured: viewportMeta.includes("width=device-width"),
                    baseFontSize: parseFloat(getComputedStyle(document.documentElement).fontSize || "16"),
                    tapTargetIssues: Array.from(document.querySelectorAll("button, a")).filter((el) => {
                        const rect = (el as HTMLElement).getBoundingClientRect();
                        return rect.width < 40 || rect.height < 40;
                    }).length,
                    httpsEnabled: location.protocol === "https:",
                    mixedContentHints: Array.from(document.querySelectorAll("img, script, link")).filter((el) => {
                        const src =
                            (el as HTMLImageElement).src ||
                            (el as HTMLScriptElement).src ||
                            (el as HTMLLinkElement).href ||
                            "";
                        return src.startsWith("http://");
                    }).length,
                    consoleErrorCount: (window as any).__auditConsoleErrors || 0,
                    resourceCount: performance.getEntriesByType("resource").length
                };

                const html = document.documentElement.innerHTML;
                const techStack: Array<{ name: string; category: string; confidence: string }> = [];
                const push = (name: string, category: string, confidence: string): void => {
                    if (!techStack.find((item) => item.name === name)) {
                        techStack.push({ name, category, confidence });
                    }
                };
                if ((window as any).React || document.querySelector("[data-reactroot], [data-reactid]")) {
                    push("React", "Framework", "high");
                }
                if ((window as any).__NEXT_DATA__) push("Next.js", "Framework", "high");
                if ((window as any).Vue || (window as any).__VUE__) push("Vue.js", "Framework", "medium");
                if ((window as any).ng || document.querySelector("[ng-version]")) push("Angular", "Framework", "medium");
                if ((window as any).__NUXT__) push("Nuxt.js", "Framework", "medium");
                if (document.querySelector("[class*='svelte']")) push("Svelte", "Framework", "low");
                if ((window as any).jQuery || (window as any).$) push("jQuery", "Framework", "high");

                if (/wp-content|wp-includes|WordPress/i.test(html)) push("WordPress", "CMS", "high");
                if (/cdn\.shopify\.com|Shopify\.shop/i.test(html)) push("Shopify", "CMS", "high");
                if (/wixstatic\.com|wix-site-id/i.test(html)) push("Wix", "CMS", "high");
                if (/squarespace\.com/i.test(html)) push("Squarespace", "CMS", "high");
                if (/webflow\.com|data-wf/i.test(html)) push("Webflow", "CMS", "high");
                if (/framer\.com/i.test(html)) push("Framer", "CMS", "medium");
                if (/ghost/i.test(html)) push("Ghost", "CMS", "low");
                if (/drupal|joomla/i.test(html)) push("Drupal/Joomla", "CMS", "low");

                if (/cloudflare/i.test(html)) push("Cloudflare", "CDN", "medium");
                if (/vercel|_vercel/i.test(html)) push("Vercel", "Hosting", "medium");
                if (/netlify/i.test(html)) push("Netlify", "Hosting", "medium");

                if (/gtag\(|ga\(|google-analytics/i.test(html)) push("Google Analytics", "Analytics", "high");
                if (/googletagmanager\.com/i.test(html)) push("Google Tag Manager", "Analytics", "high");
                if (/fbq\(|facebook pixel/i.test(html)) push("Meta Pixel", "Marketing", "medium");
                if (/hubspot|hs-script/i.test(html)) push("HubSpot", "Marketing", "medium");
                if (/intercom|drift|crisp/i.test(html)) push("Live Chat", "Marketing", "medium");
                if (/hotjar|clarity/i.test(html)) push("Session Recording", "Analytics", "medium");
                if (/mailchimp|klaviyo/i.test(html)) push("Email Marketing", "Marketing", "medium");

                const hasLinkMatch = (patterns: RegExp[]): boolean => {
                    return Array.from(document.querySelectorAll("a")).some((link) =>
                        patterns.some((pattern) => pattern.test(link.getAttribute("href") || ""))
                    );
                };
                const bodyText = document.body.innerText.toLowerCase();
                const businessSignals = {
                    businessType: (() => {
                        if (/cart|checkout|add to cart|product/i.test(bodyText)) return "E-commerce";
                        if (/saas|platform|software|subscription/i.test(bodyText)) return "SaaS";
                        if (/portfolio|case study|freelance/i.test(bodyText)) return "Portfolio";
                        if (/agency|studio|marketing/i.test(bodyText)) return "Agency";
                        if (/nonprofit|donate|volunteer/i.test(bodyText)) return "Nonprofit";
                        if (/blog|news|editorial/i.test(bodyText)) return "Blog";
                        return "Local Service";
                    })(),
                    pricingPage: hasLinkMatch([/pricing/i, /plans/i, /packages/i]),
                    aboutPage: hasLinkMatch([/about/i, /team/i, /company/i]),
                    blogPage: hasLinkMatch([/blog/i, /insights/i, /articles/i]),
                    jobsPage: hasLinkMatch([/careers/i, /jobs/i, /hiring/i]),
                    ecommerceSignals: /cart|checkout|add to cart|product/i.test(bodyText),
                    brandQualityScore: (() => {
                        const logoDetected = !!document.querySelector("img[alt*='logo'], svg[aria-label*='logo']");
                        const hasCustomDomain = !/\.github\.io|\.vercel\.app|\.netlify\.app/i.test(location.hostname);
                        const consistentColors =
                            window.getComputedStyle(document.body).color !==
                            window.getComputedStyle(document.body).backgroundColor;
                        return Math.min(
                            100,
                            (hasCustomDomain ? 40 : 10) + (logoDetected ? 30 : 10) + (consistentColors ? 30 : 10)
                        );
                    })(),
                    lastUpdatedYear: (() => {
                        const yearMatch = document.body.innerText.match(/20\d{2}/g) || [];
                        return yearMatch.length ? Math.max(...yearMatch.map((y) => Number(y))) : null;
                    })()
                };

                const rawIssues = [] as Array<{ severity: string; issue: string; fix?: string }>;
                if (!seo.title) rawIssues.push({ severity: "critical", issue: "Missing title tag", fix: "Add a keyword-focused title tag" });
                if (!seo.metaDescription) rawIssues.push({ severity: "medium", issue: "Missing meta description", fix: "Write a compelling meta description" });
                if (content.h1Count !== 1) rawIssues.push({ severity: "medium", issue: "H1 count is not 1", fix: "Use a single primary H1 per page" });
                if (media.imagesMissingAlt > 0) rawIssues.push({ severity: "quick-win", issue: "Images missing alt text", fix: "Add descriptive alt text to images" });
                if (!mobile.viewportConfigured) rawIssues.push({ severity: "critical", issue: "Missing mobile viewport meta tag", fix: "Add responsive viewport meta tag" });

                return {
                    ok: true,
                    data: {
                        siteBrand,
                        seo,
                        content,
                        media,
                        ux,
                        mobile,
                        techStack,
                        businessSignals,
                        rawIssues
                    }
                };
            } catch (error) {
                return {
                    ok: false,
                    error: (error as Error).message || "Extraction failed"
                };
            }
        }
    });

    if (!result) {
        throw new Error("Extraction failed - no data returned. Refresh the page and try again.");
    }
    if (!(result as { ok?: boolean }).ok) {
        throw new Error((result as { error?: string }).error || "Extraction failed");
    }
    return (result as { data: ExtractedData }).data;
};

const runPerformance = async (
    url: string,
    tabId: number,
    includeLighthouse: boolean,
    settings: Awaited<ReturnType<typeof getSettings>>
): Promise<PerformanceData> => {
    if (!includeLighthouse) {
        return runWebVitalsFallback(tabId);
    }
    try {
        return await runPageSpeedInsights(url, settings);
    } catch {
        return runWebVitalsFallback(tabId);
    }
};

const applyEstimatedScores = (performance: PerformanceData, extracted: ExtractedData): void => {
    if (performance.lighthouseScore !== null && performance.seoScore !== null && performance.accessibilityScore !== null) {
        return;
    }

    let perfScore = 85;
    if (!extracted.mobile.httpsEnabled) perfScore -= 10;
    if (extracted.mobile.resourceCount > 120) perfScore -= 15;
    if (extracted.media.imagesMissingDimensions / Math.max(extracted.media.imageCount, 1) > 0.3) perfScore -= 10;
    if (extracted.media.largeImageHints > 10) perfScore -= 10;
    if (extracted.mobile.mixedContentHints > 0) perfScore -= 5;
    performance.lighthouseScore = performance.lighthouseScore ?? clamp(perfScore, 30, 95);

    let seoScore = 85;
    if (!extracted.seo.title) seoScore -= 20;
    if (!extracted.seo.metaDescription) seoScore -= 15;
    if (extracted.content.h1Count !== 1) seoScore -= 10;
    if (!extracted.seo.structuredDataTypes.length) seoScore -= 10;
    if (!extracted.seo.canonical) seoScore -= 5;
    if (!Object.keys(extracted.seo.ogTags).length) seoScore -= 5;
    performance.seoScore = performance.seoScore ?? clamp(seoScore, 30, 95);

    let accessScore = 85;
    if (extracted.media.imagesMissingAlt / Math.max(extracted.media.imageCount, 1) > 0.2) accessScore -= 20;
    if (extracted.mobile.baseFontSize < 16) accessScore -= 10;
    if (extracted.mobile.tapTargetIssues > 10) accessScore -= 10;
    performance.accessibilityScore = performance.accessibilityScore ?? clamp(accessScore, 30, 95);

    let bestScore = 85;
    if (!extracted.mobile.httpsEnabled) bestScore -= 20;
    if (extracted.mobile.mixedContentHints > 0) bestScore -= 10;
    if (extracted.mobile.consoleErrorCount > 0) bestScore -= 10;
    performance.bestPracticesScore = performance.bestPracticesScore ?? clamp(bestScore, 30, 95);

    if (performance.dataSource === "web-vitals") {
        performance.warnings.push("Estimated scores based on page signals");
    }
};

const buildDerivedIssues = (extracted: ExtractedData, performance: PerformanceData): Issue[] => {
    const issues: Issue[] = [];
    const push = (severity: Issue["severity"], issue: string, fix?: string): void => {
        if (!issues.find((item) => item.issue === issue)) {
            issues.push({ severity, issue, fix });
        }
    };

    const perfScore = performance.lighthouseScore ?? 0;
    if (perfScore > 0 && perfScore < 50) {
        push("critical", `Performance score ${perfScore}/100`, "Reduce render-blocking scripts and optimize images");
    } else if (perfScore > 0 && perfScore < 70) {
        push("medium", `Performance score ${perfScore}/100`, "Trim unused JavaScript and compress assets");
    }

    const seoScore = performance.seoScore ?? 0;
    if (seoScore > 0 && seoScore < 70) {
        push("medium", `SEO score ${seoScore}/100`, "Fix metadata and add structured data");
    }

    const accessScore = performance.accessibilityScore ?? 0;
    if (accessScore > 0 && accessScore < 70) {
        push("medium", `Accessibility score ${accessScore}/100`, "Improve contrast and add missing alt text");
    }

    if (!Object.keys(extracted.seo.ogTags).length) {
        push("quick-win", "Missing Open Graph tags", "Add og:title, og:description, og:image");
    }
    if (!Object.keys(extracted.seo.twitterTags).length) {
        push("quick-win", "Missing Twitter card tags", "Add twitter:title and twitter:description");
    }
    if (!extracted.ux.ctaCount) {
        push("medium", "No clear CTA detected", "Add a primary CTA above the fold");
    }
    if (!extracted.ux.formsDetected) {
        push("quick-win", "No lead capture forms detected", "Add a contact or booking form");
    }
    if (!extracted.ux.socialProofDetected) {
        push("medium", "No social proof detected", "Add testimonials, reviews, or client logos");
    }

    return issues;
};

const computeHealthGrade = (performance: PerformanceData): string => {
    const scores = [
        performance.lighthouseScore,
        performance.seoScore,
        performance.accessibilityScore,
        performance.bestPracticesScore
    ].filter((value): value is number => typeof value === "number" && !Number.isNaN(value));

    if (!scores.length) return "N/A";
    const average = scores.reduce((sum, value) => sum + value, 0) / scores.length;
    if (average >= 90) return "A";
    if (average >= 80) return "B";
    if (average >= 70) return "C";
    if (average >= 60) return "D";
    return "F";
};

const buildDynamicRoadmap = (issues: Issue[], leadTier: string): AIReportOutput["fixRoadmap"] => {
    const criticalFixes = issues
        .filter((item) => item.severity === "critical")
        .map((item) => item.fix || item.issue)
        .slice(0, 3);
    const mediumFixes = issues
        .filter((item) => item.severity === "medium")
        .map((item) => item.fix || item.issue)
        .slice(0, 3);
    const quickFixes = issues
        .filter((item) => item.severity === "quick-win")
        .map((item) => item.fix || item.issue)
        .slice(0, 3);

    const phase1Tasks = criticalFixes.length
        ? criticalFixes
        : quickFixes.length
            ? quickFixes
            : ["Audit primary conversion paths", "Confirm top landing page KPIs"];
    const phase2Tasks = mediumFixes.length
        ? mediumFixes
        : ["Improve metadata coverage", "Strengthen above-the-fold CTA clarity"];
    const phase3Tasks = [
        leadTier === "Hot" ? "Launch conversion experiments" : "Run content gap analysis",
        "Monitor Lighthouse and UX improvements monthly"
    ];

    return {
        phase1: { label: "Week 1-2", tasks: phase1Tasks },
        phase2: { label: "Month 1", tasks: phase2Tasks },
        phase3: { label: "Month 2-3", tasks: phase3Tasks }
    };
};

const buildFallbackAiReport = (report: AuditReport): AIReportOutput => {
    const mapIssue = (issue: { issue: string; fix?: string }, rank: number) => ({
        issue: issue.issue,
        businessImpact: "Likely reducing conversions or trust.",
        fix: issue.fix || "Address this issue to improve performance and trust.",
        effortLevel: "Medium" as const,
        priorityRank: rank
    });

    const critical = report.rawIssues.filter((item) => item.severity === "critical").map(mapIssue);
    const medium = report.rawIssues.filter((item) => item.severity === "medium").map(mapIssue);
    const quick = report.rawIssues.filter((item) => item.severity === "quick-win").map(mapIssue);

    const quickWins = quick.length
        ? quick
        : [
            {
                issue: "Add clear conversion CTAs",
                businessImpact: "Stronger CTAs reduce friction and lift leads.",
                fix: "Place a primary CTA above the fold on key pages.",
                effortLevel: "Low" as const,
                priorityRank: 1
            }
        ];

    const topIssues = [...critical, ...medium, ...quick].slice(0, 2).map((item) => item.issue);
    const executiveSummary =
        report.leadScore.leadTier === "Hot"
            ? `High-intent signals are present, but ${topIssues.join(" and ") || "conversion friction"} is slowing results.`
            : `Visibility and conversion can improve by addressing ${topIssues.join(" and ") || "core UX and SEO gaps"}.`;

    const brandName = report.siteBrand?.name || report.url;
    const outreachSubject = `Quick wins for ${brandName}`;
    const outreachBody =
        `Hi there, I reviewed ${report.url} and found a few priority upgrades for ${brandName || "your site"}. ` +
        `${report.leadScore.painSignals[0] || "We can lift conversions with targeted speed and UX improvements."} ` +
        `If helpful, I can share a short plan with the highest ROI fixes.`;

    return {
        executiveSummary,
        overallHealthGrade: computeHealthGrade(report.performance),
        criticalIssues: critical,
        mediumIssues: medium,
        quickWins,
        seoRecommendations: [
            report.seo.metaDescription ? "Enhance meta descriptions with benefit-driven copy." : "Add a meta description to improve search CTR.",
            report.seo.structuredDataTypes.length ? "Expand structured data coverage for key pages." : "Add structured data to unlock rich results."
        ],
        performanceRecommendations: [
            "Reduce unused scripts and compress large images to improve LCP.",
            "Limit above-the-fold assets to improve initial render time."
        ],
        uxRecommendations: [
            "Make primary CTAs more visible above the fold.",
            "Add proof elements near conversion points to build trust."
        ],
        techStackInsights: report.techStack.length
            ? `Detected ${report.techStack.map((item) => item.name).join(", ")}.`
            : "No stack detected from the page HTML.",
        fixRoadmap: buildDynamicRoadmap(report.rawIssues, report.leadScore.leadTier),
        outreachEmail: {
            subject: outreachSubject,
            body: outreachBody
        },
        outreachLinkedIn:
            `Noticed a few quick wins on ${report.url} that could lift conversions for ${brandName || "your site"}. Happy to share a short plan if helpful.`,
        outreachCallScript:
            `1) Quick intro and reason for calling 2) Mention ${topIssues[0] || "a key improvement"} 3) Offer a brief walkthrough of fixes`
    };
};

const buildReport = async (tabId: number, url: string, force: boolean): Promise<void> => {
    if (isRestrictedUrl(url)) {
        sendError(tabId, "This page type cannot be audited.");
        return;
    }

    if (!force) {
        const cached = await getCachedReport(tabId, url);
        if (cached) {
            const payload: AuditCompleteMessage = { type: "AUDIT_COMPLETE", report: cached, tabId };
            chrome.runtime.sendMessage(payload);
            return;
        }
    }

    sendProgress(tabId, "starting", "Starting audit...");

    const settings = await getSettings();

    sendProgress(tabId, "extracting", "Extracting DOM signals...");
    let extracted: ExtractedData;
    try {
        extracted = await withTimeout(extractData(tabId), 5000, "Content extraction timed out");
    } catch (error) {
        sendError(tabId, (error as Error).message);
        return;
    }

    sendProgress(tabId, "performance", "Scoring performance...");
    const performance = await withTimeout(
        runPerformance(url, tabId, settings.includeLighthouse, settings),
        20000,
        "Performance audit timed out"
    ).catch(() => runWebVitalsFallback(tabId));

    applyEstimatedScores(performance, extracted);
    const derivedIssues = buildDerivedIssues(extracted, performance);
    const rawIssues = [...extracted.rawIssues, ...derivedIssues].filter(
        (item, index, list) => list.findIndex((existing) => existing.issue === item.issue) === index
    );

    sendProgress(tabId, "scoring", "Calculating lead score...");
    const leadScore = scoreLead(extracted, performance, extracted.techStack);

    sendProgress(tabId, "ai", "Running AI analysis...");
    const aiPayload = buildAiPayload(url, extracted, performance, leadScore.conversionProbability, leadScore.painSignals);
    const aiReport = settings.aiAssist && settings.apiKey
        ? await withTimeout(
            runAiAnalysis(aiPayload, settings),
            30000,
            "AI analysis timed out"
        ).catch(() => null)
        : null;

    const report = {
        url,
        auditedAt: nowIso(),
        siteBrand: extracted.siteBrand || { name: hostFromUrl(url), logoUrl: "", socialLinks: [] },
        seo: extracted.seo,
        content: extracted.content,
        media: extracted.media,
        ux: extracted.ux,
        mobile: extracted.mobile,
        techStack: extracted.techStack,
        businessSignals: extracted.businessSignals,
        performance,
        leadScore,
        aiReport: aiReport || null,
        rawIssues,
        warnings: []
    } as AuditReport;

    if (!report.aiReport) {
        report.aiReport = buildFallbackAiReport(report);
        report.warnings.push(
            settings.aiAssist && settings.apiKey
                ? "AI analysis unavailable - showing fallback report"
                : "AI assist disabled - showing fallback report"
        );
    }

    if (!report.aiReport?.overallHealthGrade || report.aiReport.overallHealthGrade === "N/A") {
        report.aiReport!.overallHealthGrade = computeHealthGrade(report.performance);
    }

    if (!report.aiReport?.executiveSummary) {
        report.aiReport!.executiveSummary = buildFallbackAiReport(report).executiveSummary;
    }

    if (!report.aiReport?.fixRoadmap?.phase1?.tasks?.length) {
        report.aiReport!.fixRoadmap = buildDynamicRoadmap(report.rawIssues, report.leadScore.leadTier);
    }
    if (!report.aiReport?.outreachEmail?.subject || !report.aiReport?.outreachEmail?.body) {
        const fallback = buildFallbackAiReport(report);
        report.aiReport!.outreachEmail = fallback.outreachEmail;
        report.aiReport!.outreachLinkedIn = fallback.outreachLinkedIn;
        report.aiReport!.outreachCallScript = fallback.outreachCallScript;
    }

    await setCachedReport(tabId, url, report);
    sendProgress(tabId, "ready", "Report ready");
    const payload: AuditCompleteMessage = { type: "AUDIT_COMPLETE", report, tabId };
    chrome.runtime.sendMessage(payload);
};

chrome.runtime.onInstalled.addListener(() => {
    chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });
});

chrome.runtime.onMessage.addListener((message: StartAuditMessage | DownloadPdfMessage) => {
    if (message?.type === "START_AUDIT") {
        void buildReport(message.tabId, message.url, message.force);
    }
    if (message?.type === "DOWNLOAD_PDF") {
        void (async () => {
            const settings = await getSettings();
            const logoDataUrl = await fetchImageDataUrl(message.report.siteBrand?.logoUrl || "");
            const uri = generatePdf(message.report, { ...DEFAULT_SETTINGS, ...settings }, logoDataUrl || undefined);
            await chrome.downloads.download({
                url: uri,
                filename: getPdfFilename(message.report.url),
                saveAs: true
            });
        })();
    }
});
