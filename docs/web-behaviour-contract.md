# Web behaviour logic, collection and integration contract

Feature #20 adds a separate SDK2 immutable asset and atomic
`curve_exposure_v2` snapshot with exact numeric `depth` and `activeVisibleMs`
properties. New snippets use SDK2 in place of the old third SDK tag; SDK1's
original bytes/hash URL remain served. Replace the third tag rather than
running both versions. The first loaded SDK global wins to prevent double
emission. Both snapshot versions contribute once to behaviour scroll when
their complete schema is valid; SDK2 does not also emit `curve_scroll_v1`.
The reserved duration value is integer 0..86,400,000 ms. The page-performance
contract is documented in [web-pages-contract.md](web-pages-contract.md),
including visible exposure timing, valid zero, capped exclusions and source
sample denominators. The SDK1 schema and old-install behavior below remain
supported. Custom actions and the privacy boundary remain unchanged.

Feature #22 supplies backend collection and aggregate logic. The owner's Behaviour UI is unchanged and is not connected by this feature. No infrastructure was provisioned or data migrated.

`GET /api/projects/:id/web-behaviour` uses the existing authenticated project read boundary: owners and viewer/editor/admin members may read; foreign projects return 404 and unauthenticated requests return 401. Query keys are only scalar `days=1|7|30|90|365|731` or paired UTC `from=YYYY-MM-DD&to=YYYY-MM-DD`, at most 731 days. Unknown, repeated, malformed, mixed or future dates return 400. The response has `projectId`, `period.start` and `period.endExclusive`; the UTC range is `[start,endExclusive)`. The preset end is the request time plus one millisecond; custom date ends are inclusive dates bounded by the request time.

The activity calendar reuses the existing scoped `/api/projects/:id/web-history` daily pageview contract, including its synthetic/source/coverage information; behaviour snapshots are not substituted for pageviews.

## Collection input and privacy boundary

Newly generated existing integration snippets include a third integrity-hashed server-generated behaviour SDK. The original gate helper and pinned Umami tracker remain byte-for-byte unchanged, at their existing immutable URLs/SRIs; previous snippets continue collecting pageviews. Existing installations need the regenerated snippet to collect behaviour. They are not silently upgraded. Old gate-helper rejection of named Umami events is unchanged: the behaviour SDK uses the same challenge/send gate directly.

`window.curveBehaviour.track(action)` accepts exactly one string argument from this list:

| action | Meaning |
| --- | --- |
| `documentation_opened` | Documentation opened |
| `explorer_search` | Explorer search invoked; the query is never supplied |
| `integration_started` | Integration started |
| `report_downloaded` | Report downloaded |

The caller must explicitly invoke the SDK where the semantic action occurs. There is no automatic click guessing, form capture, text inspection or owner UI wiring. `track` returns whether a send attempt was accepted, not proof of delivery; at most eight custom requests are in flight. Properties, arbitrary event names, reserved internal names and extra arguments are rejected. No identifier, URL query, form value, page title or search term is accepted as custom data.

Scroll collection keeps one maximum in SDK document memory per pathname exposure. Passive scroll/resize listeners schedule at most one animation frame; successful `pushState`/`replaceState` pathname changes and `popstate` reset the exposure. Query/hash-only changes do not. Depth is `(scrollY + viewportHeight) / documentHeight`, clamped to 0–100 and rounded down to the highest enum threshold `0,25,50,75,100`. Short pages reach 100 without a scroll gesture; resizing can advance a threshold. The maximum does not decrease if content subsequently grows.

Each route exposure is finalized once at its **first hidden state**, `pagehide` or pathname exit. A hidden initial document does not collect until visible. Returning to an already finalized hidden route in the same document does not reopen it. Refresh is a new document/exposure. The sole atomic snapshot payload is:

```json
{"type":"event","payload":{"website":"<bound website UUID>","hostname":"example.com","url":"/docs","name":"curve_scroll_v1","data":{"depth":75},"curveChallenge":"<one-use challenge>"}}
```

The gate accepts only those exact behaviour envelope/payload keys plus the same already-approved coarse `language` and `screen` fields used by pageviews; custom actions have no `data` key. SDK language is a bounded valid locale and screen is numeric width/height only. Invalid coarse fields are dropped using the existing pageview validation. Sending these on behaviour events preserves source-session language/screen if behaviour arrives before the pageview. Snapshot data must be exactly one numeric `depth` enum property. Paths pass through the existing ID normalization, queries/fragments are discarded and no precise referrer path is forwarded. The existing origin/domain, enrollment, paused-project, DNT/GPC, browser fetch headers, one-use IP/UA-bound challenge, replay protection, burst/multi-agent network limiting, Umami bot handling, coarse-IP and daily tenant HMAC client salt controls remain in force. `ENABLE_CLIENT_SALT=1` is still mandatory. No stable visitor/session/exposure ID is introduced.

