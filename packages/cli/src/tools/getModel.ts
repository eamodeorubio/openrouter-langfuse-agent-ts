import { z } from 'zod';
import { currentBenchmarks, SCORES_LEGEND } from './benchmarks.js';
import { callCatalog } from './catalog.js';
import { endpointsOf } from './endpoints.js';
import {
  inputPerOutput,
  NUMERIC_NOTE,
  optional,
  words,
} from './lenientArgs.js';
import { DEFAULT_MIX } from './priceSort.js';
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
    supported_parameters: optional(
      words,
      'Request parameters the endpoints must support, such as `tools`, `reasoning`, `response_format`. An endpoint that lacks one is neither listed nor counted. Default: none required.',
    ),
    input_per_output: optional(
      inputPerOutput,
      `Input tokens for each output token, above 0, default ${DEFAULT_MIX}, to rank the endpoints by price. Use the ratio the user states. ${NUMERIC_NOTE}`,
    ),
  })
  .strict();

export const getModel: Tool<typeof parameters> = {
  name: 'get_model',
  description: `Get the details of one OpenRouter model by its slug: description, context length, modalities, supported parameters, prices in USD per million tokens, reasoning support, benchmark scores and endpoints. pricing is the listing price of the model, which names no endpoint. endpoints lists the cheapest eligible endpoints, at most five and a standard one whenever one is eligible, each with the slug to request it, its service tier, prices and context window; endpoint_count counts all the eligible ones. An eligible endpoint is available and supports every one of supported_parameters. A flex endpoint has lower processing priority. ${SCORES_LEGEND}`,
  parameters,
  async run({ slug, supported_parameters, input_per_output }, context) {
    const { client } = context;
    // The schema guarantees exactly one slash, with text on both sides.
    const slash = slug.indexOf('/');
    const author = slug.slice(0, slash);
    const name = slug.slice(slash + 1);
    const reading = callCatalog(
      () => client.models.get({ author, slug: name }, requestOptions(context)),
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
      endpointsOf(
        context,
        { author, slug: name },
        {
          required: supported_parameters ?? [],
          mix: input_per_output ?? DEFAULT_MIX,
        },
      ),
    ]);
    return model.ok
      ? { ok: true, value: { ...model.value, ...endpoints } }
      : model;
  },
};
