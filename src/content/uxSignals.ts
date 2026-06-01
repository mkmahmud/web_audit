import { CTA_KEYWORDS } from "@shared/constants";
import type { UXData } from "@shared/types";

const textIncludes = (text: string, keywords: string[]): boolean => {
    const lower = text.toLowerCase();
    return keywords.some((keyword) => lower.includes(keyword));
};

const isAboveFold = (el: Element): boolean => {
    const rect = el.getBoundingClientRect();
    return rect.top >= 0 && rect.top <= window.innerHeight * 0.9;
};

export const extractUXSignals = (): UXData => {
    const buttons = Array.from(document.querySelectorAll("button, a, input[type='button'], input[type='submit']"));
    const ctaElements = buttons.filter((el) => textIncludes(el.textContent || "", CTA_KEYWORDS));
    const ctaAboveFoldCount = ctaElements.filter(isAboveFold).length;

    const formsDetected = document.querySelectorAll("form").length > 0;
    const phoneDetected = /\+?\d[\d\s().-]{7,}/.test(document.body.innerText);
    const addressDetected = /\d{2,5}\s+\w+\s+(Street|St|Avenue|Ave|Road|Rd|Boulevard|Blvd|Lane|Ln|Drive|Dr)\b/i.test(
        document.body.innerText
    );

    const liveChatDetected = !!document.querySelector(
        "[id*='chat'], [class*='chat'], [id*='intercom'], [class*='intercom'], [id*='drift'], [class*='drift'], [id*='crisp'], [class*='crisp']"
    );

    const socialProofDetected = /testimonial|reviews|trusted by|case study|rating|stars/i.test(
        document.body.innerText
    );

    const exitIntentDetected = !!document.querySelector("[class*='exit'], [id*='exit'], [data-exit-intent]");
    const stickyHeaderDetected = !!document.querySelector("[style*='position: sticky'], [class*='sticky']");
    const cookieBannerDetected = /cookie|gdpr|consent/i.test(document.body.innerText);

    return {
        ctaCount: ctaElements.length,
        ctaAboveFoldCount,
        formsDetected,
        phoneDetected,
        addressDetected,
        liveChatDetected,
        socialProofDetected,
        exitIntentDetected,
        stickyHeaderDetected,
        cookieBannerDetected
    };
};
