# Spec Delta

## ADDED Requirements

### Requirement: Which endpoints get_model lists
`get_model` SHALL read `GET /api/v1/models/{author}/{name}/endpoints`. An endpoint is eligible when its status is 0 or absent and it supports every requested parameter. `endpoints` SHALL hold at most five eligible ones, by ascending blended price at `input_per_output`, ties by slug, unpriced last. `endpoint_count` SHALL count all eligible ones.

#### Scenario: Five cheapest
- **WHEN** a model has eight eligible standard endpoints
- **THEN** `endpoints` holds the five with the lowest blended price, in order, and `endpoint_count` is 8

#### Scenario: Parameters
- **WHEN** the call requires `tools` and the cheapest endpoint lacks it
- **THEN** that endpoint is neither listed nor counted

#### Scenario: Unavailable
- **WHEN** an endpoint has status -2
- **THEN** it is neither listed nor counted

#### Scenario: Mix
- **WHEN** endpoint `p` costs 1 and 5, endpoint `q` costs 2 and 1, and `input_per_output` is 3
- **THEN** `q` comes first, and with `input_per_output: 10` `p` comes first

#### Scenario: A standard endpoint is always shown
- **WHEN** the five cheapest eligible endpoints are flex or priority and a sixth is standard
- **THEN** the cheapest standard endpoint takes the fifth place

#### Scenario: No endpoint
- **WHEN** the model is a router and the API lists no endpoint
- **THEN** `endpoints` is empty and `endpoint_count` is 0

### Requirement: What an endpoint entry holds
Each entry SHALL hold `slug` (the API's `tag`), `service_tier` (`standard` when the API gives none), `prompt_price` and `completion_price` in USD per million tokens, `context_length`, and `overrides`, shaped as in `pricing`, when the endpoint has them. It SHALL hold no other field.

#### Scenario: Flex
- **WHEN** the API gives `tag: "openai/flex"`, `service_tier: "flex"` and prompt `0.0000005`
- **THEN** the entry holds `slug` `openai/flex`, `service_tier` `flex` and `prompt_price` 0.5

#### Scenario: Standard
- **WHEN** the API gives `service_tier: null`
- **THEN** the entry holds `service_tier` `standard`

### Requirement: Endpoints that cannot be read
When the model is read and its endpoints are not, `get_model` SHALL succeed with the model's fields, `endpoints: null`, `endpoint_count: null` and `endpoints_error` holding the API's message, with the key redacted.

#### Scenario: Endpoints fail
- **WHEN** the endpoints request fails after its retries
- **THEN** the result holds the listing `pricing`, `endpoints` `null` and the message

#### Scenario: Unknown model
- **WHEN** the model request answers 404
- **THEN** the result is `Model not found: <slug>`, as before

### Requirement: The two prices are told apart
The description of `get_model` SHALL say that `pricing` is the model's listing price, which names no endpoint, that `endpoints` lists the cheapest eligible ones with the slug to request each, and that a `flex` endpoint has lower processing priority. The description of `search_models` SHALL say that `get_model` lists prices by endpoint.

#### Scenario: Descriptions
- **WHEN** both descriptions are read
- **THEN** they say the above

## MODIFIED Requirements

### Requirement: get_model arguments
`get_model` SHALL take `slug`, required: `author/name`, with an optional `:variant` suffix. A value that is not two non-empty parts around one `/` SHALL fail validation. It SHALL take two optional arguments, `supported_parameters` and `input_per_output`. A `null` value SHALL be read as absent. Unknown arguments SHALL fail validation.

| Argument | Type | Meaning |
| --- | --- | --- |
| `supported_parameters` | non-empty list of non-empty strings | list only endpoints that support all of them |
| `input_per_output` | number > 0, or its text, default 3 | input tokens per output token, to rank endpoints |

| `slug` | Result |
| --- | --- |
| `openai/gpt-5` | valid |
| `openai/gpt-5:free` | valid |
| `gpt-5`, `/gpt-5`, `openai/`, `a/b/c`, `` | validation failure |

#### Scenario: Request path
- **WHEN** the model calls `get_model` with `openai/gpt-5:free`
- **THEN** the CLI requests `GET /api/v1/model/openai/gpt-5:free`

#### Scenario: Bad mix
- **WHEN** the model sends `input_per_output: 0`
- **THEN** the result is `Invalid arguments. input_per_output: must be above 0, the input tokens for each output token, such as 3; got 0.`

#### Scenario: Described
- **WHEN** the schema of `get_model` is read
- **THEN** both optional arguments state their meaning and default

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
