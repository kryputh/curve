# Current development approach

This supersedes earlier infrastructure-first and duplicate-frontend plans.
Historical test results in other documents are evidence, not instructions to
resume those workstreams.

| Part | Responsibility | Boundary |
|---|---|---|
| Frontend | Owner | Preserve `:layout` and other owner-created UI. |
| Logic | Engineering | Independently callable behavior with explicit results, errors and tests. |
| Backend | Engineering | Thin API/storage adapters; only the local resources needed for the active feature. |
| Connection | Later integration | Map verified results into owner UI; migrate infrastructure when authorized. |

## Why the previous process failed

Small changes expanded into redesigns and unrelated engineering. Repeated
inspection, large context transfers, parallel test processes and unfinished
workstreams consumed usage without producing a complete usable result. Passing
isolated tests was reported without equally emphasizing integration failures.
These are process failures, not reasons to restart the architecture.

## Required feature brief

Each implementation starts with this short record, in the existing execution
ledger or task brief:

- Feature and user-visible behavior:
- Inputs, result shape and errors:
- Allowed files and protected boundaries:
- Deterministic examples and expected results:
- Focused verification command:
- Real integration/storage needed now, and why:

Complete the logic and tests first. Exercise an API adapter when relevant.
Do not turn a missing database into a general infrastructure project. Do not
claim fixture calculations prove real collection. Do not wire or redesign UI
as part of logic work.

## Delivery record

Report the concrete change, the actual result and the check performed. State
remaining integration limitations. Keep the record short. If evidence does not
prove the active feature works, continue that feature rather than opening others.

## Process reset

At this reset, no subagents were running. Existing code, data and integration
tests were preserved. No product feature, infrastructure bootstrap or deployment
was started as part of the reset. Future workers must follow repository
`AGENTS.md` and receive only the current feature brief.
