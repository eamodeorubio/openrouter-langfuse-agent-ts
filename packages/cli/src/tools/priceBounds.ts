import type { Priced } from './priceSort.js';

/** The price bounds `search_models` applies itself, in USD per million tokens, each bound included. */
export interface PriceBounds {
  min_prompt_price?: number | undefined;
  max_prompt_price?: number | undefined;
  min_completion_price?: number | undefined;
  max_completion_price?: number | undefined;
}

export const hasPriceBound = (bounds: PriceBounds): boolean =>
  [
    bounds.min_prompt_price,
    bounds.max_prompt_price,
    bounds.min_completion_price,
    bounds.max_completion_price,
  ].some((bound) => bound !== undefined);

/** A model with no price fails every bound on that price. */
const within = (
  price: number | null,
  min: number | undefined,
  max: number | undefined,
): boolean =>
  (min === undefined || (price !== null && price >= min)) &&
  (max === undefined || (price !== null && price <= max));

export const withinBounds = (
  { input, output }: Priced,
  bounds: PriceBounds,
): boolean =>
  within(input, bounds.min_prompt_price, bounds.max_prompt_price) &&
  within(output, bounds.min_completion_price, bounds.max_completion_price);
