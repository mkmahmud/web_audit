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
    const critical = aiReport?.criticalIssues?.length
        ? aiReport.criticalIssues
        : rawIssues.filter((item) => item.severity === "critical");
    const medium = aiReport?.mediumIssues?.length
        ? aiReport.mediumIssues
        : rawIssues.filter((item) => item.severity === "medium");
    const quick = aiReport?.quickWins?.length
        ? aiReport.quickWins
        : rawIssues.filter((item) => item.severity === "quick-win");

    containerCritical.innerHTML = renderIssues(critical);
    containerMedium.innerHTML = renderIssues(medium);
    containerQuick.innerHTML = renderIssues(quick);
};
