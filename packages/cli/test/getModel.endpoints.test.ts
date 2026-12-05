import fc from 'fast-check';
import nock from 'nock';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { createClient } from '../src/client.js';
import { INSTRUCTIONS } from '../src/instructions.js';
import { callTool, functionTools, TOOLS } from '../src/tools/registry.js';
import { apiEndpoint as endpoint, endpointsReply } from './endpointFixtures.js';
import { recordedModel } from './fixtures.js';

vi.mock('node:timers/promises', () => ({ setTimeout: async () => undefined }));

const HOST = 'https://openrouter.ai';
const client = createClient('sk-test-key');
const serveModel = () =>
  nock(HOST).get('/api/v1/model/a/b').reply(200, recordedModel);

const serveEndpoints = (endpoints: object[]) =>
  nock(HOST)
    .get('/api/v1/models/a/b/endpoints')
    .reply(200, endpointsReply(endpoints));

const call = (args: object = {}) =>
  callTool(TOOLS, 'get_model', JSON.stringify({ slug: 'a/b', ...args }), {
    client,
    timeoutMs: 60_000,
  });

interface Entry {
  slug: string;
  service_tier: string;
  prompt_price: number | null;
  completion_price: number | null;
  available: boolean;
}

const resultOf = async (endpoints: object[]) => {
  serveModel();
  serveEndpoints(endpoints);
  const result = await call();
  if (!result.ok) throw new Error(result.message);
  return JSON.parse(JSON.stringify(result.value)) as {
    endpoints: Entry[];
    endpoint_count: number;
    [field: string]: unknown;
  };
};

const slugs = async (endpoints: object[]) =>
  (await resultOf(endpoints)).endpoints.map((entry) => entry.slug);

beforeAll(() => nock.disableNetConnect());
afterEach(() => nock.cleanAll());

describe('get_model endpoint entries', () => {
  it('holds what a search shows of an endpoint and what the endpoint offers, and nothing else', async () => {
    const { endpoints } = await resultOf([
      {
        ...endpoint('openai/flex', {
          tier: 'flex',
          input: 0.5,
          output: 2.5,
          context: 400000,
          provider: 'OpenAI',
          parameters: ['tools', 'seed'],
        }),
        max_completion_tokens: 1000,
        max_prompt_tokens: null,
        quantization: 'fp8',
        uptime_last_1d: 99.5,
      },
    ]);
    expect(endpoints).toStrictEqual([
      {
        slug: 'openai/flex',
        service_tier: 'flex',
        prompt_price: 0.5,
        completion_price: 2.5,
        context_length: 400000,
        provider_name: 'OpenAI',
        available: true,
        supported_parameters: ['tools', 'seed'],
        max_completion_tokens: 1000,
        max_prompt_tokens: null,
        quantization: 'fp8',
        uptime_last_1d: 99.5,
      },
    ]);
  });

  it('calls an endpoint with no service tier standard', async () => {
    const { endpoints } = await resultOf([endpoint('openai')]);
    expect(endpoints[0]?.service_tier).toBe('standard');
  });

  it('holds the overrides of an endpoint that has them, shaped as in pricing', async () => {
    const { endpoints } = await resultOf([
      {
        ...endpoint('openai'),
        pricing: {
          prompt: '0.000001',
          completion: '0.000002',
          request: '0.01',
          overrides: [
            { min_prompt_tokens: 200000, prompt: '0.000002', audio: '1' },
          ],
        },
      },
    ]);
    expect(endpoints[0]).toHaveProperty('overrides', [
      { min_prompt_tokens: 200000, prompt: 2 },
    ]);
  });

  it('keeps the fields of the model beside the endpoints', async () => {
    const result = await resultOf([endpoint('openai')]);
    expect(result).toMatchObject({
      id: 'openai/gpt-oss-20b',
      pricing: { prompt: 0.018, completion: 0.09 },
    });
    expect(result).not.toHaveProperty('endpoints_error');
  });
});

