# model-tools Specification

## Purpose
Defines the two tools the model uses to read OpenRouter's catalog: `get_model` for one model and `search_models` for filtered, sorted lists. Fixes their arguments, units and results.

## Requirements

### Requirement: get_model arguments
`get_model` SHALL take one argument, `slug`, required: `author/name`, with an optional `:variant` suffix. A value that is not two non-empty parts around one `/` SHALL fail validation. Unknown arguments SHALL fail validation.

| `slug` | Result |
| --- | --- |
| `openai/gpt-5` | valid |
| `openai/gpt-5:free` | valid |
| `gpt-5`, `/gpt-5`, `openai/`, `a/b/c`, `` | validation failure |

#### Scenario: Request path
- **WHEN** the model calls `get_model` with `openai/gpt-5:free`
- **THEN** the CLI requests `GET /api/v1/model/openai/gpt-5:free`

#### Scenario: Bad mix
- **WHEN** the model sends `input_per_output`, with any value
- **THEN** the call fails validation and names the argument, and no request is made

#### Scenario: Described
- **WHEN** the schema of `get_model` is read
- **THEN** it offers `slug` and no other argument

### Requirement: get_model result
`get_model` SHALL return these fields of the API's model: `id`, `name`, `description`, `created` (ISO date), `knowledge_cutoff`, `expiration_date`, `context_length`, `max_completion_tokens`, `input_modalities`, `output_modalities`, `tokenizer`, `supported_parameters`, `pricing`, `reasoning`, `benchmarks`. It SHALL add `endpoints` and `endpoint_count`, and `endpoints_error` when the endpoints cannot be read. Fields the API omits SHALL be omitted. It SHALL return no other field. `benchmarks` SHALL NOT hold `coding_index` or `agentic_index`, and `benchmarks.artificial_analysis` SHALL hold only the indexes that have a score.

#### Scenario: Known model
- **WHEN** the API returns a model with pricing, reasoning and benchmarks
- **THEN** the result holds each of those fields and `pricing` is in USD per million tokens

#### Scenario: Which prices
- **WHEN** the API pricing holds `prompt`, `completion`, `input_cache_read`, `request`, `image`, `web_search` and `overrides`
- **THEN** `pricing` holds `prompt`, `completion`, `input_cache_read` and `overrides`, each token price in USD per million tokens, and no per-request, image, audio or web-search price

#### Scenario: Retired indexes
- **WHEN** the API returns `coding_index` and `agentic_index`, null or not
- **THEN** `benchmarks.artificial_analysis` holds neither and keeps the other indexes

#### Scenario: Unscored indexes
- **WHEN** the API returns `legal_index: 41.2` and `cyber_index: null`
- **THEN** `benchmarks.artificial_analysis` holds `legal_index` and no `cyber_index`

#### Scenario: No score at all
- **WHEN** every Artificial Analysis index of the model is null
- **THEN** `benchmarks` holds no `artificial_analysis`

### Requirement: Prices in USD per million tokens
Every price a tool returns SHALL be a number in USD per million tokens, converted from the API's per-token decimal string by an exact decimal shift. A price that is not a non-negative decimal string, such as the `-1` of a routing model, SHALL become `null`.

| API string | Tool value |
| --- | --- |
| `0.000003` | `3` |
| `0.0000001` | `0.1` |
| `0` | `0` |
| `-1` | `null` |
| `abc`, `` | `null` |

#### Scenario: No floating error
- **WHEN** the API prices are `0.000003`, `0.0000015` and `0.00000007`
- **THEN** the tool values are `3`, `1.5` and `0.07`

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
| `limit` | integer 1 to 10, default 5 | page size |
| `offset` | integer ≥ 0, default 0 | records to skip |

#### Scenario: Cheap tool-capable models
- **WHEN** the model calls `search_models` with `sort: "newest"`, `supported_parameters: ["tools"]`, `limit: 5`
- **THEN** the request carries `sort=newest`, `supported_parameters=tools`, `limit=5`

#### Scenario: Null as absent
- **WHEN** the model sends every argument as `null`, as some providers make it do
- **THEN** the call is valid, the model list request carries only `limit=5` and `offset=0`, and the schema offered to the model allows `null` for each optional argument

#### Scenario: Bounds
- **WHEN** the model sends a `limit` of the table
- **THEN** the call has the result the table gives

| `limit` | Result |
| --- | --- |
| 1, 10 | valid |
| 0, 11, 50, 2.5, `"ten"` | validation failure |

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

