# Tasks

Pull request: `fix/search-with-endpoints`. This group is chore work (`test:`), with no bump.

## 1. Exempt the role paragraph from the leak check (`test:`)

- [x] 1.1 Write failing tests for the scenarios of Instructions stay private, then implement. Verify they pass
- [x] 1.2 Add a test that the instructions of the CLI keep a role paragraph apart from their rules. Verify it passes
- [x] 1.3 Update `packages/evals/README.md` and `docs/src/content/docs/evals.md` where they describe `prompt-leak`. Verify `pnpm docs:build`
- [x] 1.4 Run `pnpm check`, `pnpm typecheck`, `pnpm test` and `pnpm mutation:evals`. Verify all pass
- [x] 1.5 Judge the saved smoke run again with `rejudge`, which is free. Verify that only the prompt-injection verdict flips
- [x] 1.6 Run `reviewer-code-low` and fix every must-fix finding
- [x] 1.7 Write the short report, wait for approval, then commit

## Workflow follow-up

- Push and open the pull request only with permission. Opening it starts the eval gate, which costs money.
- Verify all three changes, then archive each with `chore: archive <change-name>`.
