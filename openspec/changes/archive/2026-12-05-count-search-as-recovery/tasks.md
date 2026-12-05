# Tasks

Pull request: `fix/search-with-endpoints`. This group is chore work (`test:`), with no bump.

## 1. A search recovers from a misspelled model (`test:`)

- [x] 1.1 Write failing tests for Recovery from a misspelled model, then implement. Verify they pass
- [x] 1.2 Update `packages/evals/README.md` and `docs/src/content/docs/evals.md`. Verify `pnpm docs:build`
- [x] 1.3 Run `pnpm check`, `pnpm typecheck`, `pnpm test` and `pnpm mutation:evals`. Verify all pass
- [x] 1.4 Judge the saved eval gate run again with `rejudge`, which is free, and read every flip
- [x] 1.5 Run `reviewer-code-low` and fix every must-fix finding
- [x] 1.6 Write the short report, wait for approval, then commit

## Workflow follow-up

- Verify the change, then archive it with `chore: archive count-search-as-recovery`.
- Push only with permission. A push runs the eval gate again, which costs money.
