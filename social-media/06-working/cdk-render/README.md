# Curve CDK announcement

This is a separate concept from the earlier frosted dashboard showcase. The
owner's revised brief is a CDK announcement based on an actual Posts reference.

Reference: [Interfere SDK V12](https://posts.design/m/interfere-we-ve-rebuilt-our-sdks-from-the-2026-10-09),
found with the authenticated Posts MCP SDK search and opened with `get_reference`.
The direction carries over reflective typography, a sparse black composition
and a clear SDK announcement. The lettering, lighting, layout and brand assets
in the Curve export are rendered locally from the source here.

Render from the repository root:

```sh
npm install --prefix social-media/06-working/cdk-render
node social-media/scripts/render-cdk.cjs
```

The render creates a native 4096 × 2304 PNG, a 1920 × 1080 preview and a JSON
verification sidecar in `05-exports/x`. The graphic uses Three.js geometry and
materials, the existing Curve emblem, Inter, and the Helvetiker typeface from
the [Three.js font assets](https://threejs.org/examples/fonts/helvetiker_bold.typeface.json).
The font's original metadata is preserved in the JSON file. No image generation
is used. No application UI was modified for this graphic.

The copy says developer preview because the CDK is not publicly published yet.
Its initialization import is real. A Curve endpoint and project key are also
required in server environment configuration; the artwork does not show an
unavailable public npm install command or invented performance numbers.