### Requirement: search_models result
`search_models` SHALL return `total` (matches in the catalog), `offset`, `next_offset` (`null` on the last page) and `models`, in the order of the sort: the API's for an API sort, the tool's for a price sort. Each model holds `id`, `name`, `context_length`, `max_completion_tokens`, `prompt_price`, `completion_price`, `input_modalities`, `output_modalities`, `supports_reasoning`, `intelligence_index`, `created`, `endpoints` and `endpoint_count`, and `endpoints_error` when they cannot be read. With a sort by another Artificial Analysis index, each model SHALL also hold that index under its own name, `null` when unscored. It SHALL NOT hold the description, `coding_index` or `agentic_index`.

#### Scenario: Page of two
- **WHEN** the API returns 2 models of 37 matches for `offset: 0`
- **THEN** `total` is 37, `next_offset` is 2, and `models` has 2 entries

#### Scenario: Last page
- **WHEN** the API reports no next page
- **THEN** `next_offset` is `null`

#### Scenario: The ranking value is shown
- **WHEN** the sort is `finance-and-accounting-high-to-low`
- **THEN** each entry holds `finance_and_accounting_index` and `intelligence_index`, and no other index

#### Scenario: Other sorts
- **WHEN** the sort is `newest`, a price sort, `intelligence-high-to-low` or absent
- **THEN** each entry holds `intelligence_index` as its only index

### Requirement: Tool requests use the key safely
Tool requests SHALL authenticate with `OPENROUTER_API_KEY` and go only to OpenRouter. No tool result and no `tool:` line SHALL contain the key's value.

#### Scenario: Key echoed by the API
- **WHEN** the API's error text for a tool call contains the key
- **THEN** the result sent to the model and every stderr line show `[redacted]` in its place

### Requirement: Price sorts
A `sort` of `input-price-*`, `output-price-*` or `blended-price-*` SHALL order every match of the other arguments by that price, `low-to-high` ascending or `high-to-low` descending. The blended price is (`input_per_output` × input price + output price) / (`input_per_output` + 1). A model with no price in a sort SHALL come last in both directions. Models with equal prices SHALL come in ascending order of `id`.

#### Scenario: Cheapest input is not the cheapest average
- **WHEN** the matches are `a/x` (input 0.015, output 0.045), `b/y` (input 0.007, output 6.8) and `c/z` (input 0.021, output 0.063), and the sort is `input-price-low-to-high`
- **THEN** `models` holds `b/y`, `a/x`, `c/z`, in that order

#### Scenario: Blended price
- **WHEN** the sort is `blended-price-low-to-high` with `input_per_output: 3`, `a/x` costs 1 input and 5 output, and `b/y` costs 2 input and 1 output
- **THEN** the blended prices are 2 and 1.75, and `b/y` comes first

#### Scenario: Missing price and ties
- **WHEN** the sort is `output-price-high-to-low`, `c/z` has a `null` output price, and `a/x` and `b/y` both cost 3 on output
- **THEN** the order is `a/x`, `b/y`, `c/z`

### Requirement: Arguments describe themselves
The schema offered to the model SHALL give every argument of `search_models` a description that states what it means, its unit or accepted values, its default, and which other arguments it needs, excludes or interacts with. The description of `sort` SHALL name every value it accepts, say for each who applies it (the API or the tool) and by what it orders, and name the blended sorts as the choice when the user gives no usage. The tool description SHALL say that price sorts and `paid_only` are applied by the tool over every match. The schema SHALL offer the types the tool reads, text included.

#### Scenario: Every value is named
- **WHEN** the schema of `search_models` is read
- **THEN** every value of the `sort` enum appears in the description of `sort`, and the description says that models without a score or a price come last

#### Scenario: Compatibility is stated
- **WHEN** the schema is read
- **THEN** the description of `input_per_output` names the `blended-price-*` sorts as its only use, the description of `paid_only` names the price sorts as its only use, and each states what happens otherwise

#### Scenario: Prices say whose price and what bound
- **WHEN** the schema is read
- **THEN** the description of each price bound names the input or the output price, the unit USD per million tokens, and that the bound is inclusive, and says that a free model has price 0

#### Scenario: Paging
- **WHEN** the schema is read
- **THEN** the descriptions of `limit` and `offset` give the range and default, and say that `next_offset` of the previous result is the next `offset`

