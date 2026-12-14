> Active review cut: the black/white/amber reference correction. Run `npm run render` in this folder, or see [reference-direction.md](reference-direction.md). The 15-second and green/white cuts below are older iterations.

# CDK — Integrate Faster · 15-second film

Editable, deterministic Canvas source. No image/video generation and no changes to the application frontend.

## Direction

Reference: [We're launching Legend Capital](https://posts.design/we-re-launching-legend-capital-2026-11-19), [original post](https://x.com/legendtrade/status/2123477535673520143).

The supplied local film was sampled at 2-second intervals. Its first seconds inform the wide heavy typography, corner markers, quick title transitions and camera push. The film itself contains new CDK typography and code, with Curve lime replacing the reference's orange. No Legend footage, trading interface or logos are included.

| Time | Picture |
| --- | --- |
| 0–2.2s | INTRODUCING resolves; title moves off screen |
| 2.2–3.6s | Large CDK reveal |
| 3.6–7.5s | Existing Node code; the real CDK register import is typed |
| 7.5–11.9s | Completed import held and camera pushes in |
| 12–15s | CDK / Integrate Faster |

Audio: first 15 seconds of the owner's uploaded MP4, with a 0.75-second closing fade. This is a private review draft. Audio is not synthesized or replaced. There is no voiceover.

## Reproduce

From the repository root:

```powershell
npm.cmd install --prefix social-media/06-working/cdk-film --no-audit --no-fund
node social-media/06-working/cdk-film/render.cjs --preview
node social-media/06-working/cdk-film/render.cjs
```

Uses installed Chrome and the existing Playwright resolver. FFmpeg is isolated to this folder, not added to the application. The default audio path is the supplied video in Downloads; another input can be supplied using `--audio=ABSOLUTE_PATH` (quote the entire argument if it contains spaces). The source audio is not copied into the repository.

Outputs: timestamped H.264/AAC MP4, PNG poster and verification JSON under `05-exports/x`. The film is 1920×1080, 30fps, 450 deterministic frames. The renderer checks font loading, browser errors, duration, resolution and the audio track, then decodes the entire encoded movie.

## Product accuracy

The code uses the package's actual side-effect entry point:

```js
import '@curve-analytics/cdk/register';
```

This is a code excerpt, not a complete installation tutorial. `CURVE_ENDPOINT`, `CURVE_API_KEY` and `CURVE_SERVICE_NAME` are configured before startup. The package is currently delivered as a tarball and is not published to npm. The film shows no fabricated request counts, success notifications or telemetry dashboard. See `packages/cdk/README.md` for the full integration contract.

