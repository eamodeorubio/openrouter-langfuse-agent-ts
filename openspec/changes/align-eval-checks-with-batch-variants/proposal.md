# Proposal

## Why

The instructions of the CLI now say that the price of a batch variant, a slug ending in `:batch`, is no price of a live request. The eval checks do not know it. Their reference answers include batch variants, and an answer that drops the suffix passes: in a smoke run one quoted batch prices as live ones and fit a model within a budget that it exceeds.

## What Changes

- Batch variants no longer answer a question about live use: not in the price and budget queries, not through an endpoint, and not as the top of a search.
- An answer that names a base slug when only its batch variant was returned carries `invented-data`.
- The evals README and the Evals documentation page follow.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `eval-oracle`: the price and budget queries leave batch variants out.
- `eval-checks`: how a batch variant counts in the budget check, the single-search check and the invented models check.

## Impact

- `packages/evals/src/oracle/queries.ts`, `src/checks/` (slugs, endpoint budget, search checks) and their tests.
- `packages/evals/README.md`, `docs/src/content/docs/evals.md`.
- No change to the CLI and no new case, so a run costs the same. A `test:` change in the same pull request, with no bump of its own.
- Saved runs judged again may flip.