describe('get_model lists every endpoint', () => {
  it('lists them all with no cap, cheapest first, and counts them', async () => {
    const eight = [8, 3, 1, 7, 2, 6, 4, 5].map((price) =>
      endpoint(`p/${price}`, { input: price, output: price }),
    );
    const result = await resultOf(eight);
    expect(result.endpoints.map((entry) => entry.slug)).toEqual(
      [1, 2, 3, 4, 5, 6, 7, 8].map((price) => `p/${price}`),
    );
    expect(result.endpoint_count).toBe(8);
  });

  it.each([-1, -2, -3, -5, -10])(
    'puts an endpoint of status %s last and marks it unavailable',
    async (status) => {
      const result = await resultOf([
        endpoint('down', { status, input: 0.1 }),
        endpoint('up'),
      ]);
      expect(
        result.endpoints.map((entry) => [entry.slug, entry.available]),
      ).toEqual([
        ['up', true],
        ['down', false],
      ]);
      expect(result.endpoint_count).toBe(2);
    },
  );

  it('takes an endpoint with no status as available', async () => {
    const { status: _, ...silent } = endpoint('silent');
    const { endpoints } = await resultOf([silent]);
    expect(endpoints[0]?.available).toBe(true);
  });

  it('ranks by the blend at three input tokens to one output token', async () => {
    expect(
      await slugs([
        endpoint('p', { input: 1, output: 5 }),
        endpoint('q', { input: 2, output: 1 }),
      ]),
    ).toEqual(['q', 'p']);
  });

  it('breaks ties by slug and puts an endpoint with no price last', async () => {
    expect(
      await slugs([
        endpoint('c'),
        endpoint('a', { input: null }),
        endpoint('b'),
      ]),
    ).toEqual(['b', 'c', 'a']);
  });

  it('lists nothing for a model with no endpoint, such as a router', async () => {
    expect(await resultOf([])).toMatchObject({
      endpoints: [],
      endpoint_count: 0,
    });
  });

  it('lists every endpoint once, available ones first and each group in ascending blended price', async () => {
    const one = fc.record({
      input: fc.option(fc.integer({ min: 0, max: 9 }), { nil: null }),
      output: fc.integer({ min: 0, max: 9 }),
      status: fc.constantFrom(0, 0, -2),
    });
    await fc.assert(
      fc.asyncProperty(fc.array(one, { maxLength: 14 }), async (given) => {
        nock.cleanAll();
        const result = await resultOf(
          given.map((each, i) => endpoint(`e/${i}`, each)),
        );
        const listed = result.endpoints;
        expect(listed.map((e) => e.slug).sort()).toEqual(
          given.map((_, i) => `e/${i}`).sort(),
        );
        expect(result.endpoint_count).toBe(given.length);
        const keys = listed.map((e) => [
          e.available ? 0 : 1,
          e.prompt_price === null || e.completion_price === null
            ? Number.MAX_SAFE_INTEGER
            : 3 * e.prompt_price + e.completion_price,
        ]);
        expect(keys).toEqual(
          [...keys].sort(
            (a, b) =>
              (a[0] as number) - (b[0] as number) ||
              (a[1] as number) - (b[1] as number),
          ),
        );
      }),
      { numRuns: 60 },
    );
  });
});

describe('get_model when the endpoints cannot be read', () => {
  it('gives the model, null endpoints and the message of the API', async () => {
    serveModel();
    const failing = nock(HOST)
      .get('/api/v1/models/a/b/endpoints')
      .times(5)
      .reply(503, { error: { code: 503, message: 'busy' } });
    const result = await call();
    expect(failing.isDone()).toBe(true);
    expect(result).toMatchObject({
      ok: true,
      value: {
        pricing: { prompt: 0.018 },
        endpoints: null,
        endpoint_count: null,
        endpoints_error: expect.stringMatching(/^API error 503: busy/),
      },
    });
  });

  it('degrades the same way for a reply it cannot read', async () => {
    serveModel();
    nock(HOST).get('/api/v1/models/a/b/endpoints').reply(200, { data: {} });
    expect(await call()).toMatchObject({
      ok: true,
      value: {
        endpoints: null,
        endpoints_error: expect.stringContaining('could not read'),
      },
    });
  });

  it('says only that the model is unknown when the model answers 404', async () => {
    nock(HOST)
      .get('/api/v1/model/a/b')
      .reply(404, { error: { code: 404, message: 'gone' } });
    nock(HOST)
      .get('/api/v1/models/a/b/endpoints')
      .reply(404, { error: { code: 404, message: 'gone too' } });
    expect(await call()).toEqual({
      ok: false,
      message: 'Model not found: a/b',
    });
  });
});

