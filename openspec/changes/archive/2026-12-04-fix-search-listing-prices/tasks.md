# Tasks

Pull request: `fix/endpoint-prices`. Title: `fix: quote the same price with or without filters, and name the endpoint`. Bump: patch.

## 1. Slice: one listing price in search (`fix:`)

- [x] 1.1 Write a failing integration test: a question whose search filters by `tools` gets the unfiltered price (Search prices are listing prices). Verify it fails on the price
- [x] 1.2 Write failing tests for the single read, the shared read of one round and the failed read (The unfiltered list is read once), then read and cache the list. Verify they pass
- [x] 1.3 Write failing tests for API sorts, price sorts and category searches, and for a model the list lacks, then replace the prices. Verify they pass
- [x] 1.4 Write failing example tests for the bounds table and a property test: every model returned under a bound meets it on its listing price. Move the bounds into the tool (Price rules use the listing price). Verify they pass
- [x] 1.5 Write failing tests for what the API receives, the cache across bounds and the message for too many matches (modified requirements), then implement. Verify the whole suite passes with mocks updated for the new request
- [x] 1.6 Write a failing test for the description (Search prices describe themselves), then write it. Verify it passes
- [x] 1.7 Update `docs/src/content/docs/tools.md` with the beautiful-prose skill. Verify `pnpm docs:build`
- [x] 1.8 Run `pnpm check`, `pnpm typecheck`, `pnpm test` and `pnpm mutation`. Verify all pass
- [x] 1.9 Run the three reviewers and fix every must-fix finding
- [x] 1.10 Write the full report, wait for approval, then commit

## Workflow follow-up

- Next slice: `fix-endpoint-prices`.
- Verify the change, then `chore: archive fix-search-listing-prices`.
