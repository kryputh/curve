# Connection setup UI contract

The Integrations page exposes website tracking, API telemetry and an optional Stellar public account/contract. Internal Umami operation is Curve's responsibility, not a user connector.

Inputs: website HTTP(S) address; API service name; or public Stellar address and mainnet/testnet selection. The website origin is normalized; missing/invalid values keep the first step open with an inline error. Stellar validation checks the public-address format only, not its checksum or ownership. No secret key is requested.

Outputs: a readable setup summary and an optional browser-local draft in `curve.ui.connection-drafts.v1`, keyed by source, with `value`, `network` and `updatedAt`. Existing `curve.ui.integrations.v1` data is preserved. Copy instructions uses the clipboard with a selectable-text fallback. Save emits the app's real notification event.

A saved draft is labeled Setup saved. It is not a live connection, issued credential, installed tracker, verified source or backend persistence. The flow makes no requests to external providers. Later collection wiring must obtain project-issued installation/telemetry configuration and measured delivery status; never replace these with fabricated snippets or a configured=true success message.
