# Proposal

## Why

Once the agent quotes endpoint prices, checks that expect the one price a tool returned will fail right answers. An answer that prices `openai/gpt-oss-20b` at its cheapest standard endpoint would carry `wrong-value`, since the check reads the listing price.

## What Changes

- Asked figures and workload costs accept the listing price or the price of an endpoint the run's lookups listed.
- A budget recommendation passes when a listed endpoint brings the model within the budget.
- Tests pin that endpoint slugs from a lookup do not count as invented models.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `eval-checks`: which prices an answer may state.

## Impact

- `packages/evals/src/checks/`, its tests and fixtures. `packages/evals/README.md` and `docs/src/content/docs/evals.md` where they describe these checks.
- The oracle and the snapshot do not change.
- Saved runs hold no endpoints and are judged as before.
- A `test:` change with no bump.
