# Design

## Context

The checks trust the tool outputs of a run for its figures, and the snapshot for which models fit a need. A search entry now carries `endpoints` already filtered by the arguments of its call. A lookup lists every endpoint, each with `supported_parameters` and `available`. Runs saved from 1.3.1 hold lookup endpoints with neither field. See proposal.md for the motivation.

## Goals / Non-Goals

**Goals:**

- No right answer fails because its endpoint came from a search.
- A saved run keeps its verdicts.

**Non-Goals:**

- A check that the answer quotes the cheapest suitable endpoint.
- Endpoint data in the snapshot.

## Decisions

**Judge a search endpoint by the arguments of its call.** A search entry lists no parameters, and the tool has already filtered by what the call required.

**Judge a lookup endpoint by what it says of itself.** The lookup takes no requirement, so each endpoint's parameters and availability decide.

**Fall back to the call for an endpoint that says nothing.** That is the shape of a saved run, where the call did the filtering. The alternative, dropping support for those runs, would break comparisons between reports.

**Accept any listed price as a figure, available or not.** The figure checks ask whether the answer states what a tool returned. Only the budget check asks whether the user could buy at it.

## Risks / Trade-offs

- [Search results hold many more prices, so a wrong figure passes more easily] → A pair must still come from one place and belong to the model asked about.
- [An answer may quote an unavailable or flex endpoint as the standard price] → Not judged. A candidate for a later check.
- [Longer outputs may leave more judge rubrics over their size limit] → The report counts them. Read them on the gate run.
