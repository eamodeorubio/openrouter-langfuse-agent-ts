import type { PublicEndpoint } from '@openrouter/sdk/models';
import { callCatalog } from './catalog.js';
import { createCatalogCache } from './catalogCache.js';
import type { Priced } from './priceSort.js';
import { perMillionTokens } from './prices.js';
import { shapePricing } from './shape.js';
import { requestOptions, type ToolContext, type ToolResult } from './types.js';

const STANDARD = 'standard';

/**
 * The two parts of a slug `author/name`, which the API takes apart. It expects
 * exactly one slash: the schema of `get_model` guarantees it, and the ids of the
 * model list have it. An id without one would be read as a model that fails.
 */
export const modelPath = (id: string): { author: string; slug: string } => {
  const slash = id.indexOf('/');
  return { author: id.slice(0, slash), slug: id.slice(slash + 1) };
};

export const isAvailable = ({ status }: PublicEndpoint): boolean =>
  (status ?? 0) === 0;

/** An endpoint with what ranks it. Its slug is what a request names to be served by it. */
export const priced = (
  endpoint: PublicEndpoint,
): Priced & { endpoint: PublicEndpoint } => ({
  id: endpoint.tag,
  input: perMillionTokens(endpoint.pricing.prompt),
  output: perMillionTokens(endpoint.pricing.completion),
  endpoint,
});

/** What every listing of an endpoint holds. */
export const endpointEntry = ({
  id,
  input,
  output,
  endpoint,
}: ReturnType<typeof priced>) => {
  const { overrides } = shapePricing(endpoint.pricing);
  return {
    slug: id,
    service_tier: endpoint.serviceTier ?? STANDARD,
    prompt_price: input,
    completion_price: output,
    context_length: endpoint.contextLength,
    ...(overrides && { overrides }),
  };
};

/** The endpoints of a model, read once for the run, whichever tool asks. */
const readEndpoints = (
  context: ToolContext,
  id: string,
): Promise<ToolResult<PublicEndpoint[]>> =>
  (context.catalog ?? createCatalogCache()).read(`endpoints of ${id}`, () =>
    callCatalog(
      () =>
        context.client.endpoints.list(modelPath(id), requestOptions(context)),
      ({ data }) => data.endpoints,
    ),
  );

/**
 * What a result says of the endpoints of a model: those `listed` picks. A read
 * that fails is part of the answer, not a failure of the call: what is known of
 * the model still holds.
 */
export const endpointsOf = async <Entry>(
  context: ToolContext,
  id: string,
  listed: (endpoints: readonly PublicEndpoint[]) => Entry[],
) => {
  const read = await readEndpoints(context, id);
  if (!read.ok) {
    return {
      endpoints: null,
      endpoint_count: null,
      endpoints_error: read.message,
    };
  }
  const endpoints = listed(read.value);
  return { endpoints, endpoint_count: endpoints.length };
};
