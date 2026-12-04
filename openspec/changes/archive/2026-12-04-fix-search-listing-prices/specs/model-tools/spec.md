# Spec Delta

## ADDED Requirements

### Requirement: Search prices are listing prices
Every `prompt_price` and `completion_price` of a `search_models` result SHALL be the model's listing price: the one in `GET /api/v1/models` asked with `output_modalities=all` and no filter. A model that list lacks SHALL carry `null` for both. A price from a filtered list SHALL NOT reach the result.

#### Scenario: A filter that shifts the price
- **WHEN** the list filtered by `supported_parameters=tools` prices `a/x` at 0.5 and 2.5, and the unfiltered list prices it at 1 and 5
- **THEN** the result holds `a/x` with `prompt_price` 1 and `completion_price` 5

#### Scenario: Every route
- **WHEN** a search uses an API sort, a price sort, a price bound or a `category`
- **THEN** each entry holds the listing price

#### Scenario: Which models
- **WHEN** a search filters by `supported_parameters`
- **THEN** the models are those of the filtered list

#### Scenario: A model the unfiltered list lacks
- **WHEN** a filtered list holds `c/z` and the unfiltered list does not
- **THEN** `c/z` carries `null` prices

### Requirement: The unfiltered list is read once
A run SHALL read the unfiltered list at most once, through as many pages as it takes. A failed read SHALL return the error as the result of the call, SHALL NOT be kept, and no result SHALL fall back to the prices of a filtered list.

#### Scenario: Two searches
- **WHEN** a run makes two searches with different filters
- **THEN** the API receives one request for the unfiltered list

#### Scenario: Failure
- **WHEN** the request for the unfiltered list fails after its retries
- **THEN** the call returns the error as a tool result, and the next search requests the list again

### Requirement: Price rules use the listing price
Price sorts, `paid_only` and the four price bounds SHALL judge each model by its listing price. A bound SHALL include its value. A model with a `null` price SHALL fail every bound on that price. The bounds SHALL apply before the sort, the page and `total`.

#### Scenario: Bounds
- **WHEN** the listing input price of a model is the value of the row and the call sends `max_prompt_price: 1`
- **THEN** the model is kept or dropped as the table says

| Listing input price | Kept |
| --- | --- |
| 0, 0.5, 1 | yes |
| 1.01, `null` | no |

#### Scenario: A bound a filtered price would pass
- **WHEN** the call has `supported_parameters: ["tools"]` and `max_prompt_price: 0.75`, and `a/x` costs 0.5 filtered and 1 unfiltered
- **THEN** `a/x` is not in the result

#### Scenario: Ranking
- **WHEN** the sort is `input-price-low-to-high`, `a/x` costs 0.5 filtered and 1 unfiltered, and `b/y` costs 0.8 in both
- **THEN** `b/y` comes first

#### Scenario: Bounds with an API sort
- **WHEN** the call has `sort: "newest"`, `max_prompt_price: 1`, `limit: 2` and `offset: 2`
- **THEN** the page, `total` and `next_offset` count the models within the bound, in the order of the API

### Requirement: Search prices describe themselves
The description of `search_models` SHALL say that `prompt_price` and `completion_price` are the listing price: what OpenRouter lists for the model with no filter, whatever the filters of the search. It SHALL say that the price names no endpoint, that endpoints of the model may cost more or less, and that price sorts and bounds use it.

#### Scenario: Description
- **WHEN** the description of `search_models` is read
- **THEN** it says all of the above

## MODIFIED Requirements

### Requirement: search_models arguments
`search_models` SHALL accept the arguments below, all optional, and SHALL send each given one to `GET /api/v1/models` under the API's own name, except `input_per_output`, `paid_only`, the price sorts and the four price bounds, which the tool applies itself. A `null` value SHALL be read as the argument being absent. Unknown arguments SHALL fail validation.

#### Scenario: Accepted arguments
- **WHEN** the model sends an argument of the table
- **THEN** the call is valid when the value fits the type and range given

| Argument | Type | Meaning |
| --- | --- | --- |
| `query` | string | free text over name and slug |
| `category` | enum | use case, as the API lists them |
| `sort` | enum | an order the API applies, or a price order the tool applies |
| `input_per_output` | number > 0, default 3 | input tokens per output token, for a blended sort |
| `paid_only` | boolean | with a price sort, drop models that cost nothing or have no price |
| `input_modalities`, `output_modalities` | string list | modalities required |
| `supported_parameters` | string list | parameters required, such as `tools` |
| `min_context_length` | integer ≥ 1 | context window floor |
| `min_prompt_price`, `max_prompt_price` | number ≥ 0 | keep models whose input price is at least, or at most, this many USD per million tokens |
| `min_completion_price`, `max_completion_price` | number ≥ 0 | the same for the output price |
| `architecture`, `authors`, `providers` | string, string list, string list | family, author slugs, hosting providers |
| `min_intelligence_index` | number ≥ 0 | benchmark floor |
| `min_tool_success_rate` | number 0 to 1 | tool-calling reliability floor |
| `max_age_days` | integer ≥ 0 | newest models only |
| `zero_data_retention` | boolean | only models with zero-data-retention endpoints |
| `limit` | integer 1 to 50, default 10 | page size |
| `offset` | integer ≥ 0, default 0 | records to skip |

#### Scenario: Cheap tool-capable models
- **WHEN** the model calls `search_models` with `sort: "newest"`, `supported_parameters: ["tools"]`, `limit: 5`
- **THEN** the request carries `sort=newest`, `supported_parameters=tools`, `limit=5`

#### Scenario: Null as absent
- **WHEN** the model sends every argument as `null`, as some providers make it do
- **THEN** the call is valid, the request carries only `limit=10` and `offset=0`, and the schema offered to the model allows `null` for each optional argument