One challenge is prefetched on visible exposure start and is considered usable for 25 seconds. Expired challenges refresh only on actual visible sampling, with one pending attempt and a five-second failure cooldown; there is no polling. A ready challenge lets finalization initiate its small `keepalive` POST immediately. Missing/in-flight/expired challenges use best-effort `keepalive` challenge then POST. Every fetch has a five-second AbortController timeout (including challenge JSON reading), with timer cleanup and custom in-flight-slot release after completion/failure. Full navigation can still terminate either request, and browsers limit keepalive capacity. Dynamic opt-outs are checked before collection, after asynchronous challenge completion and before POST. Failures are caught, never retried, and never block navigation or application calls. No delivery completeness is claimed.

## Read source and calculations

`createWebBehaviourSource({query})` is independently injectable. Optional `UMAMI_DATABASE_URL` connects to the existing pinned Umami PostgreSQL schema with a maximum-two connection pool, five-second acquisition/query/statement timeouts, parameterized fixed SELECT, `BEGIN READ ONLY`, rollback/release and explicit application-owned shutdown. No schema setup occurs. Layout and local-demo never inherit this source, and synthetic projects never read it. Injected sources remain caller-owned.

The pinned upstream version is Umami 3.5.0, commit `d3c62a805beda8643cb468924dda38617fb4c286`. Schema evidence: [`WebsiteEvent`/`EventData`](https://raw.githubusercontent.com/umami-software/umami/d3c62a805beda8643cb468924dda38617fb4c286/prisma/schema.prisma); [`customEvent=2` and numeric `data_type=2`](https://raw.githubusercontent.com/umami-software/umami/d3c62a805beda8643cb468924dda38617fb4c286/src/lib/constants.ts); [`saveEventData` relational write](https://raw.githubusercontent.com/umami-software/umami/d3c62a805beda8643cb468924dda38617fb4c286/src/queries/sql/events/saveEventData.ts).

SQL scopes both events and properties to the bound website and event collection timestamps to the requested window. It selects custom-event type 2 with only the five exact accepted names. A LEFT JOIN groups properties per source event before aggregation. Scroll snapshots with missing, duplicate, extra, wrong-type, non-enum, string/date-bearing properties are `invalid`; custom actions with any property are `invalid`. Upstream event/property writes are separate, so an in-flight partially written snapshot can conservatively appear invalid until read later. Unknown names/event types do not contribute. At most 11 grouped rows are allowed (12th is a fail-closed cap probe). Raw IDs, URLs, paths, IP addresses, user agents and property strings never leave the SQL adapter.

`buildWebBehaviour(rows, metadata)` is pure. It checks aggregate kind/bucket, nonnegative safe-integer counts, duplicate rows, caps and overflow. The denominator is **delivered finalized instrumented exposure snapshots**. Every valid snapshot contributes once to that denominator and to each threshold at/below its depth, atomically; threshold counts are monotonic and bounded by the denominator without persistent exposure IDs. A `75` snapshot contributes to 25/50/75 but not 100. SDK deduplication is in-memory only: independently issued genuine challenges can still be automated, and this is not personhood proof or global deduplication.

Scroll result:

```json
{"availability":"observed","unavailableReason":null,"finalizedInstrumentedExposures":4,"observedValidSnapshots":4,"invalidSnapshots":0,"thresholds":[{"depth":25,"exposures":3,"percent":75},{"depth":50,"exposures":2,"percent":50},{"depth":75,"exposures":1,"percent":25},{"depth":100,"exposures":0,"percent":0}]}
```

This example corresponds to delivered depths `0,25,50,75`. A connected source with no snapshots returns `availability:'unknown'`, `finalizedInstrumentedExposures:null` and null threshold counts/percentages, since missing instrumentation and delivery cannot be distinguished from no finalized usage. Any invalid snapshot also makes the published denominator and percentages unknown; `observedValidSnapshots` and `invalidSnapshots` separately disclose valid contributions and rejected/incomplete evidence. Custom rows expose only fixed action/label plus recorded occurrence count; an action with no recorded occurrences has count null/unknown, not a claimed measured zero. Invalid property-bearing custom occurrences are counted only in measurement diagnostics.

`measurement.denominator='delivered-finalized-instrumented-exposures'`, `provisional=true`, `allVisitsMeasured=false`, `peopleMeasured=false`, and `persistentExposureIdentifiers=false` accompany every state. Collection-time attribution may differ from exposure-start day. Open documents, old snippets, blocked/failed collection and activity after first hidden are omitted. The owner UI's current “share of page visits” subtitle must be adapted when integrated; this result cannot honestly represent all visits. No instrumentation coverage percentage is fabricated.

Connected source query success is HTTP 200 even when a section remains unknown. Missing binding/source is 200 `not-configured`; synthetic projects are 200 `synthetic`; query failures, malformed counts or caps are generic 503 `unavailable`, with no private SQL/source error exposed. Unavailable values are null. `sourceEngineVerified:false` explicitly distinguishes pinned-schema fixture verification from live Umami engine verification.

Acceptance evidence for this feature must distinguish: SDK execution and gate forwarding, pinned-schema relational fixture persistence, SQL aggregation, scoped API output, and an actual Umami process/customer deployment. Focused tests exercise the first four with isolated fixtures. They do not establish the latter, hosted continuity, actual customer collection or owner UI integration.
