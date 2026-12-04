# Design

## Context

`search_models` copies the price of whatever list it asked for. OpenRouter lists one price per model, and some filters change it. Measured on 2026-12-04, without a key:

| Filter | Prices that differ from the unfiltered list |
| --- | --- |
| `supported_parameters` | many (53 of 380 for `tools`), and price bounds beside it judge the changed price |
| `category` | a few |
| author, text, context, modality, architecture, age, sorts alone | none beyond two models whose price also varied between unfiltered requests |

For most changed models the new price equals that of a flex endpoint. OpenRouter documents no rule for the choice. `get_model` agreed with the unfiltered list wherever checked.

## Goals / Non-Goals

**Goals:**

- One price per model across every search of a run, equal in meaning to the price of `get_model`.

**Non-Goals:**

- Prices by endpoint. The change `fix-endpoint-prices` covers them.
- Membership of filtered lists. The API still decides it.

## Decisions

**Take prices from the unfiltered list for every search.** The alternative is to replace prices only under the filters seen to shift them. The behavior is undocumented, so that list of filters could grow without notice. One rule for all costs one request a run.

**Ask for `output_modalities=all`.** The default list holds text-output models only, and a search for image output needs prices too. The list held 745 models, within one page of 1000. Asked at the same address form as the default list, it priced all 470 models of that list the same.

**Keep `supported_parameters` on the API.** Filtering it here would save the second list, but gives another set: 31 more models for `tools`, routers and `~…-latest` aliases among them.

**Apply price bounds in the tool.** Beside `supported_parameters` the API judges bounds against the shifted price. A bounded search therefore reads every match, as a price sort does, and pages them here. The cache key gains the API sort.

**Reuse the run's catalog cache** for the unfiltered list, so that calls of one round share one read.

## Risks / Trade-offs

- [The listing price is not what a given request pays] → The description says so. The next change lists endpoints.
- [A model's cheapest endpoint may rank low] → Accepted: ranking by endpoint would need one request per model.
- [A second request can fail] → The search fails with the API's message. A wrong price is worse than none.
- [Two unfiltered requests may differ for a few models] → OpenRouter caches each address on its own (`max-age=120`, served stale up to an hour), so a price that just changed can show old at one address and new at another. One unfiltered list a run keeps searches consistent. `get_model` asks another address and may differ for those.
