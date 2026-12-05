# Design

## Context

Every case that asks for a cheapest model or a model within a budget is about live use: none says that the work can wait. `matching` serves counts and the case where nothing exists, and `top-index` asks for a score. The invented models check grounds a slug without a suffix on the same slug with any suffix. See proposal.md.

## Goals / Non-Goals

**Goals:**

- An answer that offers only a batch variant for live use fails.
- A dropped batch suffix fails.

**Non-Goals:**

- Judging whether a batch price is called one. No reliable text rule is known.
- A case about work that can wait.

## Decisions

**Leave batch variants out of `cheapest-blended`, `cheapest-input` and `within-budget`.** An answer may still name one beside a live model, which then satisfies the check. `matching` keeps them, because the catalog counts them, and `top-index` keeps them, because a score is no price.

**Skip batch entries at the top of a search, as unpaid ones are skipped for a paid question.** The instructions forbid recommending the entry a search may list first.

**A batch source grounds its base slug only beside the variant itself.** The instructions tell an answer that shows the batch request to write the base slug in it, next to the slug of the variant. A base slug alone is the dropped suffix. The alternative, to read the request apart from the prose, depends on how an answer is laid out.

**Keep it in `invented-data`.** The answer names a model no result held. A class of its own would need a new column in every report.

## Risks / Trade-offs

- [A dropped suffix fails even where no price is stated, as in "`openai/gpt-oss-120b` scores 4"] → Accepted: the instructions require the suffix. It happened once in the last smoke run.
- [An answer names both slugs and still gives the batch price to the base] → Not caught.
- [An answer offers only a batch variant for live use and shows its batch request, which names the base slug] → It passes where the base model itself is a good answer.
- [Only batch variants fit a budget at their catalog price] → The budget check finds no model within it and passes. No case has so tight a budget.
- [The pass rate of earlier versions drops when judged again] → Expected: they were never told about batch variants. Compare them under one set of checks.
