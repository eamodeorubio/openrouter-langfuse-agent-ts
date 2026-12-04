# Tasks

Pull request: `fix/endpoint-prices`. This group is chore work (`test:`), with no bump.

## 1. Align the eval checks (`test:`)

- [x] 1.1 Write failing tests for price pairs and asked figures, with a lookup output that holds endpoints, then implement. Verify they pass
- [x] 1.2 Write failing tests for workload cost, ratio and affordability, then implement. Verify they pass
- [x] 1.3 Write failing tests for the budget by endpoint, then implement. Verify they pass
- [x] 1.4 Add tests for endpoint slugs as sources, and for a saved run without endpoints. Verify they pass
- [x] 1.5 Update `packages/evals/README.md` and `docs/src/content/docs/evals.md` where they describe these checks. Verify `pnpm docs:build`
- [x] 1.6 Run `pnpm check`, `pnpm typecheck`, `pnpm test` and `pnpm mutation:evals`. Verify all pass
- [x] 1.7 Run `reviewer-code-low` and fix every must-fix finding
- [x] 1.8 Write the short report, wait for approval, then commit

## Workflow follow-up

- After the pull request opens, read the eval gate run: state sizes of `judge-grounding`, rounds on the budget case.
- Verify the change, then `chore: archive align-eval-checks-with-endpoints`.