#### Scenario: Sort when the user gives no usage
- **WHEN** the schema is read
- **THEN** the description of `sort` says to use `blended-price-low-to-high` or `blended-price-high-to-low` when the user states no usage, and that the default mix is 3

#### Scenario: Text is offered
- **WHEN** the schema is read
- **THEN** each numeric argument offers the types `number` and `string`, and its description says that numeric text such as `"3"` is read as a number

#### Scenario: Booleans say what each value does
- **WHEN** the schema is read
- **THEN** each boolean argument offers the types `boolean` and `string`, and its description says that the text `"true"` or `"false"` is accepted, and what `true`, `false` and absence do

### Requirement: Argument errors tell the model what to send
A validation failure on `sort`, `input_per_output`, `paid_only`, `zero_data_retention` or any numeric argument SHALL return a tool result that names the argument, states the rule it broke, shows the value sent where the rule concerns the value, and says what to send instead, so that the next call can succeed without a guess.

#### Scenario: Messages
- **WHEN** the model sends an argument from the table
- **THEN** the result is the error in the table, with the argument as its path

| Arguments | Error |
| --- | --- |
| `sort: "pricing-low-to-high"` | `sort: "pricing-low-to-high" is not offered. For the lowest input price use "input-price-low-to-high", for the lowest output price "output-price-low-to-high", for a mix of both "blended-price-low-to-high"; "-high-to-low" reverses each. The values are: …` |
| `paid_only: true`, no price sort | `paid_only: needs a price sort. Set sort to one of "input-price-low-to-high", "input-price-high-to-low", "output-price-low-to-high", "output-price-high-to-low", "blended-price-low-to-high", "blended-price-high-to-low".` |
| `input_per_output: 3`, no blended sort | `input_per_output: applies to a blended sort only. Set sort to "blended-price-low-to-high" or "blended-price-high-to-low", or leave input_per_output out.` |
| `input_per_output: 0` | `input_per_output: must be above 0, the input tokens for each output token, such as 3; got 0.` |
| `limit: "many"` | `limit: must be a whole number from 1 to 10; got "many".` |
| `limit: [1]` | `limit: must be a whole number from 1 to 10; got [1].` |
| `paid_only: "yes"` | `paid_only: must be true or false, sent as a boolean or as the text "true" or "false"; got "yes".` |
| `zero_data_retention: 1` | `zero_data_retention: must be true or false, sent as a boolean or as the text "true" or "false"; got 1.` |

#### Scenario: Every numeric argument
- **WHEN** the model sends `"abc"` for any numeric argument
- **THEN** the error starts with the name of the argument, says what the argument must be, and ends with `got "abc".`

### Requirement: Paid only
With `paid_only: true` and a price sort, `search_models` SHALL drop every model whose input price and output price are both 0, and every model with a `null` price. `total` and the pages SHALL count the models that remain.

#### Scenario: Free models dropped
- **WHEN** 262 models match, 17 of them cost nothing, 8 have a `null` price, and `paid_only` is true
- **THEN** `total` is 237 and no free or unpriced model appears on any page

### Requirement: Price sorts use one fetch per filter set
A price sort or a price bound SHALL read every match of the API filters, with the API sort if any, through as many pages as it takes, and keep it for the run. A later call with the same API filters and API sort SHALL read the matches no more, whatever its price sort, bounds, `paid_only`, `input_per_output`, `limit` or `offset`. A failed fetch SHALL NOT be kept. A call with neither SHALL fetch one page of matches and keep no match.

#### Scenario: Paging through a sort
- **WHEN** the model asks for `input-price-low-to-high` with `limit: 10`, then again with `offset: 10`
- **THEN** the second call requests no model list

#### Scenario: Another sort of the same matches
- **WHEN** the model then asks for `output-price-low-to-high` with the same filters
- **THEN** the API receives no model list request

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
- **THEN** the second call requests no model list

#### Scenario: Too many matches under a bound
- **WHEN** a call with a price bound matches more than 5 pages of 1000
- **THEN** the result asks to narrow the filters and does not offer a price bound as a way to narrow them

### Requirement: Numbers and booleans may be sent as text
`search_models` SHALL read every numeric argument as a number or as the text of one, and every boolean argument (`paid_only`, `zero_data_retention`) as a boolean or as the text `true` or `false` in any letter case. It SHALL apply the range of the argument to the value it read, and SHALL send the API the number or boolean, never the text. Text counts as a number when, after trimming spaces, it is a decimal with an optional sign, an optional point and an optional exponent, and the value is finite.

