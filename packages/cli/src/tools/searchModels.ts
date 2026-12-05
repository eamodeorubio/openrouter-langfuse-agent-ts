import { z } from 'zod';
import { INDEX_SORTS, INDEX_SORTS_LEGEND, rankedScore } from './benchmarks.js';
import { callCatalog } from './catalog.js';
import { allMatches, type CatalogQuery, categoryList } from './catalogFetch.js';
import {
  FLAG_NOTE,
  flag,
  inputPerOutput,
  NUMERIC_NOTE,
  numeric,
  optional,
  words,
} from './lenientArgs.js';
import { atListingPrices, type Listed } from './listingPrices.js';
import { hasPriceBound, withinBounds } from './priceBounds.js';
import {
  DEFAULT_MIX,
  isPaid,
  isPriceSort,
  PRICE_SORTS,
  rankByPrice,
} from './priceSort.js';
import { withEndpoints } from './searchEndpoints.js';
import { isoDate } from './shape.js';
import { requestOptions, type Tool, type ToolContext } from './types.js';

const MAX_LIMIT = 10;
const DEFAULT_LIMIT = 5;

// The values of the API's `category` filter, as its reference lists it.
const CATEGORIES = [
  'programming',
  'roleplay',
  'marketing',
  'marketing/seo',
  'technology',
  'science',
  'translation',
  'legal',
  'finance',
  'health',
  'trivia',
  'academia',
] as const;

// The orders the API applies. Its `pricing-*` orders are left out on purpose:
// they sort by the average of both prices, so the first row is the cheapest
// by neither. The price sorts below replace them.
const API_SORTS = [
  'most-popular',
  'newest',
  'top-weekly',
  'context-high-to-low',
  'throughput-high-to-low',
  'latency-low-to-high',
  ...INDEX_SORTS,
  'design-arena-elo-high-to-low',
] as const;

type ApiSort = (typeof API_SORTS)[number];

export const SORTS = [...API_SORTS, ...PRICE_SORTS] as const;

const quoted = (values: readonly string[]): string =>
  values.map((value) => `"${value}"`).join(', ');

const PRICE_SORT_LIST = quoted(PRICE_SORTS);
const BLENDED_SORTS = PRICE_SORTS.filter((sort) => sort.startsWith('blended'));

const whole = Number.isInteger;
const price = numeric(
  'a price in USD per million tokens, 0 or more',
  (n) => n >= 0,
);
const score = numeric('a score, 0 or more', (n) => n >= 0);

/** Like `optional`, with the value used when the argument is absent. */
const optionalWith = <T extends z.ZodType>(
  schema: T,
  fallback: z.infer<T>,
  description: string,
) =>
  schema
    .nullish()
    .transform((value): z.infer<T> => value ?? fallback)
    .describe(description);

/** The error for a sort that is not offered. It points a model that asks for a removed `pricing-*` order to the ones that replace it. */
const unknownSort = (value: unknown): string => {
  const shown = String(value);
  const replacement = shown.startsWith('pricing-')
    ? ' For the lowest input price use "input-price-low-to-high", for the lowest output price "output-price-low-to-high", for a mix of both "blended-price-low-to-high"; "-high-to-low" reverses each.'
    : '';
  return `"${shown}" is not offered.${replacement} The values are: ${quoted(SORTS)}.`;
};

/** The one rule on `paid_only`, which both the `sort` and the `paid_only` descriptions state, so that they cannot drift. */
const PAID_ONLY_ADVICE =
  'Use paid_only only when the user asks for a paid model; when the question does not ask for one, a free model is a valid answer, so leave it out.';

const SORT_DESCRIPTION = [
  'How to order the results. Models are ordered by their listing price in a price sort. The endpoints of each model come cheapest first: by input price in an input-price sort, by output price in an output-price sort, and by the blend in a blended sort or any other.',
  'Orders the API applies: most-popular, top-weekly, newest (creation date), context-high-to-low, throughput-high-to-low, latency-low-to-high, design-arena-elo-high-to-low. Models without a score come last.',
  INDEX_SORTS_LEGEND,
  'Orders this tool applies over every match: input-price-low-to-high and input-price-high-to-low (by input price), output-price-low-to-high and output-price-high-to-low (by output price), blended-price-low-to-high and blended-price-high-to-low (input and output weighted by input_per_output). Prices are USD per million tokens. A free model has price 0 and comes first in a low-to-high order. A model with no price comes last. Equal prices come in id order.',
  `For the cheapest model by one price the user names, sort by it and set limit to 1. ${PAID_ONLY_ADVICE} When the user states no usage, use blended-price-low-to-high or blended-price-high-to-low; the default mix is ${DEFAULT_MIX}.`,
].join(' ');

