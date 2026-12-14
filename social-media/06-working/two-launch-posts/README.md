# Two Curve launch graphics

Current brief: two separate social images based on the owner's supplied calculator/glass and watchlist/light-field references. These are original, editable compositions. No application frontend was changed and no image generation was used.

## Designs

**CDK — Integrate Faster**: 2:1 composition; dark warm backdrop, blurred API terms, actual refractive 3D glass, amber metal rim and the original Curve emblem's three arcs inside the tile. Inter typography stays sharp above the 3D scene. Curve branding remains upper-right. The hero's warm cast comes from its studio reflections; the source emblem geometry and SVG master are preserved.

**Know Your Stellar App Traffic**: 20:19 composition; black upper field, blue light threads falling into an ivory-white horizon, open central typography, floating country/browser/device circles. These are decorative illustrations of traffic dimensions, not actual visitor records or integration endorsements. No invented user counts or personal profiles appear.

## Files and rendering

- `cdk.html`, `cdk.js`: editable layout and Three.js glass.
- `traffic.html`, `traffic.js`: original Canvas illustration, rendered at 3600×3420.
- `render.cjs`: launches local Chrome, checks fonts and assets, writes PNGs and metadata.
- `assets/`: actual browser SVGs and a display copy of the existing Stellar logo.

From the repository root:

```powershell
node social-media/06-working/two-launch-posts/render.cjs --preview
node social-media/06-working/two-launch-posts/render.cjs
```

Uses the existing isolated Three.js dependency in `06-working/cdk-render`, local Inter font, original Curve assets and the existing Playwright helper. No root application dependency is changed.

Exports go to `05-exports/x` with timestamped names and inspection previews. CDK is 4096×2048; traffic is 3600×3420. These are generated at their export resolutions, not enlarged versions of the preview PNGs. The background terms are deliberately defocused; copy, logo geometry and browser SVGs remain sharp. File sizes are not padded.

## Reference and asset attribution

- First composition: [Raycast calculator reference on Posts](https://posts.design/m/raycast-ios-calculator-feature-card-2026-04-07), [original Raycast post](https://bsky.app/profile/raycast.com/post/3mivwrx4p542v). The reference supplied the broad composition, warm glass and blurred contextual labels; its calculator artwork, branding and interface are not reused.
- Second composition: the owner's uploaded watchlist image. Its black-to-blue-to-white field, vertical light threads and floating circles inform the new traffic illustration. Its people, NFT artwork and brand assets are not reused.
- Chrome: `https://github.com/alrra/browser-logos/blob/master/src/chrome/chrome.svg`.
- Firefox: `https://github.com/alrra/browser-logos/blob/master/src/firefox/firefox.svg`.
- Stellar: display copy from this project's `public/brands/stellar.svg`; see `public/brands/SOURCES.md` for original source.
- Curve: unchanged master `01-brand-assets/logos/curve-mark-green.svg`; 3D arcs follow the exact path and use transforms from that file.
- Country flags and device symbols: original vector/canvas construction.
- Inter: local font with its OFL license in `01-brand-assets/fonts`.

## Image generation revision — current review assets

The owner explicitly requested ChatGPT image generation for this revision. The built-in `image_gen` tool was used for both images; this supersedes the earlier code-rendered drafts for review.

- `05-exports/x/curve-cdk-glass-imagegen-v2.png` — 1774×887 original generated PNG. CDK lettering is the main focus; the Curve emblem is a small signature inside the glass.
- `05-exports/x/curve-stellar-traffic-people-imagegen-v2.png` — 1287×1222 original generated PNG. Fictional photographic/illustrated adult portraits replace the flags and application/device icons. Exact headline retained; black/deep-green/lime light field follows Curve branding.

These are the generated originals, without artificial enlargement or file padding. Exact prompts and reference inputs are saved in `imagegen-prompts-v2.json`. Earlier editable code drafts are preserved.
