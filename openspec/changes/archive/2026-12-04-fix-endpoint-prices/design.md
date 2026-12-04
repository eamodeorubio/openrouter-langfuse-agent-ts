# Design

## Context

The endpoints API gives each endpoint a `tag`, a `service_tier`, prices, supported parameters, a context window and a status. OpenRouter documents the tag as the value for `provider.only`, a tier suffix included. A flex endpoint serves a request only when asked for. `openai/gpt-5.4` has few endpoints; `deepseek/deepseek-v4.1-flash-1017` had 55.

In a sample of 94 models on 2026-12-04, the listing price equalled the cheapest healthy standard endpoint in 74. That endpoint was cheaper in 11, and 9 had no healthy standard endpoint.

## Goals / Non-Goals

**Goals:**

- An answer's price comes with the endpoint that sells it.

**Non-Goals:**

- Endpoints in search results, or ranking searches by endpoint price.
- Uptime, latency, throughput or quantization.

## Decisions

**Endpoints in `get_model` only.** A search would need a request per match.

**Five entries.** Enough to show standard beside cheaper tiers, small enough to send again on every round.

**The cheapest standard price leads the answer.** The listing price names no endpoint, so the user cannot request it. The cheapest listed price may be flex, which trades priority for cost. Cheapest standard is both requestable and ordinary service.

**Keep the listing `pricing`.** It ties `get_model` to search results.

**Eligible means status 0.** The API documents the values 0, -1, -2, -3, -5 and -10 and not their meaning. Negative ones seen had poorer uptime. Recommending one is the worse mistake.

**Show `context_length` per endpoint.** Endpoints of one model can differ, and a cheap one with a short window may not fit.

**A failed endpoints read degrades.** The model's own data is still true.

**Both requests run together**, under the deadline of the tool call. The SDK call is `endpoints.list`.

## Risks / Trade-offs

- [Search ranks by listing price, so a model with a very cheap endpoint may rank low] → Documented as a limit.
- [More lookups, more rounds; the budget question already runs out] → The instructions ask for lookups together. The eval gate and the next full run measure it.
- [`only` pins one endpoint and loses fallback] → The docs say so.
- [A standard endpoint may be quantized] → Not shown. Left for a later change.
- [The SDK may reject an endpoint field it does not know] → The failure degrades; tests use a recorded reply.