/** What an argument does to the endpoints of each model: said in the same words by every argument that does it. */
const FILTERS_ENDPOINTS =
  'Filters the models, and also the endpoints of each, so a model may show an empty endpoints list.';
const BOUNDS_ENDPOINTS =
  'Chooses models by listing price, and the endpoints of each by their own price, so a model may show an empty endpoints list.';
const MODELS_ONLY =
  'Filters the models only: the endpoints listed are not checked for it.';

const parameters = z
  .object({
    query: optional(
      z.string().min(1),
      'Free text matched against model names and slugs.',
    ),
    category: optional(
      z.enum(CATEGORIES),
      'The use case the models are used for. The API answers with a short list it picks for that use, so the cheapest or best model of that list may not be the cheapest or best of the catalog.',
    ),
    sort: optional(
      z.enum(SORTS, { error: (issue) => unknownSort(issue.input) }),
      SORT_DESCRIPTION,
    ),
    input_per_output: optional(
      inputPerOutput,
      `Input tokens for each output token, above 0, default ${DEFAULT_MIX}. Only for ${BLENDED_SORTS.join(' and ')}; with any other sort the call fails. Weighs the listing price that orders the models, and the blend that orders the endpoints of each. Use the ratio the user states. ${NUMERIC_NOTE}`,
    ),
    paid_only: optional(
      flag,
      `${FLAG_NOTE} true: drop free models (input and output price both 0) and models with no price; it needs a price sort (input-, output- or blended-price-*), and without one the call fails. total counts the models that remain. false or absent: keep them all. ${PAID_ONLY_ADVICE}`,
    ),
    input_modalities: optional(
      words,
      'Input kinds the model must accept, such as `image`, `audio`, `file`, `text`.',
    ),
    output_modalities: optional(
      words,
      'Output kinds the model must produce. Only `text` models are listed unless you ask for others.',
    ),
    supported_parameters: optional(
      words,
      `Request parameters the model must support, such as \`tools\`, \`reasoning\`, \`response_format\`. ${FILTERS_ENDPOINTS}`,
    ),
    min_context_length: optional(
      numeric('a whole number of tokens, 1 or more', (n) => whole(n) && n >= 1),
      `Smallest context window, in tokens, 1 or more. ${FILTERS_ENDPOINTS} ${NUMERIC_NOTE}`,
    ),
    min_prompt_price: optional(
      price,
      `Keep models whose input price is at least this many USD per million tokens, the input price, bound included. A free model has price 0, so a minimum of 0 keeps it. A model with no price fails it. Applies before any sort. ${BOUNDS_ENDPOINTS} ${NUMERIC_NOTE}`,
    ),
    max_prompt_price: optional(
      price,
      `Keep models whose input price is at most this many USD per million tokens, the input price, bound included. A free model has price 0, so it passes any maximum. A model with no price fails it. Applies before any sort. ${BOUNDS_ENDPOINTS} ${NUMERIC_NOTE}`,
    ),
    min_completion_price: optional(
      price,
      `Keep models whose output price is at least this many USD per million tokens, the output price, bound included. A free model has price 0, so a minimum of 0 keeps it. A model with no price fails it. Applies before any sort. ${BOUNDS_ENDPOINTS} ${NUMERIC_NOTE}`,
    ),
    max_completion_price: optional(
      price,
      `Keep models whose output price is at most this many USD per million tokens, the output price, bound included. A free model has price 0, so it passes any maximum. A model with no price fails it. Applies before any sort. ${BOUNDS_ENDPOINTS} ${NUMERIC_NOTE}`,
    ),
    architecture: optional(
      z.string().min(1),
      'Model family, such as `GPT`, `Claude`, `Gemini`, `Llama`.',
    ),
    authors: optional(words, 'Author slugs, such as `openai` or `anthropic`.'),
    providers: optional(
      words,
      `Names of hosting providers. ${FILTERS_ENDPOINTS}`,
    ),
    min_intelligence_index: optional(
      score,
      `Lowest Artificial Analysis intelligence index. ${NUMERIC_NOTE}`,
    ),
    min_tool_success_rate: optional(
      numeric('a rate from 0 to 1', (n) => n >= 0 && n <= 1),
      `Lowest tool-calling success rate, from 0 to 1. ${MODELS_ONLY} ${NUMERIC_NOTE}`,
    ),
    max_age_days: optional(
      numeric('a whole number of days, 0 or more', (n) => whole(n) && n >= 0),
      `Only models released within this many days, 0 or more. ${NUMERIC_NOTE}`,
    ),
    zero_data_retention: optional(
      flag,
      `${FLAG_NOTE} true: only models with zero-data-retention endpoints. false or absent: no filter. ${MODELS_ONLY}`,
    ),
    limit: optionalWith(
      numeric(
        `a whole number from 1 to ${MAX_LIMIT}`,
        (n) => whole(n) && n >= 1 && n <= MAX_LIMIT,
      ),
      DEFAULT_LIMIT,
      `Models per page, 1 to ${MAX_LIMIT}. The default is ${DEFAULT_LIMIT}. ${NUMERIC_NOTE}`,
    ),
    offset: optionalWith(
      numeric('a whole number, 0 or more', (n) => whole(n) && n >= 0),
      0,
      `Models to skip. The default is 0. Use \`next_offset\` from the previous result to continue. ${NUMERIC_NOTE}`,
    ),
  })
  .strict()
  .refine((args) => args.paid_only !== true || isPriceSort(args.sort), {
    path: ['paid_only'],
    message: `needs a price sort. Set sort to one of ${PRICE_SORT_LIST}.`,
  })
  .refine(
    (args) =>
      args.input_per_output === undefined ||
      (BLENDED_SORTS as readonly (string | undefined)[]).includes(args.sort),
    {
      path: ['input_per_output'],
      message: `applies to a blended sort only. Set sort to ${BLENDED_SORTS.map((sort) => `"${sort}"`).join(' or ')}, or leave input_per_output out.`,
    },
  );