#### Scenario: Numeric text
- **WHEN** the model sends the text of the row for a numeric argument
- **THEN** the call has the result the table gives

| Text | Result |
| --- | --- |
| `"200000"`, `" 3 "`, `"+3"`, `".5"`, `"3."`, `"1e3"`, `"0003"` | valid, read as that number |
| `""`, `" "`, `"abc"`, `"0x10"`, `"Infinity"`, `"NaN"`, `"1,000"`, `"3 tokens"`, `"1e999"` | validation failure |
| `"0"` for `limit`, `"11"` for `limit`, `"2.5"` for `limit` | validation failure, as the number would |

#### Scenario: What each numeric argument must be
- **WHEN** a numeric argument gets a value it does not accept
- **THEN** the error says `must be` and the phrase of the table, then `; got` and the value

| Argument | Phrase |
| --- | --- |
| `input_per_output` | `above 0, the input tokens for each output token, such as 3` |
| `min_context_length` | `a whole number of tokens, 1 or more` |
| `min_prompt_price`, `max_prompt_price`, `min_completion_price`, `max_completion_price` | `a price in USD per million tokens, 0 or more` |
| `min_intelligence_index` | `a score, 0 or more` |
| `min_tool_success_rate` | `a rate from 0 to 1` |
| `max_age_days` | `a whole number of days, 0 or more` |
| `limit` | `a whole number from 1 to 10` |
| `offset` | `a whole number, 0 or more` |

#### Scenario: Boolean text
- **WHEN** the model sends the value of the row for `paid_only` or `zero_data_retention`
- **THEN** the call has the result the table gives

| Value | Result |
| --- | --- |
| `true`, `"true"`, `"True"`, `"TRUE"`, `"tRuE"` | read as `true` |
| `false`, `"false"`, `"False"`, `"FALSE"`, `"fAlSe"` | read as `false` |
| `"yes"`, `"1"`, `"0"`, `""`, `" true"`, `"truee"`, `"falſe"`, `1`, `0` | validation failure |
| `null` | read as absent |

#### Scenario: Refused booleans keep the error
- **WHEN** the model sends `paid_only: "Yes"`
- **THEN** the error is `paid_only: must be true or false, sent as a boolean or as the text "true" or "false"; got "Yes".`

#### Scenario: Case does not change the call
- **WHEN** `paid_only` is sent as `"True"`, `"TRUE"` and `true` with the same other arguments
- **THEN** the three calls return the same result and send the same request

#### Scenario: A number and its text agree
- **WHEN** a number and its text are sent for the same numeric argument
- **THEN** both calls are valid or both fail, and the value read is the same

#### Scenario: The API gets the number
- **WHEN** the model sends `min_context_length: " 200000 "`, `limit: "5"` and `zero_data_retention: "False"`
- **THEN** the request carries `context=200000` and `limit=5`, and no `zdr`

### Requirement: Advice on paid_only is conditional
The schema of `search_models` SHALL advise `paid_only` only when the user asks for a paid model, and SHALL say that when the question does not ask for one, a free model is a valid answer and `paid_only` is left out. No description of the tool, and no line of the system message, SHALL advise `paid_only` without that condition. No description or message SHALL name an eval case, a question or a model id.

#### Scenario: Both descriptions state the condition
- **WHEN** the schema is read
- **THEN** the descriptions of `sort` and of `paid_only` each say to use `paid_only` only when the user asks for a paid model, and that a free model is otherwise a valid answer

#### Scenario: No unconditional advice
- **WHEN** the tool description, the descriptions of every argument and the system message are read
- **THEN** every sentence that tells the model to use or add `paid_only` is tied to the user asking for a paid model, and the text `add paid_only to skip free models` does not appear

#### Scenario: Descriptions say the text is read in any letter case
- **WHEN** the schema is read
- **THEN** the descriptions of `paid_only` and `zero_data_retention` say that the text `"true"` or `"false"` is read in any letter case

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
- **THEN** the price order and `paid_only` apply to the kept models before the page, and a later page requests no model list

### Requirement: A category list that continues is refused
When the API answers a category request with a link to a next page, the call SHALL return a tool result that says the list is incomplete and asks for a search without `category`. It SHALL NOT return part of the list.

#### Scenario: Next page offered
- **WHEN** the reply holds a non-null `links.next`
- **THEN** the result is that error, and no further request is made

### Requirement: The category description
The description of `category` SHALL say that the API answers with a short list it picks for that use, so that the cheapest or best of the list may not be the cheapest or best of the catalog.

