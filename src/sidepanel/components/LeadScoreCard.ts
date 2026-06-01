import type { LeadScoreResult } from "@shared/types";

export const renderLeadScoreCard = (lead: LeadScoreResult): string => {
    return `
    <h3>Lead Intelligence</h3>
    <div class="metric-row"><span>Conversion Probability</span><span>${lead.conversionProbability}%</span></div>
    <div class="metric-row"><span>ICP Fit Score</span><span>${lead.icpFitScore}</span></div>
    <div class="metric-row"><span>Estimated Value</span><span>${lead.estimatedProjectValue}</span></div>
    <div class="metric-row"><span>Urgency</span><span>${lead.urgencyLevel}</span></div>
    <div class="metric-row"><span>Recommended Offer</span><span>${lead.recommendedService}</span></div>
  `;
};
