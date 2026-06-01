import { extractAllData } from "./extractor";

const initConsoleListener = (): void => {
    if ((window as any).__auditConsoleListener) {
        return;
    }
    (window as any).__auditConsoleListener = true;
    (window as any).__auditConsoleErrors = 0;

    window.addEventListener("error", () => {
        (window as any).__auditConsoleErrors += 1;
    });
    window.addEventListener("unhandledrejection", () => {
        (window as any).__auditConsoleErrors += 1;
    });
};

initConsoleListener();

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message?.type === "EXTRACT_PAGE") {
        try {
            const data = extractAllData();
            sendResponse({ ok: true, data });
        } catch (error) {
            sendResponse({ ok: false, error: (error as Error).message });
        }
    }
    return true;
});
