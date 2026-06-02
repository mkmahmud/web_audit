export type Severity = "critical" | "medium" | "quick-win";

export interface SocialLink {
    platform: string;
    url: string;
}

export interface SiteBranding {
    name: string;
    logoUrl: string;
    socialLinks: SocialLink[];
}

export interface SEOData {
    title: string;
    metaDescription: string;
    metaKeywords: string;
    ogTags: Record<string, string>;
    twitterTags: Record<string, string>;
    canonical: string;
    robots: string;
    structuredDataTypes: string[];
    sitemapLink: string;
}

export interface ContentStructure {
    h1Count: number;
    headings: Record<string, number>;
    wordCount: number;
    paragraphCount: number;
    internalLinks: number;
    externalLinks: number;
    brokenLinkHints: number;
    duplicateContentHints: string[];
    readingLevel: string;
}

export interface MediaAssets {
    imageCount: number;
    imagesMissingAlt: number;
    imagesMissingDimensions: number;
    lazyLoadedImages: number;
    videoEmbeds: number;
    largeImageHints: number;
}

export interface UXData {
    ctaCount: number;
    ctaAboveFoldCount: number;
    formsDetected: boolean;
    phoneDetected: boolean;
    addressDetected: boolean;
    liveChatDetected: boolean;
    socialProofDetected: boolean;
    exitIntentDetected: boolean;
    stickyHeaderDetected: boolean;
    cookieBannerDetected: boolean;
}

export interface MobileTechnical {
    viewportConfigured: boolean;
    baseFontSize: number;
    tapTargetIssues: number;
    httpsEnabled: boolean;
    mixedContentHints: number;
    consoleErrorCount: number;
    resourceCount: number;
}

export interface BusinessSignals {
    businessType: string;
    pricingPage: boolean;
    aboutPage: boolean;
    blogPage: boolean;
    jobsPage: boolean;
    ecommerceSignals: boolean;
    brandQualityScore: number;
    lastUpdatedYear: number | null;
}

export interface TechStackItem {
    name: string;
    category: string;
    version?: string;
    confidence: "high" | "medium" | "low";
}

export interface PerformanceData {
    lighthouseScore: number | null;
    lcp: string;
    cls: number | null;
    tbt: string;
    fcp: string;
    speedIndex: string;
    tti: string;
    bestPracticesScore: number | null;
    accessibilityScore: number | null;
    seoScore: number | null;
    dataSource: "psi" | "web-vitals" | "none";
    warnings: string[];
}

export interface Issue {
    severity: Severity;
    issue: string;
    fix?: string;
}

export interface LeadScoreResult {
    conversionProbability: number;
    leadTier: "Cold" | "Warm" | "Hot";
    icpFitScore: number;
    estimatedProjectValue: string;
    urgencyLevel: "Low" | "Medium" | "High" | "Critical";
    painSignals: string[];
    recommendedService: string;
    outreachAngle: string;
}

export interface AIReportOutput {
    executiveSummary: string;
    overallHealthGrade: string;
    criticalIssues: Array<{
        issue: string;
        businessImpact: string;
        fix: string;
        effortLevel: "Low" | "Medium" | "High";
        priorityRank: number;
    }>;
    mediumIssues: Array<{
        issue: string;
        businessImpact: string;
        fix: string;
        effortLevel: "Low" | "Medium" | "High";
        priorityRank: number;
    }>;
    quickWins: Array<{
        issue: string;
        businessImpact: string;
        fix: string;
        effortLevel: "Low" | "Medium" | "High";
        priorityRank: number;
    }>;
    seoRecommendations: string[];
    performanceRecommendations: string[];
    uxRecommendations: string[];
    techStackInsights: string;
    fixRoadmap: {
        phase1: { label: string; tasks: string[] };
        phase2: { label: string; tasks: string[] };
        phase3: { label: string; tasks: string[] };
    };
    outreachEmail: { subject: string; body: string };
    outreachLinkedIn: string;
    outreachCallScript: string;
}

export interface AuditReport {
    url: string;
    auditedAt: string;
    siteBrand?: SiteBranding;
    seo: SEOData;
    content: ContentStructure;
    media: MediaAssets;
    ux: UXData;
    mobile: MobileTechnical;
    techStack: TechStackItem[];
    businessSignals: BusinessSignals;
    performance: PerformanceData;
    leadScore: LeadScoreResult;
    aiReport: AIReportOutput | null;
    rawIssues: Issue[];
    warnings: string[];
}

export interface ExtractedData {
    siteBrand: SiteBranding;
    seo: SEOData;
    content: ContentStructure;
    media: MediaAssets;
    ux: UXData;
    mobile: MobileTechnical;
    techStack: TechStackItem[];
    businessSignals: BusinessSignals;
    rawIssues: Issue[];
}

export interface Settings {
    apiKey: string;
    openAiModel: "gpt-4o" | "gpt-3.5-turbo";
    agencyName: string;
    accentColor: string;
    aiAssist: boolean;
    includeLighthouse: boolean;
    autoAudit: boolean;
    pageSpeedApiKey: string;
}

export type AuditProgressStage =
    | "starting"
    | "extracting"
    | "performance"
    | "scoring"
    | "ai"
    | "ready"
    | "error";

export interface AuditProgressMessage {
    type: "AUDIT_PROGRESS";
    stage: AuditProgressStage;
    message: string;
    tabId: number;
}

export interface AuditCompleteMessage {
    type: "AUDIT_COMPLETE";
    report: AuditReport;
    tabId: number;
}

export interface AuditErrorMessage {
    type: "AUDIT_ERROR";
    error: string;
    tabId: number;
}

export interface StartAuditMessage {
    type: "START_AUDIT";
    tabId: number;
    url: string;
    force: boolean;
}

export interface DownloadPdfMessage {
    type: "DOWNLOAD_PDF";
    tabId: number;
    report: AuditReport;
}
