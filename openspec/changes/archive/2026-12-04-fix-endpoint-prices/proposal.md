# Proposal

## Why

A model on OpenRouter is served by several endpoints, each with its own price. The agent quotes one price and names no endpoint, so the user cannot tell how to get it. For `openai/gpt-oss-20b` on 2026-12-04 the listing price was 0.17 and 0.36 USD per million tokens, and a standard endpoint sold it at 0.017 and 0.085.

## What Changes

- `get_model` returns up to five endpoints of the model, cheapest first, each with its slug, service tier, prices and context window.
- `get_model` accepts `supported_parameters`, to list only endpoints that support them, and `input_per_output`, to rank by the user's mix.
- The system instructions tell the model to quote an endpoint's price, name the endpoint and show how to request it.
- The description of `search_models` points to the endpoint prices.
- Documentation follows.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `model-tools`: `get_model` gains arguments and endpoint results.
- `agent-loop`: the instructions say how to quote a price.

## Impact

- `packages/cli/src/tools/getModel.ts`, `searchModels.ts`, `instructions.ts`, tests and fixtures.
- Each `get_model` makes a second request. Its result grows by up to five entries.
- Answers that price a model need a lookup, which uses a round.
- The eval checks must accept endpoint prices: change `align-eval-checks-with-endpoints`, same pull request.
- A `fix:`, so a patch release.
