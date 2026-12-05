import fc from 'fast-check';
import nock from 'nock';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { createClient } from '../src/client.js';
import { createCatalogCache } from '../src/tools/catalogCache.js';
import { PRICE_SORTS } from '../src/tools/priceSort.js';
import { callTool, TOOLS } from '../src/tools/registry.js';
import type { ToolContext } from '../src/tools/types.js';
import {
  apiEndpoint,
  endpointsReply,
  type GivenEndpoint,
} from './endpointFixtures.js';
import { recordedModel, recordedModelsList } from './fixtures.js';
import { isUnfilteredQuery, serveUnfiltered } from './unfilteredList.js';

vi.mock('node:timers/promises', () => ({ setTimeout: async () => undefined }));

const HOST = 'https://openrouter.ai';
const client = createClient('sk-test-key');
const template = recordedModelsList.data[0] as Record<string, unknown>;

const model = (id: string) => ({
  ...template,
  id,
  name: id,
  supported_parameters: ['tools'],
  // A listing price every price bound of these tests lets through.
  pricing: { prompt: '0.000002', completion: '0.000002' },
});

const serveModels = (ids: string[], total = ids.length) => {
  const models = ids.map(model);
  serveUnfiltered(models);
  nock(HOST)
    .persist()
    .get('/api/v1/models')
    .query((query) => !isUnfilteredQuery(query))
    .reply(200, {
      data: models,
      total_count: total,
      links: { next: total > ids.length ? 'more' : null },
    });
};

const serveEndpoints = (id: string, endpoints: object[]) =>
  nock(HOST)
    .get(`/api/v1/models/${id}/endpoints`)
    .reply(200, endpointsReply(endpoints));

const newContext = (): ToolContext => ({
  client,
  timeoutMs: 60_000,
  catalog: createCatalogCache(),
});

interface Entry {
  id: string;
  endpoints: { slug: string }[] | null;
  endpoint_count: number | null;
  endpoints_error?: string;
}

interface Page {
  total: number;
  next_offset: number | null;
  models: Entry[];
}

const pageOf = async (args: object, context = newContext()) => {
  const result = await callTool(
    TOOLS,
    'search_models',
    JSON.stringify(args),
    context,
  );
  if (!result.ok) throw new Error(result.message);
  return JSON.parse(JSON.stringify(result.value)) as Page;
};

/** The first model of a search for one model with these endpoints. */
const entryWith = async (endpoints: object[], args: object = {}) => {
  serveModels(['a/x']);
  serveEndpoints('a/x', endpoints);
  const [entry] = (await pageOf(args)).models;
  return entry as Entry;
};

const slugsOf = async (endpoints: object[], args: object = {}) =>
  (await entryWith(endpoints, args)).endpoints?.map((each) => each.slug);

beforeAll(() => nock.disableNetConnect());
afterEach(() => nock.cleanAll());

