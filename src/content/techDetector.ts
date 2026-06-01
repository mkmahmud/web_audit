import type { TechStackItem } from "@shared/types";

const push = (items: TechStackItem[], item: TechStackItem): void => {
    if (!items.find((existing) => existing.name === item.name)) {
        items.push(item);
    }
};

export const detectTechStack = (): TechStackItem[] => {
    const items: TechStackItem[] = [];

    if ((window as any).React || document.querySelector("[data-reactroot], [data-reactid]")) {
        push(items, { name: "React", category: "Framework", confidence: "high" });
    }
    if ((window as any).__NEXT_DATA__) {
        push(items, { name: "Next.js", category: "Framework", confidence: "high" });
    }
    if ((window as any).Vue || (window as any).__VUE__) {
        push(items, { name: "Vue.js", category: "Framework", confidence: "medium" });
    }
    if ((window as any).ng || document.querySelector("[ng-version]")) {
        push(items, { name: "Angular", category: "Framework", confidence: "medium" });
    }
    if ((window as any).__NUXT__) {
        push(items, { name: "Nuxt.js", category: "Framework", confidence: "medium" });
    }
    if (document.querySelector("[class*='svelte']")) {
        push(items, { name: "Svelte", category: "Framework", confidence: "low" });
    }
    if ((window as any).jQuery || (window as any).$) {
        push(items, { name: "jQuery", category: "Framework", confidence: "high" });
    }

    const html = document.documentElement.innerHTML;
    if (/wp-content|wp-includes|WordPress/i.test(html)) {
        push(items, { name: "WordPress", category: "CMS", confidence: "high" });
    }
    if (/cdn\.shopify\.com|Shopify\.shop/i.test(html)) {
        push(items, { name: "Shopify", category: "CMS", confidence: "high" });
    }
    if (/wixstatic\.com|wix-site-id/i.test(html)) {
        push(items, { name: "Wix", category: "CMS", confidence: "high" });
    }
    if (/squarespace\.com/i.test(html)) {
        push(items, { name: "Squarespace", category: "CMS", confidence: "high" });
    }
    if (/webflow\.com|data-wf/i.test(html)) {
        push(items, { name: "Webflow", category: "CMS", confidence: "high" });
    }
    if (/framer\.com/i.test(html)) {
        push(items, { name: "Framer", category: "CMS", confidence: "medium" });
    }
    if (/ghost/i.test(html)) {
        push(items, { name: "Ghost", category: "CMS", confidence: "low" });
    }
    if (/drupal|joomla/i.test(html)) {
        push(items, { name: "Drupal/Joomla", category: "CMS", confidence: "low" });
    }

    if (/cloudflare/i.test(html)) {
        push(items, { name: "Cloudflare", category: "CDN", confidence: "medium" });
    }
    if (/vercel|_vercel/i.test(html)) {
        push(items, { name: "Vercel", category: "Hosting", confidence: "medium" });
    }
    if (/netlify/i.test(html)) {
        push(items, { name: "Netlify", category: "Hosting", confidence: "medium" });
    }

    if (/gtag\(|ga\(|google-analytics/i.test(html)) {
        push(items, { name: "Google Analytics", category: "Analytics", confidence: "high" });
    }
    if (/googletagmanager\.com/i.test(html)) {
        push(items, { name: "Google Tag Manager", category: "Analytics", confidence: "high" });
    }
    if (/fbq\(|facebook pixel/i.test(html)) {
        push(items, { name: "Meta Pixel", category: "Marketing", confidence: "medium" });
    }
    if (/hubspot|hs-script/i.test(html)) {
        push(items, { name: "HubSpot", category: "Marketing", confidence: "medium" });
    }
    if (/intercom|drift|crisp/i.test(html)) {
        push(items, { name: "Live Chat", category: "Marketing", confidence: "medium" });
    }
    if (/hotjar|clarity/i.test(html)) {
        push(items, { name: "Session Recording", category: "Analytics", confidence: "medium" });
    }
    if (/mailchimp|klaviyo/i.test(html)) {
        push(items, { name: "Email Marketing", category: "Marketing", confidence: "medium" });
    }

    return items;
};
