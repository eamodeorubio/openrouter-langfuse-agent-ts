import fc from 'fast-check';
import nock from 'nock';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { createClient } from '../src/client.js';
import { INSTRUCTIONS } from '../src/instructions.js';
import { callTool, functionTools, TOOLS } from '../src/tools/registry.js';
import { recordedEndpoints, recordedModel } from './fixtures.js';

vi.mock('node:timers/promises', () => ({ setTimeout: async () => undefined }));

const HOST = 'https://openrouter.ai';
const client = createClient('sk-test-key');
const template = recordedEndpoints.data.endpoints[0] as Record<
  string,
  unknown
> & { pricing: object };

const perToken = (perMillion: number | null): string =>
  perMillion === null ? '-1' : (perMillion / 1e6).toFixed(12);

interface Given {
  tier?: string | null;
  input?: number | null;
  output?: number | null;
  status?: number;
  parameters?: string[];
  context?: number;
}

/** An endpoint of the API. */
const endpoint = (
  tag: string,
  {
    tier = null,
    input = 1,
    output = 1,
    status = 0,
    parameters = ['tools'],
    context = 1000,
  }: Given = {},
) => ({
  ...template,
  tag,
  service_tier: tier,
  status,
  supported_parameters: parameters,
  context_length: context,
  pricing: { prompt: perToken(input), completion: perToken(output) },
});

const serveModel = () =>
  nock(HOST).get('/api/v1/model/a/b').reply(200, recordedModel);

const serveEndpoints = (endpoints: object[]) =>
  nock(HOST)
    .get('/api/v1/models/a/b/endpoints')
    .reply(200, { data: { ...recordedEndpoints.data, endpoints } });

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
}

const resultOf = async (endpoints: object[], args?: object) => {
  serveModel();
  serveEndpoints(endpoints);
  const result = await call(args);
  if (!result.ok) throw new Error(result.message);
  return JSON.parse(JSON.stringify(result.value)) as {
    endpoints: Entry[];
    endpoint_count: number;
    [field: string]: unknown;
  };
};

const slugs = async (endpoints: object[], args?: object) =>
  (await resultOf(endpoints, args)).endpoints.map((entry) => entry.slug);

beforeAll(() => nock.disableNetConnect());
afterEach(() => nock.cleanAll());