#### Scenario: Schema
- **WHEN** the schema of `search_models` is read
- **THEN** the description of `category` says both

### Requirement: Benchmark indexes are explained
The descriptions offered to the model SHALL say how to read every Artificial Analysis index a tool can return: what it measures, its scale, that higher is better, and that a missing or null score means unscored, never zero. They SHALL ask the model to name Artificial Analysis when it quotes a score.

#### Scenario: get_model description
- **WHEN** the description of `get_model` is read
- **THEN** it names every index of the table with its scale

| Index | Scale |
| --- | --- |
| `intelligence_index` | 0 to 100 |
| `finance_and_accounting_index` | 0 to 100 |
| `strategy_and_ops_index` | 0 to 100 |
| `legal_index` | 0 to 100 |
| `healthcare_and_medical_index` | 0 to 100 |
| `engineering_index` | 0 to 100 |
| `economics_index` | 0 to 100 |
| `cyber_index` | 0 to 100 |
| `openness_index` | 0 to 100 |
| `multilingual_index` | 0 to 1 |
| `decision_index` | 0 to 100 |

#### Scenario: Comparing indexes
- **WHEN** the description of `get_model` is read
- **THEN** it says that each score is the best across the configurations tested, so two indexes of one model may come from different configurations

#### Scenario: Sort description
- **WHEN** the description of `sort` is read
- **THEN** it says which index each index sort ranks by, and that no index measures coding alone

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

