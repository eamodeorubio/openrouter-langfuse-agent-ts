# Tasks

Pull request: `fix/search-with-endpoints`. Title: `fix: show the matching endpoints in every search result`. Bump: patch.

## 1. Slice: endpoints in search results, whole models in lookups (`fix:`)

- [x] 1.1 Write a failing integration test: a question that searches with `tools` sends the model each model's matching endpoints, with no lookup (Which endpoints a search entry lists). Verify it fails for their absence
- [x] 1.2 Write failing example and property tests for matching and order: every match, none that misses, unavailable ones out. Implement. Verify they pass
- [x] 1.3 Write failing tests for page-only reads and a failed read on one model (Page only, Endpoints that cannot be read). Implement. Verify they pass
- [x] 1.4 Write failing tests for the run cache (Endpoints are read once for a run). Implement. Verify they pass
- [x] 1.5 Write failing tests for `limit` default 5 and maximum 10, with both error texts. Implement. Verify they pass
- [x] 1.6 Write failing tests for the lookup: one argument, every endpoint, the wider entry (get_model arguments, get_model lists every endpoint, What an endpoint entry holds). Implement. Verify they pass
- [x] 1.7 Write failing tests for both descriptions, every argument description (Endpoint filtering describes itself, Tool descriptions say what a result holds) and the three agent-loop requirements. Write them. Verify they pass
- [x] 1.8 Update `docs/src/content/docs/tools.md` with the beautiful-prose skill: both tools, page size, the limits on ranking, bounds and the two unchecked filters. Verify `pnpm docs:build`
- [x] 1.9 Run `pnpm check`, `pnpm typecheck`, `pnpm test` and `pnpm mutation`. Verify all pass
- [x] 1.10 Run the three reviewers and fix every must-fix finding
- [x] 1.11 Write the full report, wait for approval, then commit

## Workflow follow-up

- Next, before the pull request opens: `align-eval-checks-with-search-endpoints` (`test:`).
- Push and open the pull request only with permission. Opening it starts the eval gate, which costs money.
- Verify the change, then `chore: archive search-with-endpoints`.
