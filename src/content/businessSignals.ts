import type { BusinessSignals } from "@shared/types";

const hasLinkMatch = (patterns: RegExp[]): boolean => {
    return Array.from(document.querySelectorAll("a")).some((link) =>
        patterns.some((pattern) => pattern.test(link.getAttribute("href") || ""))
    );
};

export const extractBusinessSignals = (): BusinessSignals => {
    const bodyText = document.body.innerText.toLowerCase();
    const pricingPage = hasLinkMatch([/pricing/i, /plans/i, /packages/i]);
    const aboutPage = hasLinkMatch([/about/i, /team/i, /company/i]);
    const blogPage = hasLinkMatch([/blog/i, /insights/i, /articles/i]);
    const jobsPage = hasLinkMatch([/careers/i, /jobs/i, /hiring/i]);
    const ecommerceSignals = /cart|checkout|add to cart|product/i.test(bodyText);

    const businessType = (() => {
        if (ecommerceSignals) return "E-commerce";
        if (/saas|platform|software|subscription/i.test(bodyText)) return "SaaS";
        if (/portfolio|case study|freelance/i.test(bodyText)) return "Portfolio";
        if (/agency|studio|marketing/i.test(bodyText)) return "Agency";
        if (/nonprofit|donate|volunteer/i.test(bodyText)) return "Nonprofit";
        if (/blog|news|editorial/i.test(bodyText)) return "Blog";
        return "Local Service";
    })();

    const logoDetected = !!document.querySelector("img[alt*='logo'], svg[aria-label*='logo']");
    const hasCustomDomain = !/\.github\.io|\.vercel\.app|\.netlify\.app/i.test(location.hostname);
    const consistentColors = window.getComputedStyle(document.body).color ===
        window.getComputedStyle(document.body).backgroundColor
        ? false
        : true;

    const brandQualityScore = Math.min(
        100,
        (hasCustomDomain ? 40 : 10) + (logoDetected ? 30 : 10) + (consistentColors ? 30 : 10)
    );

    const yearMatch = document.body.innerText.match(/20\d{2}/g) || [];
    const lastUpdatedYear = yearMatch.length ? Math.max(...yearMatch.map((y) => Number(y))) : null;

    return {
        businessType,
        pricingPage,
        aboutPage,
        blogPage,
        jobsPage,
        ecommerceSignals,
        brandQualityScore,
        lastUpdatedYear
    };
};
