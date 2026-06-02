import type { ContentStructure, MediaAssets, MobileTechnical, SEOData, Issue } from "@shared/types";
import { extractUXSignals } from "./uxSignals";
import { extractBusinessSignals } from "./businessSignals";
import { detectTechStack } from "./techDetector";
import type { ExtractedData } from "@shared/types";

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

const toAbsoluteUrl = (value: string): string => {
    try {
        return new URL(value, location.href).toString();
    } catch {
        return value;
    }
};

const getBrandName = (): string => {
    return (
        getProperty("og:site_name") ||
        getMeta("application-name") ||
        document.querySelector("meta[name='apple-mobile-web-app-title']")?.getAttribute("content") ||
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

const extractSocialLinks = (): Array<{ platform: string; url: string }> => {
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

    return Array.from(document.querySelectorAll("a"))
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
};

const estimateReadingLevel = (text: string): string => {
    const sentences = text.split(/[.!?]+/).filter(Boolean).length || 1;
    const words = text.split(/\s+/).filter(Boolean);
    const syllables = words.reduce((count, word) => count + Math.max(1, word.replace(/[^aeiouy]/gi, "").length), 0);
    const wordsCount = words.length || 1;
    const score = 206.835 - 1.015 * (wordsCount / sentences) - 84.6 * (syllables / wordsCount);
    if (score >= 90) return "Very easy";
    if (score >= 80) return "Easy";
    if (score >= 70) return "Fairly easy";
    if (score >= 60) return "Standard";
    if (score >= 50) return "Fairly difficult";
    return "Difficult";
};

const extractSEO = (): SEOData => {
    const title = document.title || "";
    return {
        title,
        metaDescription: getMeta("description"),
        metaKeywords: getMeta("keywords"),
        ogTags: getTagMap("og:"),
        twitterTags: getTagMap("twitter:"),
        canonical: document.querySelector("link[rel='canonical']")?.getAttribute("href") || "",
        robots: getMeta("robots"),
        structuredDataTypes: getStructuredDataTypes(),
        sitemapLink: document.querySelector("link[rel='sitemap']")?.getAttribute("href") || ""
    };
};

const extractContent = (): ContentStructure => {
    const headings: Record<string, number> = {};
    ["h1", "h2", "h3", "h4", "h5", "h6"].forEach((tag) => {
        headings[tag] = document.querySelectorAll(tag).length;
    });
    const h1Count = headings.h1 || 0;
    const text = document.body.innerText || "";
    const wordCount = text.split(/\s+/).filter(Boolean).length;
    const paragraphCount = document.querySelectorAll("p").length;
    const links = Array.from(document.querySelectorAll("a"));
    const internalLinks = links.filter((link) => {
        const href = link.getAttribute("href") || "";
        return href.startsWith("/") || href.includes(location.hostname);
    }).length;
    const externalLinks = links.length - internalLinks;
    const brokenLinkHints = links.filter((link) => /404|not found/i.test(link.textContent || "")).length;
    const duplicateContentHints: string[] = [];
    const h1Text = document.querySelector("h1")?.textContent?.trim() || "";
    if (h1Text && h1Text === document.title) {
        duplicateContentHints.push("Title matches H1");
    }

    return {
        h1Count,
        headings,
        wordCount,
        paragraphCount,
        internalLinks,
        externalLinks,
        brokenLinkHints,
        duplicateContentHints,
        readingLevel: estimateReadingLevel(text)
    };
};

const extractMedia = (): MediaAssets => {
    const images = Array.from(document.querySelectorAll("img"));
    const imageCount = images.length;
    const imagesMissingAlt = images.filter((img) => !img.getAttribute("alt")).length;
    const imagesMissingDimensions = images.filter(
        (img) => !img.getAttribute("width") || !img.getAttribute("height")
    ).length;
    const lazyLoadedImages = images.filter((img) => img.getAttribute("loading") === "lazy").length;
    const videoEmbeds = document.querySelectorAll("iframe[src*='youtube'], iframe[src*='vimeo'], video").length;
    const largeImageHints = images.filter((img) => !/\.webp|\.avif/i.test(img.src || "")).length;

    return {
        imageCount,
        imagesMissingAlt,
        imagesMissingDimensions,
        lazyLoadedImages,
        videoEmbeds,
        largeImageHints
    };
};

const extractMobile = (): MobileTechnical => {
    const viewportMeta = document.querySelector("meta[name='viewport']")?.getAttribute("content") || "";
    const viewportConfigured = viewportMeta.includes("width=device-width");
    const baseFontSize = parseFloat(getComputedStyle(document.documentElement).fontSize || "16");
    const tapTargetIssues = Array.from(document.querySelectorAll("button, a")).filter((el) => {
        const rect = (el as HTMLElement).getBoundingClientRect();
        return rect.width < 40 || rect.height < 40;
    }).length;
    const httpsEnabled = location.protocol === "https:";
    const mixedContentHints = Array.from(document.querySelectorAll("img, script, link")).filter((el) => {
        const src = (el as HTMLImageElement).src || (el as HTMLScriptElement).src || (el as HTMLLinkElement).href;
        return src.startsWith("http://");
    }).length;
    const resourceCount = performance.getEntriesByType("resource").length;

    const consoleErrorCount = (window as any).__auditConsoleErrors || 0;

    return {
        viewportConfigured,
        baseFontSize,
        tapTargetIssues,
        httpsEnabled,
        mixedContentHints,
        consoleErrorCount,
        resourceCount
    };
};

export const extractAllData = (): ExtractedData => {
    const siteBrand = {
        name: getBrandName(),
        logoUrl: getLogoUrl(),
        socialLinks: extractSocialLinks()
    };
    const seo = extractSEO();
    const content = extractContent();
    const media = extractMedia();
    const ux = extractUXSignals();
    const mobile = extractMobile();
    const techStack = detectTechStack();
    const businessSignals = extractBusinessSignals();

    const rawIssues: Issue[] = [];
    if (!seo.title) {
        rawIssues.push({ severity: "critical", issue: "Missing title tag", fix: "Add a keyword-focused title tag" });
    }
    if (!seo.metaDescription) {
        rawIssues.push({ severity: "medium", issue: "Missing meta description", fix: "Write a compelling meta description" });
    }
    if (content.h1Count !== 1) {
        rawIssues.push({ severity: "medium", issue: "H1 count is not 1", fix: "Use a single primary H1 per page" });
    }
    if (media.imagesMissingAlt > 0) {
        rawIssues.push({ severity: "quick-win", issue: "Images missing alt text", fix: "Add descriptive alt text to images" });
    }
    if (!mobile.viewportConfigured) {
        rawIssues.push({ severity: "critical", issue: "Missing mobile viewport meta tag", fix: "Add responsive viewport meta tag" });
    }

    return {
        siteBrand,
        seo,
        content,
        media,
        ux,
        mobile,
        techStack,
        businessSignals,
        rawIssues
    };
};
