# Design

## Context

OpenRouter serves endpoints one model at a time: `endpoints.list` takes an author and a slug. The model list carries none. `search_models` ranks and bounds on listing prices over every match, which can run to hundreds of models. In the 1.3.1 run, 19 distinct models looked up without required parameters had a median of 1 endpoint and a maximum of 52. See proposal.md for the motivation.

## Goals / Non-Goals

**Goals:**

- A requirement is stated once, in the search.
- Every price in a result belongs to an endpoint the user can request.

**Non-Goals:**

- Ranking or bounding the search by endpoint price.
- A cap on endpoints.
- Latency and throughput figures.

## Decisions

**Endpoints are read for the page only.** Reading them for every match would allow ranking by endpoint price and would cost hundreds of requests. The page bounds the cost at 10.

**The page bounds the size; the endpoints are complete.** A cap hides a suitable endpoint below the cut. A smaller page hides only what the agent can ask for with `offset`.

**A search entry lists matching endpoints; a lookup lists all.** The search already knows the requirement. The lookup answers a question about one model, so it filters nothing and shows what each endpoint supports.

**Match on what an endpoint states.** Parameters, context window, price and provider name are fields of an endpoint. Zero data retention and tool success rate are not. For those two the search trusts the model list, and the description says so.

**A model with no matching endpoint stays.** Dropping it after the page is cut would break `total` and `next_offset`. An empty list tells the agent the truth.

**Unavailable endpoints.** A search leaves them out. A lookup shows them marked `available: false`, since it promises the whole picture. Status 0 or absent means available, as before.

**What a lookup shows of an endpoint.** The search fields, then provider name, availability, supported parameters, completion and prompt limits, quantization and the day's uptime. The rest of the API's endpoint record concerns speech, image or latency.

**One endpoints read per model per run.** Successful reads join the run's cache, shared by both tools. A failed read is not kept. The alternative, no cache, would repeat requests on every page over the same models.

**Reads run together,** each under the deadline of the tool call.

## Risks / Trade-offs

- [A popular model brings 50 or more endpoints into a result, resent every round] → The page limit. The next full run measures prompt tokens.
- [More requests per search, and any rate limit on them is unmeasured] → Retries as today; a failed read marks one model and spares the page.
- [Ranking uses listing prices, so a model with a cheap endpoint may fall to a later page, more likely with 5 per page] → Documented.
- [A bound admits a model by listing price whose endpoints all miss it, or rejects one with an endpoint inside it] → Documented.
- [The judge refuses a state over 32,000 bytes, so longer results may leave more rubrics unscored] → The report counts them. They carry no weight.
- [A lookup no longer filters, so the model must read parameter lists itself] → A search does the filtering. The instructions say to check.
- [The eval gate judges lookups only] → The eval change lands before the pull request opens.
