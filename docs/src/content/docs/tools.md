---
title: How the model finds answers
description: The three tools the model can use while it answers, a lookup for one model, a search of the live catalog and a calculator, and how to watch them work.
---

A model's memory goes stale. OpenRouter's catalog changes often, and a price remembered from training is often wrong by the time you read it. So the tool gives the model a way to check. It offers three tools. `get_model` fetches the details of a single model by its slug: `author/name`, with an optional variant such as `:free`. The result carries the description, the context window, the input and output modalities, the supported parameters, the prices, the reasoning support, the benchmark scores and every endpoint that serves the model. `search_models` finds models, and shows with each one the endpoints that meet the search. `calculate` does the arithmetic. All three are described below, under Looking up one model, Searching the catalog and Doing the arithmetic.

Prices come back in US dollars per million tokens, the unit OpenRouter uses on its model pages. The API sends them per token, as decimal strings, and the tool moves the decimal point itself so the model never has to. Prices that are not per token, such as a flat fee per request or per image, are left out. Conditional prices, like a higher rate above a certain prompt size, are kept. A routing model such as `openrouter/auto` has no fixed price, and its price shows as `null`.

The system instructions tell the model to use its tools instead of its memory, to call independent lookups together, and to write nothing until it has the data. Asked to compare two models, a model usually requests both at once, and the tool runs the two lookups at the same time.

## Looking up one model

A model on OpenRouter is usually served by several endpoints: a provider, and sometimes a service tier, each with its own price and its own list of supported parameters. The price listed for the model, the listing price, names none of them, so you cannot ask for it. For `openai/gpt-oss-20b` on 4 December 2026 the listing price was $0.17 and $0.36 per million input and output tokens, and a standard endpoint sold the model at $0.017 and $0.085.