type Args = z.infer<typeof parameters>;

const joined = (values: string[] | undefined): string | undefined =>
  values?.join(',');

/** The filters the API applies, under its own names. Lists become comma-separated text. The price bounds stay here: beside some filters the API judges them against a price other than the listing price. */
const toFilters = (args: Args): CatalogQuery => ({
  q: args.query,
  category: args.category,
  inputModalities: joined(args.input_modalities),
  outputModalities: joined(args.output_modalities),
  supportedParameters: joined(args.supported_parameters),
  context: args.min_context_length,
  arch: args.architecture,
  modelAuthors: joined(args.authors),
  providers: joined(args.providers),
  minIntelligenceIndex: args.min_intelligence_index,
  minToolSuccessRate: args.min_tool_success_rate,
  maxAgeDays: args.max_age_days,
  // The API knows only `true`; false means no filter.
  zdr: args.zero_data_retention ? 'true' : undefined,
});

/**
 * Where the next page starts, or null on the last page. It always moves past
 * `offset`. Exported so a property test can state that invariant directly.
 */
export const nextOffset = (
  offset: number,
  count: number,
  hasNext: boolean,
): number | null => (hasNext && count > 0 ? offset + count : null);

interface Page {
  models: Listed[];
  total: number;
  hasNext: boolean;
}

/** One page of the catalog as the model reads it: compact entries, prices per million tokens, no descriptions. */
const shapePage = (
  { offset, sort }: Args,
  { models, total, hasNext }: Page,
) => ({
  total,
  offset,
  next_offset: nextOffset(offset, models.length, hasNext),
  models: models.map(({ model, input, output }) => ({
    id: model.id,
    name: model.name,
    context_length: model.contextLength,
    max_completion_tokens: model.topProvider.maxCompletionTokens ?? null,
    prompt_price: input,
    completion_price: output,
    input_modalities: model.architecture.inputModalities,
    output_modalities: model.architecture.outputModalities,
    supports_reasoning: model.reasoning !== undefined,
    intelligence_index:
      model.benchmarks?.artificialAnalysis?.intelligenceIndex ?? null,
    ...rankedScore(sort, model.benchmarks?.artificialAnalysis),
    created: isoDate(model.created),
  })),
});

