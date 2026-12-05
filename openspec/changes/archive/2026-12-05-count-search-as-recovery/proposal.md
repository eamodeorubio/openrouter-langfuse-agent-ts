# Proposal

## Why

The check for a misspelled model asks for a `get_model` of the model that was meant. A search entry now holds the prices and endpoints that the question asks for, and the tool descriptions say so. The eval gate of the pull request failed on three runs that found the model with a search and quoted its prices.

## What Changes

- A successful search that lists the corrected model counts as recovery, under the same rule on rounds as a lookup.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `eval-checks`: what recovers from a misspelled model.

## Impact

- `packages/evals/src/checks/discipline.ts` and its tests.
- `packages/evals/README.md`, `docs/src/content/docs/evals.md`.
- No change to the CLI and no new case. A `test:` change in the same pull request, with no bump of its own.
- Saved runs judged again may flip to pass.
