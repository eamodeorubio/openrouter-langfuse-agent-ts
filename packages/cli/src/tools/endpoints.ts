import type { PublicEndpoint } from '@openrouter/sdk/models';
import { callCatalog } from './catalog.js';
import { rankByPrice } from './priceSort.js';
import { perMillionTokens } from './prices.js';
import { shapePricing } from './shape.js';
import { requestOptions, type ToolContext } from './types.js';

/** The most endpoints one lookup lists: enough to show a standard one beside cheaper tiers, and little to send again with every round. */
const MAX_LISTED = 5;

const STANDARD = 'standard';

/** What the caller needs of the endpoints of a model. */
export interface Wanted {
  /** The request parameters an endpoint must support. */
  required: readonly string[];
  /** Input tokens for each output token, to rank by. */
  mix: number;
}

const isEligible = (
  { status, supportedParameters }: PublicEndpoint,
  required: readonly string[],
): boolean =>
  (status ?? 0) === 0 &&
  required.every((name) =>
    (supportedParameters as readonly string[]).includes(name),
  );

/** An endpoint with what ranks it. Its slug is what a request names to be served by it. */
const priced = (endpoint: PublicEndpoint) => ({
  id: endpoint.tag,
  input: perMillionTokens(endpoint.pricing.prompt),
  output: perMillionTokens(endpoint.pricing.completion),
  tier: endpoint.serviceTier ?? STANDARD,
  endpoint,
});

type Ranked = ReturnType<typeof priced>;

const entry = ({ id, tier, input, output, endpoint }: Ranked) => {
  const { overrides } = shapePricing(endpoint.pricing);
  return {
    slug: id,
    service_tier: tier,
    prompt_price: input,
    completion_price: output,
    context_length: endpoint.contextLength,
    ...(overrides && { overrides }),
  };
};

/** The cheapest of the ranked endpoints. When none of them is standard, the cheapest standard one takes the last place. */
const shortlist = (ranked: readonly Ranked[]): Ranked[] => {
  const cheapest = ranked.slice(0, MAX_LISTED);
  const standard = ranked.find(({ tier }) => tier === STANDARD);
  return standard === undefined || cheapest.includes(standard)
    ? cheapest
    : [...cheapest.slice(0, -1), standard];
};

const listed = (
  endpoints: readonly PublicEndpoint[],
  { required, mix }: Wanted,
) => {
  const eligible = endpoints.filter((each) => isEligible(each, required));
  const ranked = rankByPrice(
    eligible.map(priced),
    'blended-price-low-to-high',
    mix,
  );
  return {
    endpoints: shortlist(ranked).map(entry),
    endpoint_count: eligible.length,
  };
};

/**
 * What a lookup says of the endpoints of a model. A read that fails is part of
 * the answer, not a failure of the lookup: what is known of the model still
 * holds.
 */
export const endpointsOf = async (
  context: ToolContext,
  model: { author: string; slug: string },
  wanted: Wanted,
) => {
  const read = await callCatalog(
    () => context.client.endpoints.list(model, requestOptions(context)),
    ({ data }) => listed(data.endpoints, wanted),
  );
  return read.ok
    ? read.value
    : { endpoints: null, endpoint_count: null, endpoints_error: read.message };
};
