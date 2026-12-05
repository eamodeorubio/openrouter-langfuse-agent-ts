# Design

## Context

A search returns batch variants mixed with other models, each with endpoints. The only mark is the suffix of the id. OpenRouter's [batch quickstart](https://openrouter.ai/docs/batch-quickstart.md), read on 5 December 2026, says: a batch goes to `POST /api/v1/batches` with the normal slug of the model; `provider.only` stands beside `model`, and inside a request body it pins nothing; most batches finish within 24 hours, Google AI Studio allows 48 and Google Vertex 96; `stream: true` is not supported. See proposal.md for the failure.

## Goals / Non-Goals

**Goals:**

- No answer states a batch price as the price of a live request.
- A user whose work can wait still hears of the saving.

**Non-Goals:**

- Marking batch variants in tool results, or filtering them out of searches.
- Submitting batches.

## Decisions

**Explain it in the instructions.** It is knowledge of the domain, like the flex tier, and the suffix already marks the variant. The alternatives were a field in each result with endpoints relabelled `batch`, and hiding the variants behind an argument. Both add to the tools what a few sentences may settle. Either can follow if real runs show the instructions falling short.

**Say that the endpoint tiers do not count.** An endpoint of a batch variant says `standard`, and the rule on quoting prices prefers a standard endpoint. The instructions must overrule it in words.

## Risks / Trade-offs

- [A model ignores the rule] → Only a real run can tell. The eval change that follows makes the checks catch it.
- [Batch variants take places on a page of price-sorted results] → Accepted: four of the ten cheapest paid models with tools and 200000 tokens of context. The model can ask for ten, or for the next page.
- [An endpoint slug of a batch variant is not accepted by `provider.only`] → Not verified: the docs speak of provider slugs. A refused batch returns an error, and nothing is billed at a wrong price.
- [A normal chat request with a `:batch` slug may behave otherwise than the docs suggest] → The docs name the Batch API as the way to get the price. Not tried.
- [The windows change] → The wording says "usually", and the instructions send no number the answer must repeat as a promise.
