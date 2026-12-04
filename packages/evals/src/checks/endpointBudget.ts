import { isObject, parseJson } from '../json.js';
import { currentSnapshot } from '../oracle/catalog.js';
import { budgetParams } from '../oracle/queries.js';
import { workloadCost } from '../oracle/workload.js';
import { endpointRecords, pairOf } from './outputs.js';
import type { ToolCall } from './run.js';

/** Whether the call asked for endpoints that support every one of `required`. */
const askedFor = (call: ToolCall, required: readonly string[]): boolean => {
  const args = parseJson(call.arguments);
  const asked = isObject(args) ? args.supported_parameters : undefined;
  return required.every((name) => Array.isArray(asked) && asked.includes(name));
};

/**
 * The models, in lower case, that an endpoint brings within the budget of a
 * `within-budget` query: a model of the snapshot with every required
 * parameter, looked up with those parameters, and listed with an endpoint
 * whose prices fit. The snapshot holds no endpoints, so the tools are trusted
 * for them.
 */
export const withinByEndpoint = (
  calls: readonly ToolCall[],
  params: Record<string, unknown>,
): string[] => {
  const { workload, budget, required } = budgetParams(params);
  const capable = new Set(
    currentSnapshot()
      .models.filter((model) =>
        required.every((name) => model.supportedParameters.includes(name)),
      )
      .map((model) => model.id.toLowerCase()),
  );
  const fits = (result: Record<string, unknown>): boolean =>
    endpointRecords(result)
      .flatMap(pairOf)
      .some(
        ({ promptPrice, completionPrice }) =>
          workloadCost(workload, promptPrice, completionPrice) <= budget,
      );
  return calls
    .filter((call) => !call.failed && askedFor(call, required))
    .map((call) => parseJson(call.output))
    .filter(isObject)
    .filter(fits)
    .map((result) => String(result.id).toLowerCase())
    .filter((id) => capable.has(id));
};