A search already shows the endpoints that fit it, as [Searching the catalog](#searching-the-catalog) describes. A lookup is for the whole picture of one model you can name. `get_model` takes a single argument, the slug, and reads both the model and its endpoints, in two requests that run together, or in one when a search has already read the endpoints.

The result keeps the model's listing price under `pricing` and adds `endpoints`: every one OpenRouter lists, with no cap, and `endpoint_count` says how many. The available ones come first. Within each group the cheapest comes first, by a blend of three input tokens for each output token. Each entry holds:

| Field                                        | What it says                                                        |
| -------------------------------------------- | ------------------------------------------------------------------- |
| `slug`                                       | the name to request the endpoint by                                 |
| `provider_name`                              | who serves it                                                       |
| `service_tier`                               | `standard`, or a tier such as `flex`                                |
| `prompt_price`, `completion_price`           | input and output price                                              |
| `overrides`                                  | conditional prices, when it has them                                |
| `context_length`                             | its context window, which can differ between endpoints of one model |
| `max_completion_tokens`, `max_prompt_tokens` | its own limits                                                      |
| `supported_parameters`                       | the request parameters it accepts                                   |
| `quantization`                               | the compression OpenRouter reports for it, if any                   |
| `available`                                  | `false` when OpenRouter marks it with a problem status              |
| `uptime_last_1d`                             | its uptime over the last day                                        |

A flex endpoint is cheaper and has lower processing priority, and it serves a request only when the request asks for it. A router such as `openrouter/auto` has no endpoints, and its list is empty. If the endpoints cannot be read, the lookup still succeeds with what is known of the model, `endpoints` and `endpoint_count` are `null` and `endpoints_error` says why.

The system instructions ask the model to read a model's endpoints, from a search or a lookup, before it states a cost or recommends it, and not to look up what it has already read. The answer should quote the cheapest standard endpoint that is available and does what you need, name its slug and show how to request it. It may add a cheaper flex endpoint as an option, saying that it has lower priority. When none of the suitable ones is standard, it quotes the cheapest and names its tier. When no endpoint is listed and you required nothing, it quotes the listing price and names none. When you required something and no endpoint offers it, it says so and does not recommend the model for that need. The request goes in the body of your API call:

```json
{ "provider": { "only": ["darkbloom/fp4"] } }
```

Know what that costs you. A pinned request cannot fall back to another provider when the pinned one fails. A slug with no suffix, such as `amazon-bedrock`, also matches the other variants and regions of that provider, whose prices may differ; a longer slug, such as `amazon-bedrock/eu-west-1`, narrows the choice. A search entry has no field for quantization, and a cheap endpoint may serve a compressed version of the model, so ask for a lookup of the model when that matters.

### Batch variants

Some slugs end in `:batch`, such as `anthropic/claude-sonnet-5.5:batch`. Each is a batch variant of a model, and its price is real only for work sent through OpenRouter's [Batch API](https://openrouter.ai/docs/batch-quickstart.md). You hand over a set of requests and collect the answers later. Most batches finish within 24 hours, some providers take a few days, and nothing streams. On 5 December 2026 the catalog held 90 such variants among 464 entries, and several of them ranked among the cheapest.

They arrive in search results beside everything else, and their endpoints may call themselves `standard`. Only the suffix gives them away, so the instructions explain it to the answering model. The model should keep the suffix on the slug, never offer a batch price as the price of a live request, and leave batch out of a recommendation for anyone who is waiting for the reply. If you say your work can wait, the model may offer the variant beside a live price; if you say nothing, it should treat the work as live and recommend no batch variant. Whenever it states a batch price, offered or asked about, it should say so and show where to send the work:

```text
POST https://openrouter.ai/api/v1/batches
```

The body names the model without the suffix, as `"model": "anthropic/claude-sonnet-5.5"`. It carries your requests in a list. To pin an endpoint, put `"provider": {"only": ["<slug>"]}` beside `"model"`, outside that list; a `provider` field inside a single request pins nothing. OpenRouter's documentation speaks of provider slugs there, and not every endpoint slug has been tried.

These are instructions to a model, and a model can miss them. When an answer quotes a price that looks too good, check the slug for the suffix. A model can also drop the suffix, so compare the figure with the model's page on OpenRouter, or ask for a lookup of the slug without `:batch`.

## Watching it work

The tool sends your question, reads the model's request for lookups, runs them, sends the results back and reads the next response. It repeats that until a response holds no further request. Each pass is a round. The text of every round goes to stdout as it arrives, with a newline between rounds when the text does not already end in one. The instructions ask the model not to talk before a lookup, but a model may add a remark anyway, and you will see it.

Lookups are quiet by default. Add `--verbose` and the tool writes one line to stderr for each call, just before it runs. This run was recorded before lookups listed endpoints, so its answer names none:

```text
$ ask-openrouter --verbose -q "How much does openai/gpt-oss-20b cost per million input and output tokens, and what is its context window? Compare with openai/gpt-oss-120b."
tool: get_model {"slug":"openai/gpt-oss-20b"}
tool: get_model {"slug":"openai/gpt-oss-120b"}
**OpenRouter pricing (USD per million tokens)**
| Model | Prompt (input) | Completion (output) | Context window |
|-------|----------------|---------------------|----------------|
| `openai/gpt-oss-20b` | **$0.018** | **$0.09** | 131 072 tokens |
| `openai/gpt-oss-120b` | **$0.15** | **$0.60** | 131 072 tokens |

**Comparison**

- **Cost**: `gpt-oss-20b` is roughly **8.3 × cheaper for prompts** and **6.7 × cheaper for completions** than `gpt-oss-120b`.
- **Context window**: Both models share the same 131 072‑token window, so you can use the same prompt length with either.

These figures come directly from OpenRouter’s catalog at the time of your question.
model: openai/gpt-oss-20b
tokens: 2678 prompt, 360 completion (84 reasoning), 3038 total
```

The line shows the arguments as the model sent them, on one line, cut after 200 characters. It appears whether or not the thinking is shown, and it never goes to stdout. The `tokens:` line adds up every round, because every round is billed. The `model:` line names the model that served the last one.

Models that reason keep their train of thought across rounds. The tool sends the reasoning back with the lookup results, exactly as it received it, signatures and all, and the model resumes where it stopped. There is nothing to configure.

A lookup that fails does not end the run. An unknown slug, a bad argument, a lookup that takes longer than 60 seconds or an API error goes back to the model as the result of that call. The model can correct the slug and try again, or tell you it could not find the model. Lookups follow the same retry rule as the model itself: a 429, a 5xx or a dropped connection is tried again up to four more times.

A model that keeps asking for lookups gets stopped. After eight rounds that end in tool calls, the tool sends one more request that forbids tools, which gives the model a last chance to answer with what it has. If it asks for a tool anyway, the tool writes one line to stderr and exits with code 3. Whatever text it had written stays on stdout.

## Searching the catalog

`search_models` asks OpenRouter to filter and sort its catalog, so the model can request "the ten cheapest models with a 200k context window that can call tools" and receive just those, instead of the whole catalog. Every argument is optional, and the ones the model gives are passed to OpenRouter. The exceptions are the price sorts and the four price bounds, which the tool applies itself, and, in a search by category, the page and the required parameters. All are described below.

| Argument                                       | What it does                                                                |
| ---------------------------------------------- | --------------------------------------------------------------------------- |
| `query`                                        | free text over names and slugs                                              |
| `category`                                     | use case, such as `programming` or `translation`                            |
| `sort`                                         | the order: price, age, popularity, context size, speed, benchmark scores    |
| `input_per_output`                             | for a blended price sort: input tokens for each output token (3 by default) |
| `paid_only`                                    | with a price sort, drop free models and models with no price                |
| `input_modalities`, `output_modalities`        | kinds of input and output the model must handle                             |
| `supported_parameters`                         | request parameters the model must support, such as `tools`                  |
| `min_context_length`                           | smallest context window, in tokens                                          |
| `min_prompt_price`, `max_prompt_price`         | input price bounds, in USD per million tokens                               |
| `min_completion_price`, `max_completion_price` | output price bounds, in USD per million tokens                              |
| `architecture`, `authors`, `providers`         | model family, author slugs, hosting providers                               |
| `min_intelligence_index`                       | lowest Artificial Analysis intelligence index                               |
| `min_tool_success_rate`                        | tool-calling reliability floor, from 0 to 1                                 |
| `max_age_days`                                 | only recent models                                                          |
| `zero_data_retention`                          | only models with zero-data-retention endpoints                              |
| `limit`, `offset`                              | the page: 1 to 10 models (5 by default), and where it starts                |

Weaker models often send a number or a boolean as text: `"3"` for a number, `"true"` for a boolean. The tool reads either form for every numeric argument and for the two boolean ones, `paid_only` and `zero_data_retention`, and the schema it offers says so. A boolean's text is read in any letter case, so `"True"` and `"FALSE"` work as well as `"true"` and `"false"`. Anything else comes back to the model as an error: text that is not a number, a number the argument does not allow (a fraction where a whole number is needed, a value out of range), a boolean that is not true or false in any letter case, such as `"yes"`, `"1"` or `" true"` with a space. The error names the argument, shows what it sent and says what to send, such as `limit: must be a whole number from 1 to 10; got "many".`

A search by `category` takes another route, because OpenRouter will not combine it with a page or with a list of required parameters. It answers such a request with an error, and its API reference says nothing about either rule. So for a category the tool asks for the category's whole list, keeps the models that support every parameter in `supported_parameters`, and cuts the page itself. The model sends the same arguments as always.

The list is short, between 11 and 20 models in each category when this was written, so the cheapest model of a category may not be the cheapest model in the catalog that could do the job. The description of the argument tells the model as much. If OpenRouter ever offers a second page of a category, the tool cannot fetch it, so it returns none of the list and asks the model to search without the category.

### Which price a search quotes

OpenRouter lists one input price and one output price for each model, and a filter can change them. Ask its catalog for the models that can call tools, and many come back at a lower price than the unfiltered catalog gives them. Often the figure is the price of a flex endpoint, a slower tier that serves a request only when the request asks for it. A cost estimate built on such a figure can come out at half the bill.

So a search uses two lists. The filtered list supplies the models, which any price bound then narrows. The listing prices come from the unfiltered list: the catalog read with no filter at all. Within a run, a model shows the same price in every search, whatever the search asked for. A model that the unfiltered list lacks shows `null` for both prices.

A listing price names no endpoint, and the endpoints of a model may cost more or less than it. The description of `search_models` tells the answering model so. The prices a request can get are those of the endpoints listed with each model.

The price bounds and the price sorts judge the listing price too, which is why the tool applies them itself. A bound includes its value, and a model without a price fails every bound on that price.

The tool reads the unfiltered list once in a run, on the first search, and keeps it. If that read fails, the search fails with the API's message, and the next search tries the read again. The tool never falls back to the prices of a filtered list.

### The endpoints in a result

Each model on a page comes with `endpoints`, every available endpoint that meets the search, however many there are, and `endpoint_count`. Each endpoint holds the `slug`, the `service_tier`, both prices, the `context_length` and any conditional prices. The cheapest comes first: by input price in an input price sort, by output price in an output price sort, and otherwise by the blend.

What an endpoint must meet depends on the argument:

| Argument                                       | What it does to the endpoints                                         |
| ---------------------------------------------- | --------------------------------------------------------------------- |
| `supported_parameters`                         | keeps those that support every one                                    |
| `min_context_length`                           | keeps those with a window at least that large                         |
| the four price bounds                          | keeps those whose own price is within the bound                       |
| `providers`                                    | keeps those of a named provider, in any letter case                   |
| `zero_data_retention`, `min_tool_success_rate` | nothing: OpenRouter filters the models, and endpoints are not checked |

No other argument touches the endpoints.

So a model can match a search and show an empty list. OpenRouter picks the models, and the tool then judges each endpoint. A model may have no single endpoint that passes. Price bounds make this likelier, because they choose models by listing price and endpoints by their own. The reverse happens too: a model whose listing price misses a bound is left out, even if one of its endpoints would pass. Ranking has the same limit. A model with one very cheap endpoint may sit pages down in a list sorted by listing price.

An empty list and a missing one mean different things. `[]` with a count of 0 says the endpoints were read and none matches. `null` with a `null` count says they could not be read, `endpoints_error` says why, and whether one matches is unknown. A failed read marks that model alone; the rest of the page arrives as usual.

The endpoints come from one request for each model on the page, all running together. The tool keeps what it reads until the run ends, so another search or a lookup of the same model asks again only if the first read failed.

### Benchmark scores

The catalog carries scores from Artificial Analysis, and `search_models` can rank by them. Besides `intelligence-high-to-low`, there is a sort for each of nine others: `finance-and-accounting`, `strategy-and-ops`, `legal`, `healthcare-and-medical`, `engineering`, `economics`, `cyber`, `openness` and `multilingual`, each followed by `-high-to-low`. OpenRouter does the ranking. A search sorted this way shows the score it ranked by in every entry, beside the intelligence index, so the model can read the number as well as the order. Only the intelligence index has a floor argument, `min_intelligence_index`.

`get_model` returns every score a model has, including one that has no sort, `decision_index`, and leaves out the ones it lacks. The descriptions of the two tools tell the model how to read the scores: what each measures and that higher is better. A missing score means the model is unscored, which differs from zero. The model is also asked to name Artificial Analysis when it quotes one. Every index runs from 0 to 100 except the multilingual one, which runs from 0 to 1. Each score is the model's best across the configurations Artificial Analysis tested, so two scores of one model may come from different settings.

A ranking by score says nothing about price. Every entry still carries both prices, and the model has to weigh them.

Artificial Analysis has retired its coding and agentic indexes, and the catalog held no score for either when this was written. So `search_models` offers no sort or floor on them, and neither it nor `get_model` returns them. The description of `sort` also tells the model that no index measures coding alone.

### Sorting by price

OpenRouter has an order it calls `pricing-low-to-high`, and it sorts by the average of the input and the output price. A model that charges almost nothing to read and a great deal to write lands far down the list, so the first row is not the cheapest by either price. An eval question that asked for the lowest input price among long-context models with tool calling failed in nearly every run for this reason: the models took the first row, and the model that costs 0.007 USD per million input tokens sat at the bottom of the page.

So the tool does the price sorts itself, and offers six: `input-price-low-to-high`, `output-price-low-to-high` and `blended-price-low-to-high`, each with a `-high-to-low` twin. A blended price weighs the two prices by `input_per_output`, the input tokens for each output token. The default is 3, and the model uses the ratio the user states. Models with no price come last in both directions, and equal prices come in slug order, so a page is the same on every call.

A question about the cheapest model that says nothing about usage has no single answer. The system message tells the model to rank by the blend at the default mix, and to say which mix it assumed. It ranks by one price alone only when one price alone matters, such as input for a long prompt.

To sort by price, or to apply a price bound, the tool reads every match of the other filters from OpenRouter, up to 5,000 models, and keeps them in memory for the rest of the run. The catalog holds a few hundred models today, so that is one request, beside the one for the unfiltered list. A second page, another price sort, another bound or `paid_only` over the same matches costs no further read of the model list; only the endpoints of models not yet read are requested. A bound beside one of OpenRouter's own orders, such as `newest`, keeps that order, and a different order means a new read. Past 5,000 matches the tool answers with an error that asks for narrower filters. A free model has a price of 0 and comes first in a low-to-high order; `paid_only` drops it, along with models whose price OpenRouter does not give. The tool tells the model to send `paid_only` only when the user asks for a paid model, since a free model is a valid answer to a plain "cheapest" question. The other orders, such as `newest` or `context-high-to-low`, stay with OpenRouter, which applies them to one page. In a search by category OpenRouter orders the whole list, and a search with neither a price sort nor a price bound asks for that list again for each page.

A model missing either price comes last in a blended sort. A model that asks for something the tool does not accept is told what to send instead. A request for `pricing-low-to-high` gets the three price sorts that replace it, `paid_only` without a price sort gets the list of price sorts, and `input_per_output` without a blended sort is refused with the two blended sorts to choose from.

Apart from its endpoints, each entry in the answer is compact: the slug and name, the creation date, the context window, the maximum output size, the input and output prices in USD per million tokens, the modalities, whether the model reasons, and its Artificial Analysis intelligence index (or `null` when it has none). A search sorted by another of these indexes adds that score to each entry under the index's own name, such as `legal_index`, or `null`. The description is left out; `get_model` gives it. The answer also carries the total number of matches and the offset of the next page, or `null` on the last one, so the model can ask for more when the first page is not enough.

Every result stays in the conversation and is sent again with each later request, so a large page costs tokens on every round. That is why a page holds 5 models unless the model asks for more, and never more than 10. A popular model can bring dozens of endpoints with it. The run below, recorded when a page could hold 50 models and listed no endpoints, used 11,010 prompt tokens across its two rounds. The two-lookup comparison above, recorded when lookups were smaller, used 2,678.

Here is a real run, recorded before the price sorts, the listing prices and the endpoints in results existed, so its figures come from the filtered list. Its model made a single search and asked for a page of 50. The `pricing-low-to-high` it chose is no longer offered; the free models led the list either way:

```text
$ ask-openrouter --model anthropic/claude-haiku-4.5 --verbose -q "Find me the 3 cheapest models that support tool calling and have at least a 200k context window. Give prices per million tokens."
tool: search_models {"supported_parameters": ["tools"], "min_context_length": 200000, "sort": "pricing-low-to-high", "limit": 50}
The 3 cheapest models that support tool calling with a 200k+ context window are all free:

1. **cohere/north-mini-code:free** - $0/$0 (input/output per million tokens), 256k context
2. **dots-studio/dots-3-note-preview:free** - $0/$0 (input/output per million tokens), 512k context
3. **google/gemma-4-26b-a4b-it:free** - $0/$0 (input/output per million tokens), 262k context

All three are free tier models on OpenRouter. If you need paid models, the cheapest paid option is **inclusionai/ling-3.0-flash** at $0.021/$0.063 (input/output per million tokens) with a 262k context window.
model: anthropic/claude-haiku-4.5
tokens: 11010 prompt, 318 completion, 11328 total
```

## Doing the arithmetic

Models are fluent with words and unreliable with sums. A cost estimate is a sum of products, five million input tokens at one price plus one million output tokens at another, and a slip in it looks as confident as a correct figure. So the tool gives the model a calculator, `calculate`. The system instructions tell it to use the calculator for every cost, and to show the formula and the result in its answer.

The calculator is deliberately small. It accepts decimal numbers (a decimal point needs digits on both sides, so `.5` and `5.` are refused), `+`, `-`, `*`, `/`, parentheses and spaces, and a sign in front of a number or a bracket (`-5 + 2`, `2 - -3`). The usual precedence applies, and operators of equal rank go left to right. Because prices are in dollars per million tokens, the millions of tokens in a workload multiply them directly: `5 * 0.018 + 1 * 0.09` is the cost of five million input and one million output tokens on a model that charges $0.018 and $0.09.

Everything else is refused, and the refusal tells the model why. The tool does not hand the text to `eval`, to a shell or to any other interpreter. It reads the characters itself, one at a time, so a line such as `process.exit(1)` stops at its first letter, with a message that names the letter and its position. These are the cases:

| The model sends                               | The result it gets back                                          |
| --------------------------------------------- | ---------------------------------------------------------------- |
| `5 * 0.018 + 1 * 0.09`                        | the formula, a `=` and the result: `5 * 0.018 + 1 * 0.09 = 0.18` |
| `10 / (5 - 5)`                                | an error: division by zero                                       |
| `2 ** 3`, `1e3`, `7 % 2`, `Math.PI`           | an error naming the first character outside the grammar          |
| `(1 + 2`, `1 +`                               | an error saying what is missing                                  |
| more than 200 characters, or 33 brackets deep | an error naming the limit                                        |

Every step is rounded to twelve significant digits, which clears the noise of binary arithmetic (`0.1 + 0.2` is `0.3`, and `0.1 + 0.2 - 0.3` is `0`, so dividing by it is reported as a division by zero) and leaves the prices in the catalog exact in practice. Results are written in plain decimal, never with an exponent, so the model can paste a formula back. The formula is shown with single spaces around the operators, so you can check it against the `--verbose` line. As with any tool, a failed calculation is not a failed run: the error goes back to the model, which can fix its expression or say it could not compute.

Here is a real run, recorded before lookups listed endpoints. The model looked up both models, then computed both costs, each pair of calls running together:

```text
$ ask-openrouter --model anthropic/claude-haiku-4.5 --verbose -q "What would 5 million input tokens and 1 million output tokens cost on openai/gpt-oss-120b, and on openai/gpt-oss-20b?"
tool: get_model {"slug": "openai/gpt-oss-120b"}
tool: get_model {"slug": "openai/gpt-oss-20b"}
tool: calculate {"expression": "5 * 0.15 + 1 * 0.6"}
tool: calculate {"expression": "5 * 0.018 + 1 * 0.09"}
Now I'll calculate the costs for each model:
Based on current OpenRouter pricing:

**openai/gpt-oss-120b**: $1.35
- Formula: 5 million × $0.15 + 1 million × $0.60 = $1.35

**openai/gpt-oss-20b**: $0.18
- Formula: 5 million × $0.018 + 1 million × $0.09 = $0.18

The 20b model is significantly cheaper—about 7.5× less expensive for this usage pattern. The 120b model costs more because it has much higher per-token pricing ($0.15 input, $0.60 output vs $0.018 input, $0.09 output).
model: anthropic/claude-haiku-4.5
tokens: 10004 prompt, 411 completion, 10415 total
```

The line "Now I'll calculate the costs for each model:" is a remark the instructions ask the model not to make. The tool prints it, as it prints everything the model writes.