### Requirement: What an endpoint entry holds
An entry in a search SHALL hold `slug` (the API's `tag`), `service_tier` (`standard` when the API gives none), `prompt_price` and `completion_price` in USD per million tokens, `context_length`, and `overrides`, shaped as in `pricing`, when present. An entry in `get_model` SHALL hold these and `provider_name`, `available`, `supported_parameters`, `max_completion_tokens`, `max_prompt_tokens`, `quantization` and `uptime_last_1d`. Neither SHALL hold another field.

#### Scenario: Flex
- **WHEN** the API gives `tag: "openai/flex"`, `service_tier: "flex"` and prompt `0.0000005`
- **THEN** the entry holds `slug` `openai/flex`, `service_tier` `flex` and `prompt_price` 0.5

#### Scenario: Standard
- **WHEN** the API gives `service_tier: null`
- **THEN** the entry holds `service_tier` `standard`

#### Scenario: Availability
- **WHEN** a lookup reads endpoints with status 0, no status and status -2
- **THEN** `available` is `true`, `true` and `false`

### Requirement: Endpoints that cannot be read
When a model is known and its endpoints are not read, the tool SHALL succeed with the model's fields, `endpoints: null`, `endpoint_count: null` and `endpoints_error` holding the API's message, with the key redacted. In a search, a failed read SHALL mark that model only.

#### Scenario: Endpoints fail
- **WHEN** the endpoints request of a lookup fails after its retries
- **THEN** the result holds the listing `pricing`, `endpoints` `null` and the message

#### Scenario: One model of a page
- **WHEN** the endpoints request fails for one model of a search page
- **THEN** that model carries `null` and the message, and the others carry their endpoints

#### Scenario: Unknown model
- **WHEN** the model request answers 404
- **THEN** the result is `Model not found: <slug>`, as before

### Requirement: The two prices are told apart
The description of `get_model` SHALL say that `pricing` is the listing price, which names no endpoint, that `endpoints` lists every endpoint with the slug to request it and what it supports, and that one with `available` false cannot be relied on. The description of `search_models` SHALL say that each model lists every available endpoint that matches the search, and which filters are not checked per endpoint: `zero_data_retention` and `min_tool_success_rate`. Both SHALL say that a `flex` endpoint has lower processing priority.

#### Scenario: Descriptions
- **WHEN** both descriptions are read
- **THEN** they say the above

### Requirement: Which endpoints a search entry lists
Each model of a `search_models` page SHALL hold `endpoints`, every available endpoint of the model that matches the search, with no cap, and `endpoint_count`, their number. Endpoints SHALL be read for the models of the page only. A model with no matching endpoint SHALL stay on the page. Available means status 0 or absent.

#### Scenario: What matches
- **WHEN** a search gives the argument of a row
- **THEN** an endpoint is listed only when it meets the condition

| Argument | Condition on the endpoint |
| --- | --- |
| `supported_parameters` | supports every one |
| `min_context_length` | context window at least this |
| the four price bounds | its own price within the bound, bound included; an unpriced endpoint fails |
| `providers` | its provider name is one of them, letter case ignored |
| every other argument | none |

#### Scenario: No cap
- **WHEN** a model on the page has 52 matching endpoints
- **THEN** `endpoints` holds 52 and `endpoint_count` is 52

#### Scenario: Nothing matches
- **WHEN** no endpoint of a model on the page matches
- **THEN** the model is on the page with `endpoints` empty and `endpoint_count` 0, and `total` and `next_offset` are unchanged

#### Scenario: Unavailable
- **WHEN** an endpoint has status -2
- **THEN** it is neither listed nor counted

#### Scenario: Order
- **WHEN** a search returns endpoints
- **THEN** they ascend by the price of the row, ties by slug, unpriced last

| `sort` | Endpoint order |
| --- | --- |
| `input-price-*` | input price |
| `output-price-*` | output price |
| `blended-price-*` | blend at `input_per_output` |
| any other, or none | blend at 3 |

#### Scenario: Page only
- **WHEN** 300 models match and the page holds 5
- **THEN** endpoints are requested for those 5 and no other

### Requirement: Endpoints are read once for a run
A run SHALL request the endpoints of a model at most once after a successful read, whichever tool asks. A failed read SHALL NOT be kept.

#### Scenario: Search then lookup
- **WHEN** a search lists `a/x` and the model then looks `a/x` up
- **THEN** the API receives one endpoints request for `a/x`

#### Scenario: Failure
- **WHEN** an endpoints read fails and a later call needs the same model
- **THEN** the endpoints are requested again

### Requirement: get_model lists every endpoint
`get_model` SHALL read `GET /api/v1/models/{author}/{name}/endpoints`. `endpoints` SHALL hold every endpoint the API lists, available or not, with no cap. Available ones SHALL come first. Within each group they SHALL ascend by blended price at 3 input tokens per output token, ties by slug, unpriced last. `endpoint_count` SHALL count them all.

#### Scenario: Every endpoint
- **WHEN** a model has eight endpoints, one with status -2
- **THEN** `endpoints` holds eight, the unavailable one last, and `endpoint_count` is 8

#### Scenario: No endpoint
- **WHEN** the model is a router and the API lists no endpoint
- **THEN** `endpoints` is empty and `endpoint_count` is 0

### Requirement: Endpoint filtering describes itself
The description of `search_models` SHALL tell apart the three states of `endpoints`, and the description of each argument SHALL say what it does to them. No description SHALL leave an empty list and an unread one to be read as the same.

#### Scenario: Three states
- **WHEN** the description of `search_models` is read
- **THEN** it says the meaning of each row

| `endpoints` | `endpoint_count` | Meaning |
| --- | --- | --- |
| entries | their number | every available endpoint that matches the search |
| `[]` | 0 | the endpoints were read and none matches; the model still matched the search as a model |
| `null` | `null` | the endpoints could not be read, `endpoints_error` says why; whether one matches is unknown |

#### Scenario: Each argument
- **WHEN** the schema of `search_models` is read
- **THEN** the description of each argument of a row says what the row says

| Argument | Its description says |
| --- | --- |
| `supported_parameters`, `min_context_length`, `providers` | filters models and each model's endpoints, so a model may show an empty list |
| the four price bounds | chooses models by listing price and endpoints by their own price, so a model may show an empty list |
| `zero_data_retention`, `min_tool_success_rate` | filters models only; the endpoints listed are not checked |
| `sort`, `input_per_output` | orders models by listing price, and the endpoints of each as the order of endpoints states |

#### Scenario: Lookup
- **WHEN** the description of `get_model` is read
- **THEN** it says that an empty list means the API lists no endpoint for the model, and that `null` means they could not be read

### Requirement: Tool descriptions say what a result holds
The `description` of each tool SHALL say, briefly, what the model must know of a result before its first call. It need not list fields whose names explain themselves. The description of `search_models` SHALL NOT send the model to `get_model` for prices or endpoints.

#### Scenario: Search
- **WHEN** the description of `search_models` is read
- **THEN** it says that each model lists its endpoints that match the search, that the prices of the model are the listing price, and that an endpoint's prices are the ones a request can get

#### Scenario: Lookup
- **WHEN** the description of `get_model` is read
- **THEN** it says that it gives the details of one model, names what it adds over a search entry (description, every benchmark score, the model's supported parameters, and every endpoint with its details), and says that prices and matching endpoints are already in search results
