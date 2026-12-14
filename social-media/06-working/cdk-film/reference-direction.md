# CDK — reference-led correction

Active review cut: `render.cjs --reference`. The previous green/white story cut is retained only as an older iteration.

The owner's current direction overrides the earlier black/white/lime brief for this film. Use the supplied Legend Capital video's near-black distressed texture, heavy extended white type, amber square markers and edge lighting. The Curve emblem is kept in its original green at a small scale. No green or blue background scenes, lime fill scenes, slide counters or large white presentation sections are used. The brief white inversions follow the reference's title/end transitions.

## Source study

- [Posts reference](https://posts.design/we-re-launching-legend-capital-2026-11-19)
- [Original source](https://x.com/legendtrade/status/2123477535673520143)
- Local source: owner's uploaded 48-second MP4.
- Full-resolution stills were inspected at 1.00, 5.06 and 10.39 seconds, alongside scene contact sheets for the whole file.
- The opening's composition and orange markers inform the intro. Pricing-card focus changes inform the CDK capability cards. The focused equity bar's camera and edge lights inform the connection/import/result panels. Trading content and brand assets are not reused.

The texture, panels, lights, type and cursors are independently drawn at native 1920×1080 resolution. No source-video background is cropped into the output and no image generation is used. Unbounded (OFL; license in `fonts`) supplies the extended display type; Inter remains the supporting/code interface type. Original Curve vectors remain unchanged.

## Structure (48 seconds)

1. 0–2.67: INTRODUCING, type resolves and moves off-screen.
2. 2.67–3.9: CDK title and brief inverse cut.
3. 3.9–7: Core Development Kit; request counts, errors and latency; focus changes between the cards.
4. 7–11.5: OpenTelemetry instrumentation, metrics and export setup; CDK configures the pipeline.
5. 11.5–16.8: Required endpoint, project key and service-name configuration.
6. 16.8–20: Actual current tarball install command.
7. 20–23: ONE IMPORT title.
8. 23–29.3: Real register import typed, camera push, existing application indicated below.
9. 29.3–33.1: Actual local request statuses and exported OTLP batch count.
10. 33.1–37.5: Captured request/error/latency values and measured latency trace.
11. 37.5–43: OpenTelemetry; no separate Collector; Node HTTP/HTTPS/Express scope.
12. 43–48: CDK / Integrate Faster; final reference-style inverse title.

## Reproduce

```powershell
node social-media/06-working/cdk-film/render.cjs --reference --preview
node social-media/06-working/cdk-film/render.cjs --reference
```

Uses `reference.html` and `reference.js`, existing `story.json` naming, and the already-recorded `proof.json`. No new telemetry/infrastructure work is needed. The existing full decode, frame count, font loading, scene-boundary and source-audio checks run during export. Output names include `48s-reference` to distinguish this correction from the rejected palette.

The input audio is retained across the original 48-second timeline with a 0.6-second closing fade. This remains a local review film; nothing is published.
