import { z } from 'zod';
import { currentBenchmarks, SCORES_LEGEND } from './benchmarks.js';
import { callCatalog } from './catalog.js';
import { endpointsOf, modelPath } from './endpoints.js';
import { everyEndpoint } from './lookupEndpoints.js';
import { isoDate, shapePricing, snakeKeys } from './shape.js';
import { requestOptions, type Tool } from './types.js';

const parameters = z
  .object({
    slug: z
      .string()
      .regex(/^(?!\.+\/)[^/\s]+\/(?!\.+$)[^/\s]+$/)
      .describe(
        'The model slug as `author/name`, with an optional `:variant` suffix, such as `openai/gpt-5` or `openai/gpt-5:free`.',
      ),
  })
  .strict();

export const getModel: Tool<typeof parameters> = {
  name: 'get_model',
  description: `Get the details of one OpenRouter model by its slug. Over a search entry it adds the description, every benchmark score, the supported parameters of the model, and every endpoint with its details: provider, availability, supported parameters, limits, quantization and uptime. Search results already hold prices and matching endpoints. Prices are USD per million tokens. pricing is the listing price of the model, which names no endpoint. endpoints lists every endpoint, available ones first and cheapest first, each with the slug to request it and what it supports; one with available false cannot be relied on. A flex endpoint has lower processing priority. An empty endpoints list means the API lists no endpoint for the model; null means they could not be read, and endpoints_error says why. ${SCORES_LEGEND}`,
  parameters,
  async run({ slug }, context) {
    const { client } = context;
    const reading = callCatalog(
      () => client.models.get(modelPath(slug), requestOptions(context)),
      ({ data: model }) => ({
        id: model.id,
        name: model.name,
        description: model.description,
        created: isoDate(model.created),
        knowledge_cutoff: model.knowledgeCutoff,
        expiration_date: model.expirationDate,
        context_length: model.contextLength,
        max_completion_tokens: model.topProvider.maxCompletionTokens,
        input_modalities: model.architecture.inputModalities,
        output_modalities: model.architecture.outputModalities,
        tokenizer: model.architecture.tokenizer,
        supported_parameters: model.supportedParameters,
        pricing: shapePricing(model.pricing),
        reasoning: snakeKeys(model.reasoning),
        benchmarks: snakeKeys(currentBenchmarks(model.benchmarks)),
      }),
      { notFound: `Model not found: ${slug}` },
    );
    const [model, endpoints] = await Promise.all([
      reading,
      endpointsOf(context, slug, everyEndpoint),
    ]);
    return model.ok
      ? { ok: true, value: { ...model.value, ...endpoints } }
      : model;
  },
};
