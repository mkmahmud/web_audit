# Web Audit Side Panel Extension

## Prerequisites
- Node.js 18+
- npm 9+

## Setup
1. Install dependencies:
   - `npm install`
2. Build the extension:
   - `npm run build`
3. Load the extension in Chrome:
   - Go to `chrome://extensions`
   - Enable **Developer mode**
   - Click **Load unpacked** and select the `extension` folder

## Configuration
Open the side panel, click the gear icon, and set:
- OpenAI API key
- Agency name
- Accent color
- Optional PageSpeed Insights API key

## First Audit
- Click the extension icon to open the side panel.
- The active tab is audited automatically (unless auto-audit is disabled).
- Click **Run Full Audit** to re-run manually.
- Click **Download PDF Report** for a client-ready report.

## Build Output
The build output is emitted to the `extension` folder.

## Notes
- Lighthouse metrics are pulled from PageSpeed Insights (PSI). If PSI fails, the extension falls back to in-page web-vitals estimates.
- No data is sent anywhere except OpenAI and PSI when enabled.

## Sample Audit Output
See `sample-audit.json` for the expected AuditReport shape.
