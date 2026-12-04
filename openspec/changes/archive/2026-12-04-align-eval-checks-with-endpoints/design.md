# Design

## Context

The checks trust the tool outputs for the figures of a run (`modelRecord` takes the first successful call that holds a model) and trust the snapshot for what fits a budget. The snapshot holds listing prices only.

Review of the checks against the two fixes:

| Check | Effect | Change |
| --- | --- | --- |
| asked figures | fails an endpoint price | accept any pair |
| workload cost, ratio | fails a cost at an endpoint price | accept any pair |
| within budget | fails a model that only an endpoint brings within | accept listed endpoints |
| invented models | endpoint slugs look like model slugs; they are in the lookup output | tests only |
| free model, no fixed price, unknown model | free endpoints cost 0; routers list none | none |
| search checks, ambiguity, recovery, tool use | read slugs, arguments and calls | none |
| oracle queries | use listing prices, as search now ranks | none |
| judge rubrics | lookup outputs grow, and the grounding state has a 32,000 byte limit | measure on the gate run |

## Goals / Non-Goals

**Goals:**

- No right answer fails because it quoted an endpoint.

**Non-Goals:**

- A check that the answer names an endpoint, or pairs it with its own price.
- Endpoint data in the snapshot.
- The other check faults found in the 1.3.0 run.

## Decisions

**Take endpoint prices from the run's tool outputs.** A snapshot of endpoints needs a request per model, hundreds a run. The checks already trust tool figures, and the CLI's offline tests cover the tool.

**Accept the listing price too.** The instructions prefer an endpoint price, but a router or a failed read leaves only the listing price. Judging the preference is a new check.

## Risks / Trade-offs

- [More accepted figures, so a wrong one passes more easily] → A pair must come from one place; five endpoints bound the set.
- [An answer may quote a flex price as standard] → Not judged. A candidate for a later check.
