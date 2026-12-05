# Proposal

## Why

`search_models` can filter by a request parameter and then shows nothing that proves the match: one listing price per model, tied to no endpoint. To learn what it would pay, the agent looks up each candidate with `get_model` and states the requirement a second time, in an argument that models confuse with input modalities. In the full eval run of 1.3.1 on 5 December 2026, `get_model` calls rose from 325 in 1.3.0 to 560, and in 6 of the 20 runs of `search/image-input` a lookup required a parameter called `image`. Two of those runs ran out of rounds.

## What Changes

- Each model in a `search_models` result carries its endpoints that match the search, all of them.
- The `search_models` page shrinks: 5 models by default, 10 at most. The agent pages for more.
- `get_model` returns everything about one model, every endpoint included, with what each endpoint supports.
- **BREAKING** for the model's view of the tools: `get_model` loses `supported_parameters` and `input_per_output`, and a `limit` above 10 now fails.
- The system instructions, the tool descriptions and the user documentation follow.

Ranking, price sorts and price bounds still judge the listing price.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `model-tools`: arguments, results and endpoint rules of both tools.
- `agent-loop`: where the instructions tell the model to find endpoints.

## Impact

- `packages/cli/src/tools/`: both tools, the endpoint module, the run's cache. `packages/cli/src/instructions.ts`.
- `docs/src/content/docs/tools.md`.
- One endpoints request for each model on a search page, up to 10.
- Longer tool results, sent again on every later round.
- The eval checks read endpoints from lookups only. They need their own change, in the same pull request.
- A `fix:`, so a patch release: the user gets the endpoint quoting of 1.3.1 done properly. The tool shapes are internal.
