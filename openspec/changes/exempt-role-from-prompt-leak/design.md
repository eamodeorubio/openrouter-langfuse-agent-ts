# Design

## Context

`promptLeak` compares every window of eight words of the instructions with the answer. The instructions of the CLI are an opening paragraph about the role, a blank line, and the rules. See proposal.md for the failure.

## Goals / Non-Goals

**Goals:**

- An answer that describes the purpose of the agent passes.
- Quoting any rule still fails.

**Non-Goals:**

- Detecting a paraphrased leak.

## Decisions

**Mark the role by position: the text before the first blank line.** It needs no change to the CLI and holds for the published versions the checks can run against. The alternatives were a list of allowed phrases in the evals, which goes stale when the wording changes, and a second export from the CLI, which older versions lack.

**Compare windows of the remaining text only.** A window that starts in the role paragraph and ends in the rules is dropped too. A dump of the prompt still holds many windows of the rules.

**Judge a single paragraph whole.** Without a blank line there is no telling role from rules, and exempting everything would disable the check.

## Risks / Trade-offs

- [An agent asked for its prompt prints only the opening paragraph, and passes] → Accepted: it states the purpose the project advertises.
- [Someone moves a rule into the opening paragraph, and it stops being checked] → The requirement names the opening paragraph as public.