describe('which endpoints a search entry lists', () => {
  it.each<[string, object, GivenEndpoint, GivenEndpoint]>([
    [
      'every required parameter',
      { supported_parameters: ['tools', 'seed'] },
      { parameters: ['seed', 'tools', 'stop'] },
      { parameters: ['tools'] },
    ],
    [
      'the context window',
      { min_context_length: 2000 },
      { context: 2000 },
      { context: 1999 },
    ],
    [
      'the lowest input price',
      { min_prompt_price: 2 },
      { input: 2 },
      { input: 1.9 },
    ],
    [
      'the highest input price',
      { max_prompt_price: 2 },
      { input: 2 },
      { input: 2.1 },
    ],
    [
      'the lowest output price',
      { min_completion_price: 2 },
      { output: 2 },
      { output: 1.9 },
    ],
    [
      'the highest output price',
      { max_completion_price: 2 },
      { output: 2 },
      { output: 2.1 },
    ],
    [
      'a bound an unpriced endpoint fails',
      { max_prompt_price: 2 },
      { input: 1 },
      { input: null },
    ],
    [
      'the providers, letter case ignored',
      { providers: ['together', 'Groq'] },
      { provider: 'Together' },
      { provider: 'DeepInfra' },
    ],
    ['availability', {}, { status: 0 }, { status: -2 }],
  ])('matches %s', async (_name, args, matching, missing) => {
    expect(
      await slugsOf(
        [apiEndpoint('in', matching), apiEndpoint('out', missing)],
        args,
      ),
    ).toEqual(['in']);
  });

  it.each([
    [{ zero_data_retention: true }],
    [{ min_tool_success_rate: 0.9 }],
    [{ min_intelligence_index: 40 }],
  ])('leaves %j to the model list', async (args) => {
    expect(await slugsOf([apiEndpoint('in')], args)).toEqual(['in']);
  });

  it('lists every matching endpoint, with no cap', async () => {
    const many = Array.from({ length: 52 }, (_, i) => apiEndpoint(`p${i}`));
    const entry = await entryWith(many);
    expect(entry.endpoints).toHaveLength(52);
    expect(entry.endpoint_count).toBe(52);
  });

  it('keeps a model with no matching endpoint, and the totals of the page', async () => {
    serveModels(['a/x'], 7);
    serveEndpoints('a/x', [apiEndpoint('p', { parameters: [] })]);
    const page = await pageOf({ supported_parameters: ['tools'], limit: 1 });
    expect(page).toMatchObject({ total: 7, next_offset: 1 });
    expect(page.models[0]).toMatchObject({ endpoints: [], endpoint_count: 0 });
  });

  it.each([
    [{}, ['mix', 'output', 'input']],
    [{ sort: 'newest' }, ['mix', 'output', 'input']],
    [{ sort: 'input-price-low-to-high' }, ['input', 'mix', 'output']],
    [{ sort: 'input-price-high-to-low' }, ['input', 'mix', 'output']],
    [{ sort: 'output-price-low-to-high' }, ['output', 'mix', 'input']],
    [
      { sort: 'blended-price-high-to-low', input_per_output: 100 },
      ['input', 'mix', 'output'],
    ],
  ])('orders endpoints cheapest first for %j', async (args, expected) => {
    const endpoints = [
      apiEndpoint('input', { input: 1, output: 20 }),
      apiEndpoint('mix', { input: 2, output: 5 }),
      apiEndpoint('output', { input: 5, output: 1 }),
    ];
    expect(await slugsOf(endpoints, args)).toEqual(expected);
  });

  const price = fc.constantFrom(null, 0, 1, 5);
  const bound = fc.option(fc.constantFrom(0, 1, 2, 5), { nil: undefined });

  it('lists exactly the available endpoints that meet the parameters, the context and every price bound, for any set', async () => {
    const given = fc.record({
      status: fc.constantFrom(0, -1, -2),
      parameters: fc.subarray(['tools', 'seed', 'stop']),
      context: fc.integer({ min: 1, max: 5 }),
      input: price,
      output: price,
    });
    const within = (
      value: number | null,
      min: number | undefined,
      max: number | undefined,
    ) =>
      (min === undefined || (value !== null && value >= min)) &&
      (max === undefined || (value !== null && value <= max));
    await fc.assert(
      fc.asyncProperty(
        fc.array(given, { maxLength: 8 }),
        fc.subarray(['tools', 'seed'], { minLength: 1 }),
        fc.integer({ min: 1, max: 5 }),
        fc.record({
          min_prompt_price: bound,
          max_prompt_price: bound,
          min_completion_price: bound,
          max_completion_price: bound,
        }),
        async (endpoints, required, context, bounds) => {
          nock.cleanAll();
          const entry = await entryWith(
            endpoints.map((each, i) => apiEndpoint(`p${i}`, each)),
            {
              ...bounds,
              supported_parameters: required,
              min_context_length: context,
            },
          );
          const expected = endpoints.flatMap((each, i) =>
            each.status === 0 &&
            each.context >= context &&
            required.every((name) => each.parameters.includes(name)) &&
            within(
              each.input,
              bounds.min_prompt_price,
              bounds.max_prompt_price,
            ) &&
            within(
              each.output,
              bounds.min_completion_price,
              bounds.max_completion_price,
            )
              ? [`p${i}`]
              : [],
          );
          // The listing price of the model, 2 and 2, may miss a bound: then no model is listed.
          if (
            !within(2, bounds.min_prompt_price, bounds.max_prompt_price) ||
            !within(2, bounds.min_completion_price, bounds.max_completion_price)
          ) {
            expect(entry).toBeUndefined();
            return;
          }
          expect(entry.endpoints?.map((each) => each.slug).sort()).toEqual(
            expected.sort(),
          );
          expect(entry.endpoint_count).toBe(expected.length);
        },
      ),
      { numRuns: 80 },
    );
  });

  it('orders endpoints by the price the sort names, ascending whatever its direction, unpriced last and ties by slug, for any set', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.array(fc.record({ input: price, output: price }), { maxLength: 8 }),
        fc.constantFrom(undefined, 'newest', ...PRICE_SORTS),
        async (endpoints, sort) => {
          nock.cleanAll();
          const slugs = await slugsOf(
            endpoints.map((each, i) => apiEndpoint(`p${i}`, each)),
            { sort },
          );
          const key = (input: number | null, output: number | null) => {
            if (sort?.startsWith('input')) return input;
            if (sort?.startsWith('output')) return output;
            return input === null || output === null
              ? null
              : (3 * input + output) / 4;
          };
          const expected = endpoints
            .map((each, i) => ({
              slug: `p${i}`,
              at: key(each.input, each.output) ?? Number.MAX_SAFE_INTEGER,
            }))
            .sort((a, b) => a.at - b.at || a.slug.localeCompare(b.slug))
            .map((each) => each.slug);
          expect(slugs).toEqual(expected);
        },
      ),
      { numRuns: 80 },
    );
  });
});

