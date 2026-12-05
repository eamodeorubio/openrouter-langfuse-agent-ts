# Design

## Context

`recovered` reads only the rounds of successful `get_model` calls. The check of the asked model already accepts a search that lists it. See proposal.md.

## Goals / Non-Goals

**Goals:**

- A run that reads the corrected model from a search recovers.

**Non-Goals:**

- Judging the prices the answer states. `wrong-value` does that.
- Changing what the CLI tells the model to do after a failed lookup.

## Decisions

**Count a search only when an entry has exactly the corrected slug.** A search that lists `a/b:batch` or another model of the family has not read the model that was meant.

**Keep the rule on rounds.** A search before the failed lookup is no answer to it, as with an earlier lookup.

## Risks / Trade-offs

- [A broad search lists the corrected model by chance and the run then gives up] → `wrong-value` fails it, since the answer holds no price.
- [Earlier versions pass more runs when judged again] → Their search entries held listing prices only, and the answer is still checked against what the run read.
