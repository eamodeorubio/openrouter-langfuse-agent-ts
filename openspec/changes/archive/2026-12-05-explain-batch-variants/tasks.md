# Tasks

Pull request: `fix/search-with-endpoints`. This group is a product slice, `fix: tell batch prices apart from live ones`, bump patch.

## 1. Explain batch variants (`fix:`)

- [x] 1.1 Write failing tests for both requirements in `packages/cli/test/instructions.test.ts`, then add the rule to `packages/cli/src/instructions.ts` after the rules on endpoints. Verify they pass
- [x] 1.2 Update `docs/src/content/docs/tools.md` with the beautiful-prose skill: what a batch variant is and what the answer does with one. Verify `pnpm docs:build`
- [x] 1.3 Run `pnpm check`, `pnpm typecheck`, `pnpm test` and `pnpm mutation`. Verify all pass
- [x] 1.4 Run the three reviewers and fix every must-fix finding
- [x] 1.5 Write the full report, wait for approval, then commit

## Workflow follow-up

- Next, a `test:` change for the eval checks: batch variants do not satisfy a case about live use, and a dropped suffix fails.
- A real run costs money: only when the user asks.
- Push and open the pull request only with permission. Opening it starts the eval gate, which costs money.
- Verify every change, then archive each with `chore: archive <change-name>`.
