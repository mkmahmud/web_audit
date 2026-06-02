import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import type { AuditReport, Settings } from "@shared/types";
import { hostFromUrl } from "@shared/utils";

export const generatePdf = (report: AuditReport, settings: Settings, logoDataUrl?: string): string => {
    const doc = new jsPDF({ unit: "mm", format: "a4" });
    const accent = settings.accentColor || "#6366f1";
    const agency = settings.agencyName || "Your Agency";
    const siteBrand = report.siteBrand || { name: hostFromUrl(report.url), logoUrl: "", socialLinks: [] };
    let page = 1;

    const hexToRgb = (hex: string): [number, number, number] => {
        const cleaned = hex.replace("#", "");
        const full = cleaned.length === 3
            ? cleaned.split("").map((c) => `${c}${c}`).join("")
            : cleaned;
        if (full.length !== 6) {
            return [99, 102, 241];
        }
        const num = parseInt(full, 16);
        return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
    };

    const accentRgb = hexToRgb(accent);

    const addFooter = (): void => {
        doc.setFontSize(11);
        doc.setTextColor(120);
        doc.text(`Page ${page}`, 200, 290, { align: "right" });
    };

    const addSectionTitle = (title: string, y: number): void => {
        doc.setFont("helvetica", "bold");
        doc.setFontSize(20);
        doc.setTextColor(accent);
        doc.text(title, 20, y);
        doc.setDrawColor(accentRgb[0], accentRgb[1], accentRgb[2]);
        doc.setLineWidth(0.4);
        doc.line(20, y + 2, 190, y + 2);
        doc.setTextColor(40);
        doc.setFont("helvetica", "normal");
    };

    const addPage = (): void => {
        if (page > 1) {
            doc.addPage();
        }
        page += page > 1 ? 1 : 0;
    };

    const nextPage = (): void => {
        doc.addPage();
        page += 1;
    };

    const drawCoverPattern = (): void => {
        const baseX = 24;
        const baseY = 120;
        const ringCount = 7;
        const step = 8;

        for (let ring = 0; ring < ringCount; ring += 1) {
            const radius = 18 + ring * step;
            const squares = 8 + ring * 2;
            for (let i = 0; i < squares; i += 1) {
                const angle = (Math.PI * 1.2 * i) / squares - Math.PI * 0.2;
                const x = baseX + Math.cos(angle) * radius;
                const y = baseY + Math.sin(angle) * radius;
                const size = 4 + (ring % 2);
                const shade = 220 - ring * 12;
                doc.setFillColor(shade, shade + 5, shade + 10);
                if (ring % 3 === 0) {
                    doc.setFillColor(accentRgb[0], accentRgb[1], accentRgb[2]);
                }
                doc.rect(x, y, size, size, "F");
            }
        }
    };

    doc.setFillColor(248, 249, 252);
    doc.rect(0, 0, 210, 297, "F");
    doc.setFillColor(accentRgb[0], accentRgb[1], accentRgb[2]);
    doc.rect(0, 0, 210, 20, "F");
    if (logoDataUrl) {
        try {
            doc.addImage(logoDataUrl, "PNG", 20, 5, 10, 10);
        } catch {
            // Ignore logo rendering failures.
        }
    }
    doc.setTextColor(255);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.text(agency.toUpperCase(), 34, 13);
    doc.text(siteBrand.name || hostFromUrl(report.url), 190, 13, { align: "right" });
    doc.setTextColor(40);
    drawCoverPattern();
    doc.setFont("helvetica", "bold");
    doc.setFontSize(30);
    doc.setTextColor(accent);
    doc.text("Website", 120, 126);
    doc.text("Audit", 120, 142);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(12);
    doc.setTextColor(70);
    doc.text(siteBrand.name || report.url, 120, 158, { maxWidth: 70 });
    doc.setFontSize(10);
    doc.text(report.url, 120, 166, { maxWidth: 70 });
    doc.text(`Audit date: ${new Date(report.auditedAt).toLocaleDateString()}`, 120, 170);
    if (siteBrand.socialLinks.length) {
        doc.setFontSize(9);
        doc.setTextColor(90);
        doc.text("Social", 120, 178);
        const socialList = siteBrand.socialLinks
            .slice(0, 4)
            .map((item) => `${item.platform}: ${item.url}`);
        doc.text(socialList, 120, 184, { maxWidth: 70 });
    }
    doc.setFont("helvetica", "bold");
    doc.setFontSize(50);
    doc.setTextColor(40);
    doc.text(report.aiReport?.overallHealthGrade || "N/A", 120, 200);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(80);
    doc.setFontSize(12);
    doc.text("Overall Health Grade", 120, 210);
    addFooter();

    nextPage();
    addSectionTitle("Executive Dashboard", 20);
    autoTable(doc, {
        startY: 28,
        head: [["Performance", "SEO", "UX", "Accessibility", "Overall"]],
        body: [[
            report.performance.lighthouseScore ?? "-",
            report.performance.seoScore ?? "-",
            report.leadScore.icpFitScore,
            report.performance.accessibilityScore ?? "-",
            report.aiReport?.overallHealthGrade || "-"
        ]],
        theme: "striped",
        styles: { fontSize: 11, cellPadding: 3 },
        headStyles: { fillColor: accentRgb, textColor: 255, fontStyle: "bold" }
    });
    const summaryStart = (doc as any).lastAutoTable?.finalY ? (doc as any).lastAutoTable.finalY + 10 : 70;
    doc.setFontSize(12);
    doc.text(`Lead Conversion Probability: ${report.leadScore.conversionProbability}%`, 20, summaryStart);
    doc.text(`Lead Tier: ${report.leadScore.leadTier}`, 20, summaryStart + 8);
    doc.text(`Estimated Project Value: ${report.leadScore.estimatedProjectValue}`, 20, summaryStart + 16);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.text("Exclusive Summary", 20, summaryStart + 30);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(11);
    const summaryLines = doc.splitTextToSize(report.aiReport?.executiveSummary || "AI analysis unavailable.", 170);
    doc.text(summaryLines, 20, summaryStart + 38);
    addFooter();

    nextPage();
    addSectionTitle("Issues and Insights", 20);
    const raw = report.rawIssues || [];
    const issueRows = raw.length
        ? raw.map((item) => {
            const label = item.severity === "quick-win"
                ? "Quick Win"
                : item.severity === "critical"
                    ? "Critical"
                    : "Medium";
            return [label, item.issue, item.fix || "-"];
        })
        : [["-", "No issues detected", "-"]];
    autoTable(doc, {
        startY: 28,
        head: [["Severity", "Issue", "Fix"]],
        body: issueRows.length ? issueRows : [["-", "No issues detected", "-"]],
        theme: "striped",
        styles: { fontSize: 11, cellPadding: 3 },
        headStyles: { fillColor: accentRgb, textColor: 255, fontStyle: "bold" },
        didParseCell: (data) => {
            if (data.section !== "body") return;
            const severity = (data.row.raw?.[0] || "").toString();
            const isCritical = severity === "Critical";
            const isMedium = severity === "Medium";
            const isQuick = severity === "Quick Win";
            if (isCritical || isMedium || isQuick) {
                const color = isCritical ? [239, 68, 68] : isMedium ? [245, 158, 11] : accentRgb;
                data.cell.styles.fillColor = color;
                data.cell.styles.textColor = isMedium ? 20 : 255;
            }
        }
    });
    const insightY = (doc as any).lastAutoTable?.finalY ? (doc as any).lastAutoTable.finalY + 8 : 80;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.text("Key Insights", 20, insightY);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(11);
    const insightLines = doc.splitTextToSize(
        report.leadScore.painSignals.join(" \n ") || "No insights detected.",
        170
    );
    doc.text(insightLines, 20, insightY + 8);
    addFooter();

    nextPage();
    addSectionTitle("Performance Report", 20);
    autoTable(doc, {
        startY: 28,
        head: [["Metric", "Value"]],
        body: [
            ["Lighthouse Score", report.performance.lighthouseScore ?? "-"],
            ["LCP", report.performance.lcp || "-"],
            ["CLS", report.performance.cls ?? "-"],
            ["TBT", report.performance.tbt || "-"],
            ["FCP", report.performance.fcp || "-"]
        ],
        theme: "striped",
        styles: { fontSize: 11, cellPadding: 3 },
        headStyles: { fillColor: accentRgb, textColor: 255, fontStyle: "bold" }
    });
    const perfY = (doc as any).lastAutoTable?.finalY ? (doc as any).lastAutoTable.finalY + 8 : 90;
    doc.setFontSize(12);
    doc.text((report.aiReport?.performanceRecommendations || []).join("\n") || "-", 20, perfY, {
        maxWidth: 170
    });
    addFooter();

    nextPage();
    addSectionTitle("SEO Report", 20);
    autoTable(doc, {
        startY: 28,
        head: [["Check", "Status"]],
        body: [
            ["Title tag", report.seo.title ? "Pass" : "Fail"],
            ["Meta description", report.seo.metaDescription ? "Pass" : "Fail"],
            ["Structured data", report.seo.structuredDataTypes.length ? "Pass" : "Fail"],
            ["Canonical", report.seo.canonical ? "Pass" : "Fail"],
            ["Open Graph", Object.keys(report.seo.ogTags).length ? "Pass" : "Fail"]
        ],
        theme: "striped",
        styles: { fontSize: 11, cellPadding: 3 },
        headStyles: { fillColor: accentRgb, textColor: 255, fontStyle: "bold" }
    });
    const seoY = (doc as any).lastAutoTable?.finalY ? (doc as any).lastAutoTable.finalY + 8 : 90;
    doc.setFontSize(12);
    doc.text((report.aiReport?.seoRecommendations || []).join("\n") || "-", 20, seoY, {
        maxWidth: 170
    });
    addFooter();

    nextPage();
    addSectionTitle("UX and Conversion Report", 20);
    autoTable(doc, {
        startY: 28,
        head: [["Signal", "Status"]],
        body: [
            ["CTA present", report.ux.ctaCount > 0 ? "Pass" : "Fail"],
            ["Forms detected", report.ux.formsDetected ? "Pass" : "Fail"],
            ["Social proof", report.ux.socialProofDetected ? "Pass" : "Fail"],
            ["Live chat", report.ux.liveChatDetected ? "Pass" : "Fail"],
            ["Mobile viewport", report.mobile.viewportConfigured ? "Pass" : "Fail"]
        ],
        theme: "striped",
        styles: { fontSize: 11, cellPadding: 3 },
        headStyles: { fillColor: accentRgb, textColor: 255, fontStyle: "bold" }
    });
    const uxY = (doc as any).lastAutoTable?.finalY ? (doc as any).lastAutoTable.finalY + 8 : 90;
    doc.setFontSize(12);
    doc.text((report.aiReport?.uxRecommendations || []).join("\n") || "-", 20, uxY, {
        maxWidth: 170
    });
    addFooter();

    if (report.techStack.length || report.aiReport?.techStackInsights) {
        nextPage();
        addSectionTitle("Tech Stack Report", 20);
        autoTable(doc, {
            startY: 28,
            head: [["Technology", "Category", "Confidence"]],
            body: report.techStack.map((item) => [item.name, item.category, item.confidence]),
            theme: "striped",
            styles: { fontSize: 11, cellPadding: 3 },
            headStyles: { fillColor: accentRgb, textColor: 255, fontStyle: "bold" }
        });
        const techY = (doc as any).lastAutoTable?.finalY ? (doc as any).lastAutoTable.finalY + 8 : 90;
        doc.setFontSize(12);
        doc.text(report.aiReport?.techStackInsights || "-", 20, techY, { maxWidth: 170 });
        addFooter();
    }

    if (report.aiReport?.fixRoadmap) {
        nextPage();
        addSectionTitle("Fix Roadmap", 20);
        autoTable(doc, {
            startY: 28,
            head: [["Phase", "Tasks"]],
            body: [
                [report.aiReport?.fixRoadmap.phase1.label || "Phase 1", (report.aiReport?.fixRoadmap.phase1.tasks || []).join(", ")],
                [report.aiReport?.fixRoadmap.phase2.label || "Phase 2", (report.aiReport?.fixRoadmap.phase2.tasks || []).join(", ")],
                [report.aiReport?.fixRoadmap.phase3.label || "Phase 3", (report.aiReport?.fixRoadmap.phase3.tasks || []).join(", ")]
            ],
            theme: "striped",
            styles: { fontSize: 11, cellPadding: 3 },
            headStyles: { fillColor: accentRgb, textColor: 255, fontStyle: "bold" }
        });
        addFooter();
    }

    if (report.aiReport?.outreachEmail?.subject || report.aiReport?.outreachLinkedIn || report.aiReport?.outreachCallScript) {
        nextPage();
        addSectionTitle("Client Outreach Package", 20);
        doc.setFontSize(12);
        doc.setFont("helvetica", "bold");
        doc.text("Email", 20, 32);
        doc.setFont("helvetica", "normal");
        const emailLines = doc.splitTextToSize(`Subject: ${report.aiReport?.outreachEmail.subject || ""}\n${report.aiReport?.outreachEmail.body || ""}`, 170);
        doc.text(emailLines, 20, 40);
        const emailEnd = 40 + emailLines.length * 5;
        doc.setFont("helvetica", "bold");
        doc.text("LinkedIn", 20, emailEnd + 12);
        doc.setFont("helvetica", "normal");
        const linkedLines = doc.splitTextToSize(report.aiReport?.outreachLinkedIn || "", 170);
        doc.text(linkedLines, 20, emailEnd + 20);
        const linkedEnd = emailEnd + 20 + linkedLines.length * 5;
        doc.setFont("helvetica", "bold");
        doc.text("Call Script", 20, linkedEnd + 12);
        doc.setFont("helvetica", "normal");
        const callLines = doc.splitTextToSize(report.aiReport?.outreachCallScript || "", 170);
        doc.text(callLines, 20, linkedEnd + 20);
        addFooter();
    }

    return doc.output("datauristring");
};

export const getPdfFilename = (url: string): string => {
    const host = hostFromUrl(url);
    const date = new Date().toISOString().split("T")[0];
    return `audit-${host}-${date}.pdf`;
};
