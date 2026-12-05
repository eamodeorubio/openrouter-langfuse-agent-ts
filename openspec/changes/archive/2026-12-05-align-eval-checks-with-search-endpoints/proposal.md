# Proposal

## Why

The change `search-with-endpoints` moved endpoints into search results and took the filtering argument away from `get_model`. The eval checks still look for endpoints in lookups alone, and judge a budget by an argument that no longer exists. A right answer that quotes a price from a search can now fail, and the eval gate runs when the pull request opens.

## What Changes

- Price pairs and context windows count from the endpoints of search entries as well as lookups.
- A model brought within budget by an endpoint passes when a search required the parameters, or when a looked-up endpoint itself supports them and is available.
- Saved runs of earlier versions are judged as before.
- The evals README and the Evals documentation page follow.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `eval-checks`: where endpoint figures come from, and which endpoints satisfy a budget.

## Impact

- `packages/evals/src/checks/outputs.ts`, `endpointBudget.ts`, their tests.
- `packages/evals/README.md`, `docs/src/content/docs/evals.md`.
- No change to the CLI. A `test:` change in the same pull request, with no bump of its own.
