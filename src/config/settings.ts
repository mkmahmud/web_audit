import { DEFAULT_SETTINGS } from "@shared/constants";
import type { Settings } from "@shared/types";

const SETTINGS_KEY = "settings";
const ENCRYPTION_KEY = "settingsKey";

const toArrayBuffer = (value: string): ArrayBuffer => {
    const encoder = new TextEncoder();
    return encoder.encode(value).buffer;
};

const fromArrayBuffer = (buffer: ArrayBuffer): string => {
    const decoder = new TextDecoder();
    return decoder.decode(buffer);
};

const getCryptoKey = async (): Promise<CryptoKey> => {
    const stored = await chrome.storage.local.get(ENCRYPTION_KEY);
    if (stored[ENCRYPTION_KEY]) {
        return await crypto.subtle.importKey(
            "jwk",
            stored[ENCRYPTION_KEY],
            { name: "AES-GCM" },
            true,
            ["encrypt", "decrypt"]
        );
    }
    const key = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, true, [
        "encrypt",
        "decrypt"
    ]);
    const exported = await crypto.subtle.exportKey("jwk", key);
    await chrome.storage.local.set({ [ENCRYPTION_KEY]: exported });
    return key;
};

const encryptValue = async (value: string): Promise<string> => {
    if (!value) {
        return "";
    }
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const key = await getCryptoKey();
    const encrypted = await crypto.subtle.encrypt(
        { name: "AES-GCM", iv },
        key,
        toArrayBuffer(value)
    );
    const result = new Uint8Array(iv.byteLength + encrypted.byteLength);
    result.set(iv, 0);
    result.set(new Uint8Array(encrypted), iv.byteLength);
    return btoa(String.fromCharCode(...result));
};

const decryptValue = async (value: string): Promise<string> => {
    if (!value) {
        return "";
    }
    const data = Uint8Array.from(atob(value), (c) => c.charCodeAt(0));
    const iv = data.slice(0, 12);
    const encrypted = data.slice(12);
    const key = await getCryptoKey();
    const decrypted = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, key, encrypted);
    return fromArrayBuffer(decrypted);
};

export const getSettings = async (): Promise<Settings> => {
    const stored = await chrome.storage.local.get(SETTINGS_KEY);
    const raw = stored[SETTINGS_KEY] as Settings | undefined;
    if (!raw) {
        return { ...DEFAULT_SETTINGS };
    }
    const apiKey = await decryptValue(raw.apiKey || "");
    const pageSpeedApiKey = await decryptValue(raw.pageSpeedApiKey || "");
    return {
        ...DEFAULT_SETTINGS,
        ...raw,
        apiKey,
        pageSpeedApiKey
    };
};

export const saveSettings = async (settings: Settings): Promise<void> => {
    const encryptedApiKey = await encryptValue(settings.apiKey || "");
    const encryptedPageSpeedKey = await encryptValue(settings.pageSpeedApiKey || "");
    const payload: Settings = {
        ...settings,
        apiKey: encryptedApiKey,
        pageSpeedApiKey: encryptedPageSpeedKey
    };
    await chrome.storage.local.set({ [SETTINGS_KEY]: payload });
};
