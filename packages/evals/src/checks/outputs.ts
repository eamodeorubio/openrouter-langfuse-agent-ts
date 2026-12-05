import { isObject, parseJson } from '../json.js';
import type { ToolCall } from './run.js';

/** What the tool outputs of a run say about one model. A price is null when the API gave none. */
export interface ModelRecord {
  contextLength?: number;
  promptPrice?: number | null;
  completionPrice?: number | null;
}

/** An input and an output price, in USD per million tokens, from one place of a tool output. */
export interface PricePair {
  promptPrice: number;
  completionPrice: number;
}

/**
 * What a run may say about one model: its record, and what else the tools
 * returned for it. The pairs hold the record's own, when it has both prices.
 */
export interface ModelFigures {
  record: ModelRecord;
  pairs: PricePair[];
  contexts: number[];
}

type Json = Record<string, unknown>;

const price = (value: unknown): number | null | undefined =>
  value === null ? null : typeof value === 'number' ? value : undefined;

const sameSlug = (id: unknown, slug: string): boolean =>
  typeof id === 'string' && id.toLowerCase() === slug.toLowerCase();

/** A `get_model` result: `pricing.prompt` and `pricing.completion`. */
const fromGetModel = (result: Json): ModelRecord => {
  const pricing = isObject(result.pricing) ? result.pricing : {};
  return record(result.context_length, pricing.prompt, pricing.completion);
};

/** A `search_models` entry: `prompt_price` and `completion_price`. */
const fromSearchEntry = (entry: Json): ModelRecord =>
  record(entry.context_length, entry.prompt_price, entry.completion_price);

const record = (
  context: unknown,
  prompt: unknown,
  completion: unknown,
): ModelRecord => ({
  ...(typeof context === 'number' ? { contextLength: context } : {}),
  ...(price(prompt) !== undefined ? { promptPrice: price(prompt) } : {}),
  ...(price(completion) !== undefined
    ? { completionPrice: price(completion) }
    : {}),
});

/** The `models` of a `search_models` page, or none. */
const searchEntries = (result: Json): unknown[] =>
  // Stryker disable next-line ArrayDeclaration: equivalent because a string in the list is never an object with an id
  Array.isArray(result.models) ? result.models : [];

/** A model of a `search_models` page, with the prices of its entry. */
export interface ListedModel extends ModelRecord {
  id: string;
}

/** The models a `search_models` output lists, in its order, with ids in lower case. */
export const listedModels = (output: string): ListedModel[] => {
  const result = parseJson(output);
  if (!isObject(result)) return [];
  return searchEntries(result).flatMap((entry) =>
    isObject(entry) && typeof entry.id === 'string'
      ? [{ id: entry.id.toLowerCase(), ...fromSearchEntry(entry) }]
      : [],
  );
};

/** What may hold a model in a result: a lookup is one itself, and a search page holds its entries. */
export const modelResults = (result: unknown): Json[] => {
  // Stryker disable next-line ArrayDeclaration: equivalent because a string in the list holds no id and no endpoints
  if (!isObject(result)) return [];
  return [result, ...searchEntries(result)].filter(isObject);
};

/** The ids of the models the successful calls returned: a `get_model` id and the ids of a `search_models` page. */
export const modelIds = (calls: readonly ToolCall[]): string[] =>
  calls.flatMap((call) =>
    modelResults(call.failed ? undefined : parseJson(call.output)).flatMap(
      ({ id }) => (typeof id === 'string' ? [id.toLowerCase()] : []),
    ),
  );

/** A place that holds a model: its search entry or its lookup, with the endpoints listed. */
interface Place {
  record: ModelRecord;
  endpoints: ModelRecord[];
}

/**
 * The `endpoints` of a lookup or of a search entry that `counts` keeps, or
 * none: a failed read and some saved runs hold none.
 */
export const endpointRecords = (
  model: Json,
  counts: (endpoint: Json) => boolean = () => true,
): ModelRecord[] =>
  // Stryker disable next-line ArrayDeclaration: equivalent because a string in the list is never an object
  (Array.isArray(model.endpoints) ? model.endpoints : [])
    .filter(isObject)
    .filter(counts)
    .map(fromSearchEntry);

/** Every place of the successful calls that holds the model, in call order. */
const placesOf = (calls: readonly ToolCall[], slug: string): Place[] =>
  calls.flatMap((call) => {
    const result = call.failed ? undefined : parseJson(call.output);
    if (!isObject(result)) return [];
    if (sameSlug(result.id, slug)) {
      return [
        { record: fromGetModel(result), endpoints: endpointRecords(result) },
      ];
    }
    const entry = searchEntries(result).find(
      (candidate) => isObject(candidate) && sameSlug(candidate.id, slug),
    );
    return isObject(entry)
      ? [{ record: fromSearchEntry(entry), endpoints: endpointRecords(entry) }]
      : [];
  });

/**
 * What the first successful call that holds the model says about it. The
 * tools are trusted: the figures a run must report are the ones they returned.
 */
export const modelRecord = (
  calls: readonly ToolCall[],
  slug: string,
): ModelRecord | undefined => placesOf(calls, slug)[0]?.record;

export const pairOf = ({
  promptPrice,
  completionPrice,
}: ModelRecord): PricePair[] =>
  typeof promptPrice === 'number' && typeof completionPrice === 'number'
    ? [{ promptPrice, completionPrice }]
    : [];

/**
 * The record of a model, with every price pair and context window a run may
 * state for it. Once a result lists endpoints, each place and each endpoint
 * counts. A run without endpoints is judged by its record alone.
 */
export const modelFigures = (
  calls: readonly ToolCall[],
  slug: string,
): ModelFigures | undefined => {
  const places = placesOf(calls, slug);
  const [first] = places;
  if (!first) return undefined;
  const endpoints = places.flatMap((place) => place.endpoints);
  const records =
    endpoints.length === 0
      ? [first.record]
      : [...places.map((place) => place.record), ...endpoints];
  return {
    record: first.record,
    pairs: records.flatMap(pairOf),
    contexts: records.flatMap(({ contextLength }) =>
      // Stryker disable next-line ConditionalExpression,ArrayDeclaration: equivalent because no figure of an answer matches an absent context window
      contextLength === undefined ? [] : [contextLength],
    ),
  };
};
