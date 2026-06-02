import type { AIReportOutput, Issue } from "@shared/types";

type SimpleIssue = { issue: string; fix?: string };

const renderIssues = (items: SimpleIssue[]): string => {
    if (!items?.length) {
        return "<div class='muted'>No issues captured.</div>";
    }
    return items
        .map(
            (item) => `
      <div class="issue-item">
        <strong>${item.issue}</strong>
        <div class="muted">${item.fix}</div>
      </div>
    `
        )
        .join("");
};

export const renderIssuesList = (
    aiReport: AIReportOutput | null,
    rawIssues: Issue[],
    containerCritical: HTMLElement,
    containerMedium: HTMLElement,
    containerQuick: HTMLElement
): void => {
    const rawCritical = rawIssues.filter((item) => item.severity === "critical");
    const rawMedium = rawIssues.filter((item) => item.severity === "medium");
    const rawQuick = rawIssues.filter((item) => item.severity === "quick-win");

    const critical = rawCritical.length ? rawCritical : aiReport?.criticalIssues || [];
    const medium = rawMedium.length ? rawMedium : aiReport?.mediumIssues || [];
    const quick = rawQuick.length ? rawQuick : aiReport?.quickWins || [];

    containerCritical.innerHTML = renderIssues(critical);
    containerMedium.innerHTML = renderIssues(medium);
    containerQuick.innerHTML = renderIssues(quick);
};
