# Proposal

## Why

The catalog lists batch variants, slugs ending in `:batch`, beside every other model: 90 of 464 entries on 5 December 2026. Their prices apply only to the Batch API, which answers hours later. Nothing tells the answering model so, and their endpoints say `standard`. In a smoke run an answer dropped the suffix and quoted batch prices as the prices of live requests: it said `anthropic/claude-sonnet-5.5` cost 1 and 5 USD per million tokens, half the real figure, and fit a budget that it exceeds.

## What Changes

- The instructions explain what a `:batch` slug means, and that all its endpoints are batch endpoints whatever tier they show.
- They tell the answer to keep the suffix, never to pass a batch price off as a live one, and when to offer batch and how to request it.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `agent-loop`: the instructions say how to treat batch variants.

## Impact

- `packages/cli/src/instructions.ts` and its tests.
- `docs/src/content/docs/tools.md`.
- No change to the tools or their results. A `fix:`, patch.
- The eval checks follow in a separate `test:` change in the same pull request.
