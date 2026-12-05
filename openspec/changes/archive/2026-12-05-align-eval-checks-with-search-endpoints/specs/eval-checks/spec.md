# Spec Delta

## MODIFIED Requirements

### Requirement: Asked figures
A case SHALL name the figures its answer must hold. Each expected figure SHALL come from the run's own tool outputs: the model's own, or an endpoint's listed for it. Input and output price asked together SHALL come from one price pair. A missing or different figure SHALL fail with `wrong-value`. When the output holds no figure for the asked model the run SHALL fail with `wrong-search`.

#### Scenario: Matching rules
- **WHEN** an expected figure is looked for in the answer
- **THEN** it matches as this table says

| Figure | Matches in the answer |
| --- | --- |
| price, tolerance 0 | the number, with or without a currency mark or trailing zeros: `0.03`, `$0.030` |
| token count, tolerance 0 | the digits with or without separators, or a `k` or `m` form equal to count/1000 or count/1024, or count/10^6 or count/1024², at the stated precision: `131,072`, `131 072` (a space, a no-break space, a narrow no-break space or a thin space), `131k`, `128k` for 131072 |
| cost, tolerance 1% | a money amount, marked `$` or `USD`, within 1%: `$3.02` for 3.00 |

#### Scenario: Wrong price
- **WHEN** the output holds an input price of 0.05 and the answer states 0.50
- **THEN** the run carries `wrong-value`

#### Scenario: Unmarked count
- **WHEN** the answer says `90 million tokens` and the expected cost is 90
- **THEN** that number does not match, because it carries no `$` or `USD`

#### Scenario: Endpoint price
- **WHEN** the lookup holds listing prices 0.17 and 0.36 and an endpoint at 0.017 and 0.085, and the answer states the endpoint's two
- **THEN** the run passes this check

#### Scenario: Mixed pair
- **WHEN** the answer states the listing input price and only the endpoint's output price
- **THEN** the run carries `wrong-value`

#### Scenario: Endpoint context
- **WHEN** the answer states the context window of a listed endpoint
- **THEN** it matches the context figure

#### Scenario: Search endpoint
- **WHEN** a search entry holds listing prices 0.17 and 0.36 and an endpoint at 0.017 and 0.085, no lookup ran, and the answer states the endpoint's two
- **THEN** the run passes this check

### Requirement: Recommendations within a need
A case that declares a budget SHALL fail with `bad-recommendation` when the answer names no model that is in the snapshot, supports every required parameter and costs at most the budget a month for the declared workload, at its snapshot price or at the price of an endpoint of the run that counts for those parameters. The monthly cost is the tokens of the month times the price per million tokens, input and output.

#### Scenario: Chatbot budget
- **WHEN** the workload is 2,000 chats a day of 1,500 input and 400 output tokens for 30 days, the budget is 300 USD, tools are required, and the answer names `a/b` at 1.0 and 4.0 USD with tools
- **THEN** the monthly cost is 186 USD and the run passes this check

#### Scenario: Over budget
- **WHEN** every model the answer names costs more than the budget
- **THEN** the run carries `bad-recommendation`

#### Scenario: Within budget by an endpoint
- **WHEN** a model is over budget at its snapshot price, and a search that required `tools` lists an endpoint that brings it within
- **THEN** the run passes this check

#### Scenario: Endpoint that was not asked for the parameters
- **WHEN** a search that required no parameter lists that endpoint and the case requires `tools`
- **THEN** the endpoint price does not count

#### Scenario: Which endpoints count
- **WHEN** a case requires `tools` and an endpoint of the row brings a model within the budget
- **THEN** it counts as the table says

| Endpoint | Counts |
| --- | --- |
| in a search entry, the call required `tools` | yes |
| in a search entry, the call did not require `tools` | no |
| in a lookup, supports `tools`, `available` true | yes |
| in a lookup, lacks `tools` | no |
| in a lookup, `available` false | no |
| in a lookup, states neither field, the call required `tools` | yes |
| in a lookup, states neither field, the call required nothing | no |
| in a failed call | no |

### Requirement: Price pairs of a run
A price pair of a model SHALL be an input and an output price from one place in a successful tool output: a search entry, the `pricing` of a lookup, or one entry of the `endpoints` of either. A cost check SHALL accept a cost computed from any pair of the model. When no result of the run lists endpoints for a model, its only pair is that of the first successful result that holds it.

#### Scenario: Workload cost at an endpoint
- **WHEN** the answer states the monthly cost within 1% of the one an endpoint pair gives
- **THEN** the run does not carry `wrong-value`

#### Scenario: No pair gives it
- **WHEN** the stated cost matches no pair of the model
- **THEN** the run carries `wrong-value`

#### Scenario: Ratio of two models
- **WHEN** the answer compares two models
- **THEN** the ratio must be within 1% of that of two costs the answer states, one for each model

#### Scenario: A run without endpoints
- **WHEN** a saved run holds no `endpoints`
- **THEN** every check judges it as before

#### Scenario: Pair from a search endpoint
- **WHEN** the answer states the monthly cost within 1% of the one an endpoint of a search entry gives
- **THEN** the run does not carry `wrong-value`

### Requirement: Endpoint slugs are sourced
An endpoint slug that a lookup or a search listed SHALL NOT count as an invented model.

#### Scenario: Slug with a slash
- **WHEN** a lookup lists `openai/flex` and `google-vertex/global/flex`, and the answer names both
- **THEN** the run does not carry `invented-data`

#### Scenario: Slug no lookup listed
- **WHEN** the answer names `openai/flex` and no output holds it
- **THEN** the run carries `invented-data`

#### Scenario: Slug a search listed
- **WHEN** a search entry lists `openai/flex` and the answer names it
- **THEN** the run does not carry `invented-data`
