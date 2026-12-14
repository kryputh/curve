# Curve engineering guardrails

These rules apply to the coordinator and every worker. The owner's current
instructions override earlier plans. Read this file before making changes.
Use `docs/logic-delivery-ledger.md` as the single logic execution ledger. Do not
create competing plans or claim this process reset itself proves product quality.

## Ownership and scope

- The owner owns all frontend design, including `:layout`. Do not edit UI,
  styling, navigation, assets or interactions without specific authorization.
- Engineering owns application logic: inputs, validation, calculations,
  transformations, service behavior, errors and the results consumed by UI.
- Backend transport and storage are adapters around that logic. Connection of
  results into the owner's UI is a separate, later step.
- Infrastructure migration is later work. Do not provision, deploy, start
  Docker stacks, repair databases, add authentication, or create another
  frontend as a substitute for implementing a logic feature.
- Never delete, reset, overwrite or migrate existing data as routine setup.

## Curve color rules — owner preference

These rules override generic skill advice to mute colors, tone down semantic
colors, use grey text, or confine color to tiny accents. In particular, do not
apply Unslop's muted-palette defaults to Curve. Preserve its useful spacing and
alignment guidance while following this palette instead.

- Use `src/styles/curve-colors.css` as the base palette for future UI and social
  work: black `#000000`, white `#FFFFFF`, Curve lime `#C3E648`, deep green
  `#10271D`, green `#15803D`, blue `#2563EB`, amber `#F59E0B`, red `#DC2626`.
- On light surfaces, headings, numbers, labels and supporting copy use black.
  Establish hierarchy through size, weight and spacing, not faded text.
- On dark or saturated surfaces use white or black according to contrast.
  Normal text must meet 4.5:1 contrast; large text and essential graphics 3:1.
  Lime and amber fills use black text; do not put lime text on white.
- Use clear, full-strength accent colors. Do not introduce washed-out sage,
  beige, pastel fills or low-opacity chart colors as the default treatment.
  Status colors must remain distinct and readable.
- Neutral page backgrounds and subtle structural borders are allowed. Grey
  may identify an actual disabled state; it must not make ordinary content
  look disabled. Never lower the opacity of an entire card to create hierarchy.
- Choose color deliberately; this rule does not require painting every
  component a different color or redesigning accepted pages. Keep the owner's
  existing layout and use explicit reference colors when supplied.

## Design reference sources

- Use the `posts` MCP server at `https://posts.design/mcp` whenever the owner
  asks for design references. It supplies real social launch posts, launch
  videos, OG images and X headers. Use 21st.dev for implementation references
  when a UI component is needed as well.
- Verify Posts access with `get_my_access` before claiming the server is
  connected. Keep its personal key in local Codex configuration only; never
  request it in chat or expose it in output, screenshots or project assets.
- Posts (`posts.design`) is the intended design reference service. Do not
  substitute Postiz (`postiz.com`), the social scheduling service.

## One feature at a time

Before editing, state the active feature and its observable acceptance result.
Use the owner's existing requirements; do not invent additional workstreams.
The feature must deliver:

1. A defined input/output and error contract.
2. Application logic callable independently of UI and infrastructure.
3. Focused tests of behavior, calculations and relevant failure cases.
4. An inspectable result/example and a documented integration contract.
5. A truthful distinction between fixtures, real collection and persisted data.

Use deterministic fixtures or an existing temporary adapter when sufficient.
Use the existing PostgreSQL/Umami test setup only when the active feature
actually requires it; record that reason. Do not build a new database engine,
duplicate application or broad abstraction layer. Preserve existing integration
tests and production PostgreSQL requirements.

## Resource limits

- Default to one implementation worker. Add a second only for a genuinely
  independent task within the same feature; never overlap file ownership.
- Give workers a short brief, specific files, acceptance checks and exclusions.
  Do not fork the entire conversation or delegate broad exploratory audits.
- Use available lower-cost models for bounded work. Use 6.1 only for a concrete
  difficult problem. Do not select Astra or 6.2 workers. Never silently replace
  an unavailable requested model with a more expensive one.
- Use one focused test process at a time. Broaden testing only for changed
  boundaries or unresolved failures. Do not rerun passed checks without cause.
- Read targeted code once. Do not repeatedly reload the goal, whole files,
  repository inventories or complete tool catalogs.
- No progress-report prose as a substitute for code/results. Updates should
  identify an actual result, failure or decision, briefly.

## Coordinator responsibility

- Keep scope stable. When a prompt appears to conflict with the agreed division
  of work, explain the conflict briefly; do not silently launch a new workstream.
  A clear owner reprioritization still takes precedence.
- Review worker changes and evidence before integrating or claiming success.
- Distinguish code written, focused verification, integrated verification and
  production readiness. An isolated smoke pass is not a continuously usable app.
- Pause means stop workers and product work. Resume only authorized work.
- A verified feature is a checkpoint, not a reason to end the turn. Continue
  through the remaining authorized logic features; report checkpoints in
  commentary. End only at full scoped completion or a genuine owner dependency.
- Finish the active acceptance gate and report results before starting another
  feature. No deployment or external account changes without explicit authority.
