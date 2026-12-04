# Tasks

Pull request: `fix/endpoint-prices`. Title: `fix: quote the same price with or without filters, and name the endpoint`. Bump: patch.

## 1. Slice: endpoint prices in lookups and answers (`fix:`)

- [x] 1.1 Write a failing integration test: a question that looks a model up sends the model its endpoints (Which endpoints get_model lists). Verify it fails for their absence
- [x] 1.2 Write failing tests for the entry fields, with a recorded endpoints reply as fixture, then shape them (What an endpoint entry holds). Verify they pass
- [x] 1.3 Write failing example and property tests for selection: at most five, eligible only, ordered, a standard one whenever one is eligible. Implement. Verify they pass
- [x] 1.4 Write failing tests for the two arguments (get_model arguments), then add them. Verify they pass
- [x] 1.5 Write failing tests for a failed endpoints read and for a 404 (Endpoints that cannot be read), then implement. Verify they pass
- [x] 1.6 Write failing tests for both descriptions and the instructions (The two prices are told apart, both agent-loop requirements), then write them. Verify they pass
- [x] 1.7 Update `docs/src/content/docs/tools.md` with the beautiful-prose skill, including the limits on ranking and on `only`. Verify `pnpm docs:build`
- [x] 1.8 Run `pnpm check`, `pnpm typecheck`, `pnpm test` and `pnpm mutation`. Verify all pass
- [x] 1.9 Run the three reviewers and fix every must-fix finding
- [x] 1.10 Write the full report, wait for approval, then commit

## Workflow follow-up

- Next: `align-eval-checks-with-endpoints`, before the pull request opens.
- Verify the change, then `chore: archive fix-endpoint-prices`.
