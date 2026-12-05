import type { PublicEndpoint } from '@openrouter/sdk/models';
import { endpointEntry, isAvailable, priced } from './endpoints.js';
import { DEFAULT_MIX, rankByPrice } from './priceSort.js';

/** What a lookup shows of an endpoint: what a search shows, and what the endpoint offers. */
const fullEntry = (ranked: ReturnType<typeof priced>) => {
  const { endpoint } = ranked;
  return {
    ...endpointEntry(ranked),
    provider_name: endpoint.providerName,
    available: isAvailable(endpoint),
    supported_parameters: endpoint.supportedParameters,
    max_completion_tokens: endpoint.maxCompletionTokens,
    max_prompt_tokens: endpoint.maxPromptTokens,
    quantization: endpoint.quantization,
    uptime_last_1d: endpoint.uptimeLast1d,
  };
};

/** Every endpoint of a model: the available ones first, and each group cheapest first by the default blend. */
export const everyEndpoint = (endpoints: readonly PublicEndpoint[]) => {
  const ranked = rankByPrice(
    endpoints.map(priced),
    'blended-price-low-to-high',
    DEFAULT_MIX,
  );
  return [
    ...ranked.filter(({ endpoint }) => isAvailable(endpoint)),
    ...ranked.filter(({ endpoint }) => !isAvailable(endpoint)),
  ].map(fullEntry);
};
