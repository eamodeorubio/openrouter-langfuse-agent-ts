# Tasks

Pull request: `fix/search-with-endpoints`. This group is chore work (`test:`), with no bump.

## 1. Batch variants in the eval checks (`test:`)

- [x] 1.1 Write failing tests for Batch variants answer no price query, with a property over any snapshot, then implement. Verify they pass
- [x] 1.2 Write failing tests for Batch variants are no live answer, then implement. Verify they pass
- [x] 1.3 Write failing tests for A batch suffix, then implement. Verify they pass
- [x] 1.4 Update `packages/evals/README.md` and `docs/src/content/docs/evals.md`. Verify `pnpm docs:build`
- [x] 1.5 Run `pnpm check`, `pnpm typecheck`, `pnpm test` and `pnpm mutation:evals`. Verify all pass
- [x] 1.6 Judge the second and third smoke runs of 5 December again with `rejudge`, which is free, and read every flip
- [x] 1.7 Run `reviewer-code-low` and fix every must-fix finding
- [x] 1.8 Write the short report, wait for approval, then commit

## Workflow follow-up

- Push and open the pull request only with permission. Opening it starts the eval gate, which costs money.
- Verify every change, then archive each with `chore: archive <change-name>`.
