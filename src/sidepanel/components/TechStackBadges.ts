import type { TechStackItem } from "@shared/types";

export const renderTechStack = (stack: TechStackItem[]): string => {
    if (!stack.length) {
        return "<span class='muted'>No stack detected</span>";
    }
    return stack
        .map((item) => `<span class="badge-pill">${item.name}</span>`)
        .join("");
};
