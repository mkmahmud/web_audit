import type { AIReportOutput } from "@shared/types";

export const setOutreach = (aiReport: AIReportOutput | null): void => {
    const subject = document.getElementById("email-subject") as HTMLInputElement;
    const email = document.getElementById("email-body") as HTMLTextAreaElement;
    const linkedin = document.getElementById("linkedin-body") as HTMLTextAreaElement;
    const call = document.getElementById("call-script") as HTMLTextAreaElement;

    subject.value = aiReport?.outreachEmail?.subject || "";
    email.value = aiReport?.outreachEmail?.body || "";
    linkedin.value = aiReport?.outreachLinkedIn || "";
    call.value = aiReport?.outreachCallScript || "";
};
