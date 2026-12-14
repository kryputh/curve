# Curve social-media preset

Start with [the design rules](02-presets/STYLE.md), then edit [the showcase template](03-templates/x-product-showcase.html). The latest graphic is the current reference; rejected iterations are not style references.

## Folders

- `01-brand-assets/`: original green Curve emblem, Inter font and license.
- `02-presets/`: colour, type, layout and export settings.
- `03-templates/`: editable HTML/CSS layout and `content.json` for copy.
- `04-references/`: latest visual direction and real dashboard screenshots.
- `05-exports/x/`: finished PNGs, including the existing 4096px graphic.
- `06-working/`: drafts, separate from finished exports.
- `scripts/`: PNG export and validation.

## Export

From the project root:

```powershell
node social-media/scripts/export.cjs x-landscape
```

This creates a timestamped 4096 × 2304 PNG without replacing earlier exports. `x-square` and `x-portrait` use the same style with different layouts. The renderer uses Playwright and local Chrome, including the existing cached Playwright installation. On a new machine, install Playwright and Chrome first.

Open the HTML directly for a quick preview. The export script applies `content.json`. Everything is local; no image-generation service is used. The HTML is an editable starting point; the retained reference remains the visual guide.

Export pixels and legibility matter more than megabytes. PNG is lossless: never pad a file to fake quality. The existing 4096px reference was upscaled. Use fresh high-resolution app captures when finer UI text is needed.
# Metrics momentum draft

The two saved full Overview captures are paired in `03-templates/x-metrics-momentum.html`, using the existing forest palette, upper-right logo and foreground frost. Copy and capture paths live in `03-templates/metrics-momentum.json`.

Export: `node social-media/scripts/export.cjs x-landscape momentum` (4096 x 2304 PNG). Values in the screenshots are illustrative; this is a product graphic, not a measured growth claim. The original showcase template and exports remain intact.

