export const clamp = (value: number, min: number, max: number): number =>
    Math.min(Math.max(value, min), max);

export const withTimeout = async <T>(
    promise: Promise<T>,
    timeoutMs: number,
    timeoutMessage: string
): Promise<T> => {
    let timeoutId: number | undefined;
    const timeoutPromise = new Promise<T>((_, reject) => {
        timeoutId = globalThis.setTimeout(() => reject(new Error(timeoutMessage)), timeoutMs);
    });
    try {
        return await Promise.race([promise, timeoutPromise]);
    } finally {
        if (timeoutId) {
            globalThis.clearTimeout(timeoutId);
        }
    }
};

export const safeJsonParse = <T>(value: string, fallback: T): T => {
    try {
        return JSON.parse(value) as T;
    } catch {
        return fallback;
    }
};

export const nowIso = (): string => new Date().toISOString();

export const formatDateTime = (iso: string): string => {
    const date = new Date(iso);
    return date.toLocaleString();
};

export const isRestrictedUrl = (url: string): boolean => {
    return (
        url.startsWith("chrome://") ||
        url.startsWith("chrome-extension://") ||
        url.startsWith("edge://") ||
        url.startsWith("about:")
    );
};

export const hostFromUrl = (url: string): string => {
    try {
        return new URL(url).hostname.replace(/^www\./, "");
    } catch {
        return url;
    }
};