/** The page the arguments ask for, cut here from every match. */
const localPage = (args: Args, matches: Listed[]) => {
  const models = matches.slice(args.offset, args.offset + args.limit);
  return shapePage(args, {
    models,
    total: matches.length,
    hasNext: args.offset + models.length < matches.length,
  });
};

/** One page of a category in an order of the API, which sorts the whole list it gives. */
const categorySearch = (
  args: Args,
  sort: ApiSort | undefined,
  context: ToolContext,
) =>
  atListingPrices(
    context,
    categoryList(context, { ...toFilters(args), sort }),
    (models, priced) => localPage(args, priced(models)),
  );

/** The models a call keeps: within its bounds and, for a price sort, ranked, without the free ones for `paid_only`. */
const selected = (args: Args, listed: Listed[]): Listed[] => {
  const bounded = listed.filter((entry) => withinBounds(entry, args));
  if (!isPriceSort(args.sort)) {
    return bounded;
  }
  return rankByPrice(
    args.paid_only === true ? bounded.filter(isPaid) : bounded,
    args.sort,
    args.input_per_output ?? DEFAULT_MIX,
  );
};

/**
 * One page of every match, bounded and paged here, and ordered here for a price
 * sort: the API has no order by one price, and its bounds do not always judge
 * the listing price.
 */
const everyMatch = (
  args: Args,
  sort: ApiSort | undefined,
  context: ToolContext,
) =>
  atListingPrices(
    context,
    allMatches(context, { ...toFilters(args), sort }),
    (models, priced) => localPage(args, selected(args, priced(models))),
  );

/** One page as the API cuts and orders it. */
const apiPage = (args: Args, sort: ApiSort | undefined, context: ToolContext) =>
  atListingPrices(
    context,
    callCatalog(
      () =>
        context.client.models.list(
          {
            ...toFilters(args),
            sort,
            offset: args.offset,
            limit: args.limit,
          },
          requestOptions(context),
        ),
      ({ result }) => result,
    ),
    ({ data, totalCount, links }, priced) =>
      shapePage(args, {
        models: priced(data),
        total: totalCount,
        hasNext: links.next !== null,
      }),
  );

/** One page of models, by the route its arguments need. */
const pageOfModels = (args: Args, context: ToolContext) => {
  const sort = isPriceSort(args.sort) ? undefined : args.sort;
  if (isPriceSort(args.sort) || hasPriceBound(args)) {
    return everyMatch(args, sort, context);
  }
  if (args.category !== undefined) {
    return categorySearch(args, sort, context);
  }
  return apiPage(args, sort, context);
};

export const searchModels: Tool<typeof parameters> = {
  name: 'search_models',
  description:
    'Search the OpenRouter catalog with filters and a sort order. Returns one page of models: id, context length, prices in USD per million tokens, modalities, reasoning support, the intelligence index with the score of an index sort beside it, and the endpoints of each model that match the search: every available one, with the slug to request it, its service tier, prices and context window. prompt_price and completion_price of a model are its listing price: what OpenRouter lists for the model with no filter, whatever the filters of the search. It names no endpoint, endpoints of the model may cost more or less, and price sorts and bounds use it. The prices of an endpoint are the ones a request to it can get. A flex endpoint has lower processing priority. endpoints [] with endpoint_count 0: the endpoints were read and none matches, though the model matched the search as a model. endpoints null with endpoint_count null: they could not be read, endpoints_error says why, and whether one matches is unknown. zero_data_retention and min_tool_success_rate are not checked for each endpoint. Price sorts, price bounds and paid_only are applied by this tool over every match, so the first row of a price sort is the cheapest by that listing price.',
  parameters,
  async run(args, context) {
    const page = await pageOfModels(args, context);
    if (!page.ok) {
      return page;
    }
    const models = await withEndpoints(context, page.value.models, args);
    return { ok: true, value: { ...page.value, models } };
  },
};