#### Scenario: Bounds
- **WHEN** the model sends a `limit` of the table
- **THEN** the call has the result the table gives

| `limit` | Result |
| --- | --- |
| 1, 50 | valid |
| 0, 51, 2.5, `"ten"` | validation failure |

#### Scenario: Removed sorts
- **WHEN** the model sends a `sort` from the table
- **THEN** the call has the result the table gives

| `sort` | Result |
| --- | --- |
| `pricing-low-to-high`, `pricing-high-to-low` | validation failure |
| `input-price-low-to-high`, `blended-price-high-to-low` | valid |

#### Scenario: Options that need a price sort
- **WHEN** the model sends the arguments of a row
- **THEN** the call has the result the table gives

| Arguments | Result |
| --- | --- |
| `input_per_output: 3` with a `blended-price-*` sort | valid |
| `input_per_output: 3` with any other sort or none | validation failure |
| `input_per_output: 0` or `-1` | validation failure |
| `paid_only: true` with a price sort | valid |
| `paid_only: true` with any other sort or none | validation failure |
| `paid_only: false` with any sort or none | valid, no effect |

#### Scenario: Retired benchmarks
- **WHEN** the model sends the argument of a row
- **THEN** the call fails validation, and no request is made

| Argument |
| --- |
| `sort: "coding-high-to-low"` |
| `sort: "agentic-high-to-low"` |
| `min_coding_index: 30` |
| `min_agentic_index: 20` |

#### Scenario: Index sorts
- **WHEN** the model sends a `sort` of the table
- **THEN** the request carries the same `sort`

| `sort` |
| --- |
| `finance-and-accounting-high-to-low` |
| `strategy-and-ops-high-to-low` |
| `legal-high-to-low` |
| `healthcare-and-medical-high-to-low` |
| `engineering-high-to-low` |
| `economics-high-to-low` |
| `cyber-high-to-low` |
| `openness-high-to-low` |
| `multilingual-high-to-low` |

#### Scenario: Decision index
- **WHEN** the model sends `sort: "decision-high-to-low"`
- **THEN** the call fails validation

### Requirement: Price sorts use one fetch per filter set
A price sort or a price bound SHALL read every match of the API filters, with the API sort if any, through as many pages as it takes, and keep it for the run. A later call with the same API filters and API sort SHALL read them no more, whatever its price sort, bounds, `paid_only`, `input_per_output`, `limit` or `offset`. A failed fetch SHALL NOT be kept. A call with neither SHALL fetch one page of matches and keep no match.

#### Scenario: Paging through a sort
- **WHEN** the model asks for `input-price-low-to-high` with `limit: 10`, then again with `offset: 10`
- **THEN** the API receives the requests of the first call only

#### Scenario: Another sort of the same matches
- **WHEN** the model then asks for `output-price-low-to-high` with the same filters
- **THEN** the API receives no request

#### Scenario: Other filters
- **WHEN** the model asks for the same sort with a different `min_context_length`
- **THEN** the API receives the requests for the new filters

#### Scenario: Failure
- **WHEN** the API fails on the second page of a fetch
- **THEN** the call returns the error as a tool result, and the next call with the same filters fetches again

#### Scenario: Too many matches
- **WHEN** the matches would take more than 5 pages of 1000
- **THEN** the call returns a tool result that asks the model to narrow the filters, and nothing is kept

#### Scenario: Another bound
- **WHEN** the model searches with `max_prompt_price: 1`, then with `max_prompt_price: 2` and the same other arguments
- **THEN** the second call makes no request

#### Scenario: Too many matches under a bound
- **WHEN** a call with a price bound matches more than 5 pages of 1000
- **THEN** the result asks to narrow the filters and does not offer a price bound as a way to narrow them

### Requirement: Category requests
A `search_models` call with `category` SHALL send no `offset`, `limit`, `supported_parameters` or price bound to the API, as an exception to the arguments the tool passes on. It SHALL send every other filter, and an API sort, unchanged. A call without `category` SHALL send `supported_parameters` when given.

#### Scenario: What the API receives
- **WHEN** the model searches with `category: "programming"`, `supported_parameters: ["tools"]`, `sort: "newest"`, `limit: 5` and `offset: 5`
- **THEN** the query of the request is `category=programming` and `sort=newest`, and nothing else

#### Scenario: Without a category
- **WHEN** the model searches with `limit: 5` and `supported_parameters: ["tools"]`
- **THEN** the request carries `limit=5`, `offset=0` and `supported_parameters=tools`

### Requirement: Category results are filtered and paged by the tool
With `category`, the tool SHALL keep the models that list every one of `supported_parameters` and meet the price bounds, then apply `offset` and `limit` to them in the order of the sort. `total` SHALL count the models kept, and `next_offset` SHALL be `null` on the last page.

#### Scenario: Required parameters
- **WHEN** the API returns `a/x` with `tools` and `seed`, `b/y` with `seed`, and `c/z` with `tools`, and the call requires `tools`
- **THEN** `models` holds `a/x` and `c/z`, in that order, and `total` is 2

#### Scenario: A page
- **WHEN** 5 models are kept, `limit` is 2 and `offset` is 2
- **THEN** `models` holds the third and the fourth, `total` is 5 and `next_offset` is 4

#### Scenario: Past the end
- **WHEN** `offset` is 9 and 5 models are kept
- **THEN** `models` is empty, `total` is 5 and `next_offset` is `null`

#### Scenario: Price sort
- **WHEN** the call has `category` and a price sort
- **THEN** the price order and `paid_only` apply to the kept models before the page, and a later page makes no request