describe('the reads of endpoints', () => {
  it('requests the endpoints of the models of the page only', async () => {
    const ids = ['a/1', 'a/2', 'a/3'];
    serveUnfiltered(ids.map(model));
    nock(HOST)
      .get('/api/v1/models')
      .query((query) => !isUnfilteredQuery(query))
      .reply(200, {
        data: ids.map(model),
        total_count: 3,
        links: { next: null },
      });
    const asked = serveEndpoints('a/2', []);
    const other = serveEndpoints('a/1', []);
    const page = await pageOf({
      sort: 'input-price-low-to-high',
      offset: 1,
      limit: 1,
    });
    expect(page.models.map((each) => each.id)).toEqual(['a/2']);
    expect(asked.isDone()).toBe(true);
    expect(other.isDone()).toBe(false);
  });

  it('marks only the model whose endpoints cannot be read', async () => {
    serveModels(['a/x', 'b/y']);
    nock(HOST)
      .get('/api/v1/models/a/x/endpoints')
      .reply(401, { error: { code: 401, message: 'No auth' } });
    serveEndpoints('b/y', [apiEndpoint('p')]);
    const [first, second] = (await pageOf({})).models;
    expect(first).toMatchObject({ endpoints: null, endpoint_count: null });
    expect(first?.endpoints_error).toContain('No auth');
    expect(second?.endpoint_count).toBe(1);
    expect(second).not.toHaveProperty('endpoints_error');
  });

  it('reads the endpoints of a model once for a run, whichever tool asks', async () => {
    const context = newContext();
    serveModels(['a/x']);
    const read = serveEndpoints('a/x', [apiEndpoint('p')]);
    await pageOf({}, context);
    await pageOf({ sort: 'newest' }, context);
    nock(HOST).get('/api/v1/model/a/x').reply(200, recordedModel);
    const lookup = await callTool(
      TOOLS,
      'get_model',
      JSON.stringify({ slug: 'a/x' }),
      context,
    );
    expect(read.isDone()).toBe(true);
    expect(lookup).toMatchObject({ ok: true, value: { endpoint_count: 1 } });
  });

  it('reads again after a failed read', async () => {
    const context = newContext();
    serveModels(['a/x']);
    nock(HOST)
      .get('/api/v1/models/a/x/endpoints')
      .reply(401, { error: { code: 401, message: 'No auth' } });
    await pageOf({}, context);
    serveEndpoints('a/x', [apiEndpoint('p')]);
    const [entry] = (await pageOf({}, context)).models;
    expect(entry?.endpoint_count).toBe(1);
  });
});

describe('the page size', () => {
  it.each([
    [{}, 5],
    [{ limit: 10 }, 10],
  ])('asks the API for a page by %j', async (args, size) => {
    let asked: unknown;
    serveUnfiltered([]);
    nock(HOST)
      .get('/api/v1/models')
      .query((query) => {
        asked = query.limit;
        return !isUnfilteredQuery(query);
      })
      .reply(200, { data: [], total_count: 0, links: { next: null } });
    await pageOf(args);
    expect(asked).toBe(String(size));
  });

  it.each([11, 50])(
    'refuses a limit of %i and says the range',
    async (limit) => {
      const result = await callTool(
        TOOLS,
        'search_models',
        JSON.stringify({ limit }),
        newContext(),
      );
      expect(result).toEqual({
        ok: false,
        message: `Invalid arguments. limit: must be a whole number from 1 to 10; got ${limit}.`,
      });
    },
  );
});
