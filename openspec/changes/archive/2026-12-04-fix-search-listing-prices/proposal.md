# Proposal

## Why

`search_models` can quote a price that no ordinary request pays. When a search filters by `supported_parameters`, OpenRouter's list often returns the price of a flex endpoint in place of the model's usual price. On 2026-12-04 the filter `supported_parameters=tools` changed the price of 53 of 380 models, 50 of them downward. In the evals of 1.3.0, four answers put a monthly cost at 105 USD where the unfiltered price gives 210 USD.

## What Changes

- Every price in a `search_models` result is the model's listing price: the one OpenRouter lists with no filter. Filters decide which models appear and never which price they carry.
- Price bounds, price sorts and `paid_only` use the listing price. The tool applies the price bounds itself.
- The description of `search_models` says what `prompt_price` and `completion_price` mean.
- `docs/src/content/docs/tools.md` says the same to people.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `model-tools`: search prices gain one meaning; price bounds move from the API to the tool; the fetch and category rules follow.

## Impact

- `packages/cli/src/tools/searchModels.ts`, `catalogFetch.ts`, their tests and fixtures.
- A run that searches makes one more catalog request. A search with a price bound reads every match.
- A `fix:`, so a patch release. The eval gate runs on the pull request and spends money.
