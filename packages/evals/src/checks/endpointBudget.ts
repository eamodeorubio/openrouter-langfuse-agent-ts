import { isObject, parseJson } from '../json.js';
import { currentSnapshot } from '../oracle/catalog.js';
import { budgetParams } from '../oracle/queries.js';
import { isBatch } from '../oracle/snapshot.js';
import { workloadCost } from '../oracle/workload.js';
import { endpointRecords, modelResults, pairOf } from './outputs.js';
import type { ToolCall } from './run.js';

const listsAll = (parameters: unknown, required: readonly string[]): boolean =>
  required.every(
    (name) => Array.isArray(parameters) && parameters.includes(name),
  );

/**
 * Whether an endpoint of a call serves every one of `required`. A lookup
 * says of each endpoint what it supports and whether it is available. An
 * endpoint that does not say what it supports is one the call filtered: a
 * search entry, or a lookup of a saved run.
 */
const serving = (call: ToolCall, required: readonly string[]) => {
  const args = parseJson(call.arguments);
  const asked = isObject(args) ? args.supported_parameters : undefined;
  return (endpoint: Record<string, unknown>): boolean =>
    endpoint.available !== false &&
    listsAll(
      Array.isArray(endpoint.supported_parameters)
        ? endpoint.supported_parameters
        : asked,
      required,
    );
};

/**
 * The models, in lower case, that an endpoint brings within the budget of a
 * `within-budget` query: a model of the snapshot, no batch variant, with
 * every required parameter, listed by a lookup or a search with an endpoint
 * that serves them and whose prices fit. The snapshot holds no endpoints, so
 * the tools are trusted for them.
 */
export const withinByEndpoint = (
  calls: readonly ToolCall[],
  params: Record<string, unknown>,
): string[] => {
  const { workload, budget, required } = budgetParams(params);
  const capable = new Set(
    currentSnapshot()
      .models.filter(
        (model) =>
          !isBatch(model.id) &&
          required.every((name) => model.supportedParameters.includes(name)),
      )
      .map((model) => model.id.toLowerCase()),
  );
  return calls
    .filter((call) => !call.failed)
    .flatMap((call) => {
      const counts = serving(call, required);
      return modelResults(parseJson(call.output)).filter((model) =>
        endpointRecords(model, counts)
          .flatMap(pairOf)
          .some(
            ({ promptPrice, completionPrice }) =>
              workloadCost(workload, promptPrice, completionPrice) <= budget,
          ),
      );
    })
    .map((model) => String(model.id).toLowerCase())
    .filter((id) => capable.has(id));
};