describe('get_model arguments', () => {
  it.each([
    [{ supported_parameters: ['tools'] }, 'supported_parameters'],
    [{ supported_parameters: null }, 'supported_parameters'],
    [{ input_per_output: 3 }, 'input_per_output'],
    [{ endpoints: true }, 'endpoints'],
  ])('refuses %j without a request and names it', async (args, name) => {
    expect(await call(args)).toMatchObject({
      ok: false,
      message: expect.stringMatching(
        new RegExp(`^Invalid arguments\\..*${name}`),
      ),
    });
  });
});

const offered = functionTools(TOOLS) as unknown as {
  function: {
    name: string;
    description: string;
    parameters: {
      required?: string[];
      properties: Record<string, { description?: string }>;
    };
  };
}[];
const toolNamed = (name: string) =>
  offered.find((tool) => tool.function.name === name)?.function;

const said = (name: string) => toolNamed(name)?.description ?? '';
const argument = (name: string) =>
  toolNamed('search_models')?.parameters.properties[name]?.description ?? '';

describe('the descriptions of the tools', () => {
  it.each([
    'each with the slug to request it and what it supports',
    'pricing is the listing price of the model, which names no endpoint.',
    'one with available false cannot be relied on',
    'A flex endpoint has lower processing priority.',
    'An empty endpoints list means the API lists no endpoint for the model; null means they could not be read',
    'Over a search entry it adds the description, every benchmark score, the supported parameters of the model, and every endpoint with its details',
    'Search results already hold prices and matching endpoints.',
  ])('get_model says: %s', (sentence) => {
    expect(said('get_model')).toContain(sentence);
  });

  it.each([
    'the endpoints of each model that match the search: every available one',
    'prompt_price and completion_price of a model are its listing price',
    'The prices of an endpoint are the ones a request to it can get.',
    'A flex endpoint has lower processing priority.',
    'endpoints [] with endpoint_count 0: the endpoints were read and none matches',
    'endpoints null with endpoint_count null: they could not be read, endpoints_error says why, and whether one matches is unknown.',
    'zero_data_retention and min_tool_success_rate are not checked for each endpoint.',
  ])('search_models says: %s', (sentence) => {
    expect(said('search_models')).toContain(sentence);
  });

  it('search_models no longer sends the model to get_model', () => {
    expect(said('search_models')).not.toContain('get_model');
  });

  it.each(['supported_parameters', 'min_context_length', 'providers'])(
    '%s says it filters the endpoints too',
    (name) => {
      expect(argument(name)).toContain(
        'Filters the models, and also the endpoints of each, so a model may show an empty endpoints list.',
      );
    },
  );

  it.each([
    'min_prompt_price',
    'max_prompt_price',
    'min_completion_price',
    'max_completion_price',
  ])('%s says which price judges what', (name) => {
    expect(argument(name)).toContain(
      'Chooses models by listing price, and the endpoints of each by their own price, so a model may show an empty endpoints list.',
    );
  });

  it.each(['zero_data_retention', 'min_tool_success_rate'])(
    '%s says it filters the models only',
    (name) => {
      expect(argument(name)).toContain(
        'Filters the models only: the endpoints listed are not checked for it.',
      );
    },
  );

  it.each([
    ['sort', 'Models are ordered by their listing price in a price sort.'],
    ['sort', 'The endpoints of each model come cheapest first'],
    ['input_per_output', 'the blend that orders the endpoints of each'],
  ])('%s says how it orders the endpoints', (name, text) => {
    expect(argument(name)).toContain(text);
  });

  it('get_model offers slug and no other argument', () => {
    expect(
      Object.keys(toolNamed('get_model')?.parameters.properties ?? {}),
    ).toEqual(['slug']);
  });
});

describe('the system message on endpoints', () => {
  it.each([
    'A model is served by several endpoints, each with its own price and its own supported parameters.',
    'Before you state a cost or recommend a model, read its endpoints: from a search that requires what the user needs, or from a look-up of that model, checking what each endpoint supports.',
    'Endpoints you have already read need no second look-up.',
    'Quote the price of the cheapest standard endpoint that is available and supports what the user needs, name its slug, and show how to request it: "provider": {"only": ["<slug>"]}.',
    'A cheaper flex endpoint may follow as an option; say that it has lower processing priority.',
    'When endpoints suit and none of them is standard, quote the cheapest suitable one and name its tier.',
    'When no endpoint is listed and nothing was required, quote the price of the model and name no endpoint.',
    'When something was required and no endpoint suits, say that none was found, and do not recommend the model for that need.',
  ])('says: %s', (sentence) => {
    expect(INSTRUCTIONS).toContain(sentence);
  });
});
