# Full Overview captures

Owner-requested raw full-page UI screenshots for later social post design. These include the sidebar, Overview banner, four metric cards, activity lists and complete usage chart. They are not banner-only crops or finished social compositions.

- Blue/Frost: illustrative banner growth 8.4% (displayed as 08.4 by the original dial geometry).
- Red/Ember: illustrative banner growth 32.6%.
- Both PNGs are 4320 x 3411, captured directly at 3x device scale with a 1440 x 1137 viewport. No upscaling or image generation.
- Normal Overview remains Ember/red with its existing 18.7% sample value. The export overrides are development-only and do not change stored data or the metric cards.

Reproduce through the existing Playwright CLI with output/playwright/capture-overview-pages.js. Banner capture waits for the real shader-ready marker. All displayed values are illustrative UI fixtures.
