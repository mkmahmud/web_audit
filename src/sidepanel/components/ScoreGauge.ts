export const renderScoreGauge = (score: number): string => {
    const normalized = Math.min(Math.max(score, 0), 100);
    const radius = 40;
    const circumference = 2 * Math.PI * radius;
    const offset = circumference - (normalized / 100) * circumference;

    return `
    <div class="gauge">
      <svg width="120" height="120" viewBox="0 0 120 120">
        <circle cx="60" cy="60" r="${radius}" stroke="rgba(148,163,184,0.2)" stroke-width="12" fill="none" />
        <circle cx="60" cy="60" r="${radius}" stroke="var(--accent)" stroke-width="12" fill="none"
          stroke-dasharray="${circumference}" stroke-dashoffset="${offset}" stroke-linecap="round" />
        <text x="60" y="65" text-anchor="middle" font-size="20" fill="#e2e8f0">${normalized}%</text>
      </svg>
      <div class="gauge-label">Lead Conversion</div>
    </div>
  `;
};
