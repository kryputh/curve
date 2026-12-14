# CDK — Integrate Faster · 48-second story

This supersedes the 15-second teaser as the main review cut. The original remains available. All artwork is editable Canvas code; no generated images, copied reference footage, or application frontend changes.

## Story and visual direction

A silent-readable product film for developers who do not yet know CDK. The film explains the setup work before revealing the kit, then demonstrates a complete integration sequence and shows a measured result.

The owner's latest naming instruction is represented as **Core Development Kit** in `story.json`. This changes only film copy, not the package API or application naming.

| Time | On-screen story | Visual/motion |
| --- | --- | --- |
| 0–3.2 | You wanted API telemetry. Not another setup project. Requests. Errors. Latency. | White field, large black type, expanding lime strip |
| 3.2–7.2 | OpenTelemetry setup adds up. Instrumentation. Metrics. Exporters. | Dark green lighting, three staggered code surfaces |
| 7.2–11.6 | CDK. Core Development Kit. API telemetry for Node.js. | Full lime cut, oversized black wordmark reveal |
| 11.6–15.2 | Your app. One kit. Connected. | Midnight-blue lighting, animated App → CDK → Curve flow |
| 15.2–18.2 | Install CDK. | Actual tarball install command typed in a terminal |
| 18.2–23.2 | Set your project connection. | Light environment file with endpoint, project write key, service |
| 23.2–29 | Add one import. | Actual register import types, underline, camera push into code |
| 29–33.2 | Run your app. Send requests. | Recorded request paths/statuses, then OTLP export count |
| 33.2–38 | See what your API is doing. | Measured requests, errors and mean latency on deep green |
| 38–43 | Built on OpenTelemetry. No separate Collector to deploy. | White contrast cut and simplified architecture; Node HTTP/HTTPS/Express scope |
| 43–48 | CDK. Integrate Faster. | Dark lockup with moving light plane and brand name |

Reference: [Legend Capital on Posts](https://posts.design/we-re-launching-legend-capital-2026-11-19), [original source](https://x.com/legendtrade/status/2123477535673520143). The new cut borrows the contrast changes, decisive transitions and camera focus, rather than holding one editor against one background. Reference stills were inspected locally and its scene sequence was retrieved through Posts. The original 48-second audio timeline from the owner's uploaded file is used, with a 0.6-second ending fade. No voiceover is added.

## Actual product evidence

`capture-proof.cjs` sends 12 real HTTP requests through the existing CDK register entry point and captures its real OTLP histogram export in an isolated temporary HTTP receiver. It does not provision a database, alter the application, write project data or contact a hosted service. It intentionally includes one 503. Counts, status bars and the latency trace are drawn from `proof.json`. They are labelled as a local request run, not production traffic.

The metrics screen is a graphic presentation of that captured output, not a screenshot or claim about a production dashboard. The conceptual OpenTelemetry setup cards are explanatory excerpts. Configuration examples use placeholders; no real keys are displayed. Current package delivery is a tarball, so the film does not advertise an unavailable registry install.

## Render

```powershell
# Scene/contact-sheet preview, no full encode
node social-media/06-working/cdk-film/render.cjs --story --preview

# Full 1920×1080, 30fps, H.264/AAC film
node social-media/06-working/cdk-film/render.cjs --story
```

The tool uses the existing Chrome/Playwright setup, local Inter font and isolated FFmpeg binary. `story.json` contains the copy, timing and full name; `story.js` contains deterministic animation. The earlier teaser remains at `index.html`; omit `--story` to render it.

The renderer checks all scene boundary frames and browser errors, exports 11 inspection frames, and then renders 1,440 frames. Verification decodes the full movie, checks duration, resolution and frame count, compares the soundtrack with the supplied audio, and extracts an encoded contact sheet and poster. Outputs and their verification JSON live in `05-exports/x`; review images live in `checks/story`.

Acceptance: the product name and purpose appear in the reveal; the viewer sees installation, required connection configuration and the real initialization import; the payoff identifies request counts, errors and latency. The story remains understandable without sound. Posting performance and audience comprehension have not been measured.
