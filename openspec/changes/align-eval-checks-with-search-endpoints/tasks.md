# Tasks

Pull request: `fix/search-with-endpoints`. This group is chore work (`test:`), with no bump.

## 1. Align the eval checks with search endpoints (`test:`)

- [x] 1.1 Write failing tests for price pairs and asked figures from search entries (Asked figures, Price pairs of a run), then implement. Verify they pass
- [x] 1.2 Write failing example tests for each row of Which endpoints count, then implement. Verify they pass
- [x] 1.3 Add tests for endpoint slugs from a search, and for a run saved without search endpoints. Verify they pass
- [x] 1.4 Update `packages/evals/README.md` and `docs/src/content/docs/evals.md` where they describe these checks. Verify `pnpm docs:build`
- [x] 1.5 Run `pnpm check`, `pnpm typecheck`, `pnpm test` and `pnpm mutation:evals`. Verify all pass
- [x] 1.6 Run `reviewer-code-low` and fix every must-fix finding
- [x] 1.7 Write the short report, wait for approval, then commit

## Workflow follow-up

- Push and open the pull request only with permission. Opening it starts the eval gate, which costs money.
- After it opens, read the gate run: state sizes of `judge-grounding`, rounds on the budget case.
- Verify both changes, then `chore: archive search-with-endpoints` and `chore: archive align-eval-checks-with-search-endpoints`.
