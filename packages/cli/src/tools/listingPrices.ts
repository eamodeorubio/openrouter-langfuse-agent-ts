import type { CatalogModel } from './catalogCache.js';
import { allMatches, MAX_MATCHES } from './catalogFetch.js';
import type { Priced } from './priceSort.js';
import { perMillionTokens } from './prices.js';
import type { ToolContext, ToolResult } from './types.js';

const TOO_MANY = `OpenRouter lists more than ${MAX_MATCHES} models, too many to read their prices.`;

/** A model of some search, with the listing price in place of the price of the list it came from. */
export interface Listed extends Priced {
  model: CatalogModel;
}

/** Gives models their listing prices: the ones OpenRouter lists with no filter. A model that list lacks has none. */
export type Pricer = (models: readonly CatalogModel[]) => Listed[];

const pricerOf = (unfiltered: readonly CatalogModel[]): Pricer => {
  const prices = new Map(unfiltered.map(({ id, pricing }) => [id, pricing]));
  return (models) =>
    models.map((model) => {
      const pricing = prices.get(model.id);
      return {
        id: model.id,
        input: perMillionTokens(pricing?.prompt),
        output: perMillionTokens(pricing?.completion),
        model,
      };
    });
};

/** Reads the unfiltered list, once for the run. The list holds text-output models only unless asked for every modality. */
const listingPricer = async (
  context: ToolContext,
): Promise<ToolResult<Pricer>> => {
  const read = await allMatches(context, { outputModalities: 'all' }, TOO_MANY);
  return read.ok ? { ok: true, value: pricerOf(read.value) } : read;
};

/**
 * Runs a read of the catalog beside the read of the listing prices, and gives
 * both to `shape`. Either failure is the result: a price of a filtered list is
 * never given in place of a listing price.
 */
export const atListingPrices = async <Read, Shaped>(
  context: ToolContext,
  reading: Promise<ToolResult<Read>>,
  shape: (value: Read, priced: Pricer) => Shaped,
): Promise<ToolResult<Shaped>> => {
  const [read, pricer] = await Promise.all([reading, listingPricer(context)]);
  if (!read.ok) {
    return read;
  }
  return pricer.ok
    ? { ok: true, value: shape(read.value, pricer.value) }
    : pricer;
};
