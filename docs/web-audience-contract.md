# Web audience contract

`GET /api/projects/:id/web-audience` is a scoped, read-only audience
measurement. It uses the linked Umami PostgreSQL source only when the project
has a real website binding and the server has `UMAMI_DATABASE_URL` configured.
The endpoint keeps the existing project read authorization: unauthenticated
requests receive `401`, foreign projects receive `404`, and viewers may read.

## Window

The existing UTC `days` presets or inclusive UTC `from`/`to` calendar dates are
accepted. The response declares the exact source window as
`[period.start, period.endExclusive)`, with `endExclusive` one millisecond past
the inclusive reporting end. Source SQL uses `created_at >= start` and
`created_at < endExclusive`; no local timezone conversion is applied.

## Measured result

The source adapter is pinned to the Umami 3.5.0 relational schema. It groups
source sessions having the same qualifying session-activity predicate used by
Umami's pinned session statistics (`event_type NOT IN (2, 5)`: custom events
and performance events are excluded; pageview/link/pixel activity remains).
This is not a claim that every qualifying event is a pageview. Groups use:

- `session.created_at` as the stored first-seen evidence;
- distinct `website_event.visit_id` count within the requested window; and
- the real two- or three-letter primary language subtag from `session.language`,
  with malformed or blank values counted as unknown.

The response contains measured `visitors`, `visits`, `visitsPerVisitor`, fixed
frequency buckets (`1`, `2`, `3-5`, `6+`), source-session `identifierCreationCohorts`
counts, and measured language counts. Percentage fields are `null` when the
denominator is zero or an unknown cohort is present. An empty measured window
is zero visitors/visits with ratio fields `null`, not a fabricated ratio.

“New” and “returning” describe anonymous source-session identifiers only:
`session.created_at` on/after the period start is new; an earlier stored
`created_at` is returning. They are not verified people. Umami derives
anonymous identifiers from website/IP/User-Agent plus a rotating salt, so the
adapter explicitly reports `crossRotationIdentity: false` and never claims
continuity across the monthly default (or an instance-configured) rotation.
The source metadata says `sourceContract: umami-postgresql-v3.5.0`,
`sourceEngineVerified: false`, `saltRotation:
monthly-default-or-instance-configured`, and
`historyScope: stored-session-records-only`; it does not invent a complete
historical-retention claim. The cohort is explicitly creation-evidence-based:
backdated/imported events can precede a stored session creation time, so this
is not a lifetime first-event or people cohort. Only missing creation time or
creation at/after the exclusive window end is withheld as unknown.

No session IDs, IP addresses, User-Agent values, distinct IDs, source rows, or
credentials are returned or logged. The response is aggregate-only and uses a
bounded grouped-source result. Malformed, oversized, or failed source results
become generic `503` unavailable responses; source details are not exposed.

When no source connection is configured the endpoint returns `200` with
`sourceStatus: "not-configured"` and null measurements. Demo projects return
`sourceStatus: "synthetic"`; this is a fixture, not collected or persisted
traffic. A real source error returns `503` with `sourceStatus: "unavailable"`.

The frontend must not label these counts as verified people or infer returning
traffic from `visits - visitors`. Existing audience placeholder copy should be
adapted by the UI owner to name the source-session and rotation limitations.


## Unfinished requirement: earlier-day returning visitors

Curve's intended collector requires `ENABLE_CLIENT_SALT=1` and supplies a
daily, tenant-specific HMAC salt (`server/web-gate.mjs`; `docs/operations.md`).
That daily identity boundary is stricter than Umami's default monthly salt.
The same person's new daily identifier cannot be linked to yesterday's one.
`newReturning` therefore contains null measurements and the machine reason
`earlier-day-returning-not-measurable-with-daily-identifiers`. This is a real
requirement gap, not a zero returning-visitor rate.

`identifierCreationCohorts` separately contains the measured stored-identifier
creation classification above. It must not be connected to the existing UI as
proof of earlier-day returning visitors. Frequency/language results remain usable
as source-identifier estimates. No daily privacy safeguard was disabled, and no
new stable visitor identity was introduced. Completing the earlier-day feature
requires an explicit owner decision about changing its meaning or privacy model;
this implementation does not silently choose either.

Owner decision (2026-12-04): retain daily privacy, use measured visit frequency
and languages, and keep earlier-day returning explicitly unavailable. This is
the approved audience requirement. No future cross-day recognition is implied.

## Pinned primary evidence

All source links use commit `d3c62a805beda8643cb468924dda38617fb4c286`:

- [Collection identity/rotation](https://raw.githubusercontent.com/umami-software/umami/d3c62a805beda8643cb468924dda38617fb4c286/src/lib/collection-session.ts).
- [Send route timestamp](https://raw.githubusercontent.com/umami-software/umami/d3c62a805beda8643cb468924dda38617fb4c286/src/app/api/send/route.ts).
- [Stored source-session creation](https://raw.githubusercontent.com/umami-software/umami/d3c62a805beda8643cb468924dda38617fb4c286/src/queries/sql/sessions/createSession.ts).
- [Event timestamp persistence](https://raw.githubusercontent.com/umami-software/umami/d3c62a805beda8643cb468924dda38617fb4c286/src/queries/sql/events/saveEvent.ts).
- [Qualifying session activity](https://raw.githubusercontent.com/umami-software/umami/d3c62a805beda8643cb468924dda38617fb4c286/src/queries/sql/sessions/getSessionStats.ts).

Curve's stricter daily profile is documented in [operations](operations.md) and
implemented by the collection gate; source default rotation alone does not
describe the intended Curve identity boundary.