describe('get_model endpoint entries', () => {
  it('holds the tag as slug, the tier, the prices per million tokens and the context window, and nothing else', async () => {
    const { endpoints } = await resultOf([
      endpoint('openai/flex', {
        tier: 'flex',
        input: 0.5,
        output: 2.5,
        context: 400000,
      }),
    ]);
    expect(endpoints).toStrictEqual([
      {
        slug: 'openai/flex',
        service_tier: 'flex',
        prompt_price: 0.5,
        completion_price: 2.5,
        context_length: 400000,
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
    expect(endpoints[0]).toMatchObject({
      overrides: [{ min_prompt_tokens: 200000, prompt: 2 }],
    });
    expect(Object.keys(endpoints[0] as object)).toHaveLength(6);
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

describe('get_model endpoint selection', () => {
  it('lists the five eligible endpoints with the lowest blended price, in order, and counts them all', async () => {
    const eight = [8, 3, 1, 7, 2, 6, 4, 5].map((price) =>
      endpoint(`p/${price}`, { input: price, output: price }),
    );
    const result = await resultOf(eight);
    expect(result.endpoints.map((entry) => entry.slug)).toEqual([
      'p/1',
      'p/2',
      'p/3',
      'p/4',
      'p/5',
    ]);
    expect(result.endpoint_count).toBe(8);
  });

  it('neither lists nor counts an endpoint that lacks a required parameter', async () => {
    const result = await resultOf(
      [
        endpoint('cheap', { input: 0.1, parameters: ['seed'] }),
        endpoint('both', { parameters: ['seed', 'tools'] }),
        endpoint('one', { parameters: ['tools'] }),
      ],
      { supported_parameters: ['tools', 'seed'] },
    );
    expect(result.endpoints.map((entry) => entry.slug)).toEqual(['both']);
    expect(result.endpoint_count).toBe(1);
  });

  it.each([-1, -2, -3, -5, -10])(
    'neither lists nor counts an endpoint of status %s',
    async (status) => {
      const result = await resultOf([
        endpoint('down', { status, input: 0.1 }),
        endpoint('up'),
      ]);
      expect(result.endpoints.map((entry) => entry.slug)).toEqual(['up']);
      expect(result.endpoint_count).toBe(1);
    },
  );

  it('takes an endpoint with no status as available', async () => {
    const { status: _, ...silent } = endpoint('silent');
    expect(await slugs([silent])).toEqual(['silent']);
  });

  it.each([
    [{}, ['q', 'p']],
    [{ input_per_output: 3 }, ['q', 'p']],
    [{ input_per_output: '10' }, ['p', 'q']],
    [{ input_per_output: null }, ['q', 'p']],
  ])('ranks by the blend at the mix of %j', async (args, order) => {
    expect(
      await slugs(
        [
          endpoint('p', { input: 1, output: 5 }),
          endpoint('q', { input: 2, output: 1 }),
        ],
        args,
      ),
    ).toEqual(order);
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

  it('gives the cheapest standard endpoint the fifth place when the five cheapest hold none', async () => {
    const flex = [1, 2, 3, 4, 5].map((price) =>
      endpoint(`f/${price}`, { tier: 'flex', input: price, output: price }),
    );
    const result = await resultOf([
      endpoint('s/dear', { input: 9, output: 9 }),
      endpoint('s/cheap', { input: 8, output: 8 }),
      ...flex,
    ]);
    expect(result.endpoints.map((entry) => entry.slug)).toEqual([
      'f/1',
      'f/2',
      'f/3',
      'f/4',
      's/cheap',
    ]);
    expect(result.endpoint_count).toBe(7);
  });

  it('lists nothing for a model with no endpoint, such as a router', async () => {
    expect(await resultOf([])).toMatchObject({
      endpoints: [],
      endpoint_count: 0,
    });
  });

  it('lists at most five eligible endpoints in ascending blended price, a standard one among them whenever one is eligible', async () => {
    const one = fc.record({
      tier: fc.constantFrom(null, 'flex', 'priority'),
      input: fc.option(fc.integer({ min: 0, max: 9 }), { nil: null }),
      output: fc.integer({ min: 0, max: 9 }),
      status: fc.constantFrom(0, 0, -2),
      parameters: fc.constantFrom<string[]>(['tools'], []),
    });
    await fc.assert(
      fc.asyncProperty(
        fc.array(one, { maxLength: 14 }),
        fc.integer({ min: 1, max: 20 }),
        async (given, mix) => {
          nock.cleanAll();
          const endpoints = given.map((each, i) => endpoint(`e/${i}`, each));
          const eligible = given
            .map((each, i) => ({ ...each, slug: `e/${i}` }))
            .filter((e) => e.status === 0 && e.parameters.includes('tools'));
          const blend = (input: number | null, output: number | null) =>
            input === null || output === null
              ? Number.POSITIVE_INFINITY
              : (mix * input + output) / (mix + 1);
          const result = await resultOf(endpoints, {
            supported_parameters: ['tools'],
            input_per_output: mix,
          });
          const listed = result.endpoints;
          expect(result.endpoint_count).toBe(eligible.length);
          expect(listed).toHaveLength(Math.min(5, eligible.length));
          expect(new Set(listed.map((e) => e.slug)).size).toBe(listed.length);
          for (const entry of listed) {
            expect(eligible.map((e) => e.slug)).toContain(entry.slug);
          }
          const prices = listed.map((e) =>
            blend(e.prompt_price, e.completion_price),
          );
          expect(prices).toEqual([...prices].sort((a, b) => a - b));
          expect(listed.some((e) => e.service_tier === 'standard')).toBe(
            eligible.some((e) => e.tier === null),
          );
          // All but a standard endpoint in the last place are the cheapest there are.
          const cheapest = eligible
            .map((e) => blend(e.input, e.output))
            .sort((a, b) => a - b);
          expect(prices.slice(0, 4)).toEqual(cheapest.slice(0, 4));
          // The fifth is the fifth cheapest, unless that would leave no standard one.
          const standard = eligible
            .filter((e) => e.tier === null)
            .map((e) => blend(e.input, e.output))
            .sort((a, b) => a - b)[0];
          const substituted = !listed
            .slice(0, 4)
            .some((e) => e.service_tier === 'standard');
          const fifth =
            substituted && standard !== undefined
              ? Math.max(standard, cheapest[4] ?? standard)
              : cheapest[4];
          expect(prices[4]).toBe(fifth);
        },
      ),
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

describe('get_model arguments for endpoints', () => {
  it('reads null as absent', async () => {
    expect(
      await slugs([endpoint('a', { parameters: [] })], {
        supported_parameters: null,
        input_per_output: null,
      }),
    ).toEqual(['a']);
  });

  it.each([
    [{ supported_parameters: [] }],
    [{ supported_parameters: [''] }],
    [{ supported_parameters: 'tools' }],
    [{ endpoints: true }],
  ])('refuses %j without a request', async (args) => {
    expect(await call(args)).toMatchObject({
      ok: false,
      message: expect.stringMatching(/^Invalid arguments\./),
    });
  });

  it('says what a mix is when it gets 0', async () => {
    expect(await call({ input_per_output: 0 })).toEqual({
      ok: false,
      message:
        'Invalid arguments. input_per_output: must be above 0, the input tokens for each output token, such as 3; got 0.',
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

describe('the descriptions of the two prices', () => {
  it('says in get_model what pricing and endpoints are', () => {
    const text = toolNamed('get_model')?.description;
    expect(text).toContain(
      'pricing is the listing price of the model, which names no endpoint.',
    );
    expect(text).toMatch(
      /endpoints lists the cheapest eligible endpoints.*slug to request it/,
    );
    expect(text).toContain('A flex endpoint has lower processing priority.');
  });

  it('points from search_models to the prices by endpoint', () => {
    expect(toolNamed('search_models')?.description).toContain(
      'get_model for the details of one entry: it lists prices by endpoint.',
    );
  });

  it('states the meaning and the default of both optional arguments', () => {
    const properties = toolNamed('get_model')?.parameters.properties;
    expect(properties?.supported_parameters?.description).toMatch(
      /endpoints must support.*Default: none/s,
    );
    expect(properties?.input_per_output?.description).toMatch(
      /Input tokens for each output token.*default 3/,
    );
    expect(toolNamed('get_model')?.parameters.required).toEqual(['slug']);
  });
});

describe('the system message on endpoints', () => {
  it.each([
    'A model is served by several endpoints, each with its own price.',
    'Before you state a cost or recommend a model, look the model up to get its endpoints, requiring the parameters the user needs.',
    'Quote the price of the cheapest standard endpoint listed, name its slug, and show how to request it: "provider": {"only": ["<slug>"]}.',
    'A cheaper flex endpoint may follow as an option; say that it has lower processing priority.',
    'When no endpoint is listed, quote the price of the model and name no endpoint.',
    'When no listed endpoint is standard, quote the cheapest listed one and name its tier.',
    'When parameters were required and no endpoint is listed, say that none was found that supports them, and do not recommend the model for that need.',
  ])('says: %s', (sentence) => {
    expect(INSTRUCTIONS).toContain(sentence);
  });
});
