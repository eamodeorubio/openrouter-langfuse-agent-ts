import type { PublicEndpoint } from '@openrouter/sdk/models';
import {
  endpointEntry,
  endpointsOf,
  isAvailable,
  priced,
} from './endpoints.js';
import { type PriceBounds, withinBounds } from './priceBounds.js';
import { DEFAULT_MIX, type PriceSort, rankByPrice } from './priceSort.js';
import type { ToolContext } from './types.js';

/** The arguments of a search that an endpoint can be judged by, or ordered by. */
export interface EndpointSearch extends PriceBounds {
  supported_parameters?: string[] | undefined;
  min_context_length?: number | undefined;
  providers?: string[] | undefined;
  sort?: string | undefined;
  input_per_output?: number | undefined;
}

const supportsAll = (
  { supportedParameters }: PublicEndpoint,
  required: readonly string[],
): boolean =>
  required.every((name) =>
    (supportedParameters as readonly string[]).includes(name),
  );

const servedBy = (
  { providerName }: PublicEndpoint,
  providers: readonly string[],
): boolean =>
  providers.some((name) => name.toLowerCase() === providerName.toLowerCase());

/** Whether an available endpoint meets every filter it states enough to be judged by. */
const matches = (
  entry: ReturnType<typeof priced>,
  search: EndpointSearch,
): boolean => {
  const { endpoint } = entry;
  return (
    isAvailable(endpoint) &&
    supportsAll(endpoint, search.supported_parameters ?? []) &&
    endpoint.contextLength >= (search.min_context_length ?? 0) &&
    (search.providers === undefined || servedBy(endpoint, search.providers)) &&
    withinBounds(entry, search)
  );
};

/** Cheapest first, by the price a price sort names, whatever its direction, and by the blend otherwise. */
const cheapestBy = (sort: string | undefined): PriceSort => {
  if (sort?.startsWith('input-price')) {
    return 'input-price-low-to-high';
  }
  return sort?.startsWith('output-price')
    ? 'output-price-low-to-high'
    : 'blended-price-low-to-high';
};

const matching = (
  endpoints: readonly PublicEndpoint[],
  search: EndpointSearch,
) =>
  rankByPrice(
    endpoints.map(priced).filter((entry) => matches(entry, search)),
    cheapestBy(search.sort),
    search.input_per_output ?? DEFAULT_MIX,
  ).map(endpointEntry);

/** The models of a page, each with every endpoint that matches the search. The reads run together. */
export const withEndpoints = <Model extends { id: string }>(
  context: ToolContext,
  models: readonly Model[],
  search: EndpointSearch,
) =>
  Promise.all(
    models.map(async (model) => ({
      ...model,
      ...(await endpointsOf(context, model.id, (endpoints) =>
        matching(endpoints, search),
      )),
    })),
  );
