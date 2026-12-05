import fc from 'fast-check';
import nock from 'nock';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { createClient } from '../src/client.js';
import { createCatalogCache } from '../src/tools/catalogCache.js';
import { PRICE_SORTS } from '../src/tools/priceSort.js';
import { callTool, functionTools, TOOLS } from '../src/tools/registry.js';
import { searchModels } from '../src/tools/searchModels.js';
import type { ToolContext } from '../src/tools/types.js';
import { serveNoEndpoints } from './endpointFixtures.js';
import { recordedModelsList } from './fixtures.js';
import { isUnfilteredQuery, serveUnfiltered } from './unfilteredList.js';

vi.mock('node:timers/promises', () => ({ setTimeout: async () => undefined }));

const HOST = 'https://openrouter.ai';
const client = createClient('sk-test-key');
const template = recordedModelsList.data[0] as Record<string, unknown>;

const perToken = (perMillion: number | null): string =>
  perMillion === null ? '-1' : (perMillion / 1e6).toFixed(12);

const model = (id: string, input: number | null, output: number | null) => ({
  ...template,
  id,
  name: id,
  supported_parameters: ['tools'],
  pricing: { prompt: perToken(input), completion: perToken(output) },
});

const list = (models: object[], next: string | null = null) => ({
  data: models,
  total_count: models.length,
  links: { next },
});

/** Answers every read of a list that is not the unfiltered list, and records the queries it saw. */
const serveFiltered = (models: object[]) => {
  serveNoEndpoints();
  const seen: Record<string, unknown>[] = [];
  nock(HOST)
    .persist()
    .get('/api/v1/models')
    .query((query) => !isUnfilteredQuery(query) && !!seen.push(query))
    .reply(200, list(models));
  return seen;
};

const newContext = (): ToolContext => ({
  client,
  timeoutMs: 60_000,
  catalog: createCatalogCache(),
});

const call = (args: object, context = newContext()) =>
  callTool(TOOLS, 'search_models', JSON.stringify(args), context);

interface Entry {
  id: string;
  prompt_price: number | null;
  completion_price: number | null;
}

const pageOf = async (args: object, context?: ToolContext) => {
  const result = await call(args, context);
  if (!result.ok) throw new Error(result.message);
  return JSON.parse(JSON.stringify(result.value)) as {
    total: number;
    offset: number;
    next_offset: number | null;
    models: Entry[];
  };
};

const pricesOf = async (args: object) =>
  (await pageOf(args)).models.map((entry) => [
    entry.id,
    entry.prompt_price,
    entry.completion_price,
  ]);

// The filtered list prices a/x as its flex endpoint would.
const FILTERED = [model('a/x', 0.5, 2.5), model('b/y', 0.8, 4)];
const UNFILTERED = [model('a/x', 1, 5), model('b/y', 0.8, 4)];

beforeAll(() => nock.disableNetConnect());
afterEach(() => nock.cleanAll());

describe('search_models listing prices', () => {
  it.each([
    ['no sort', {}],
    ['an API sort', { sort: 'newest' }],
    ['a price sort', { sort: 'input-price-high-to-low' }],
    ['a price bound', { max_prompt_price: 10 }],
    ['a category', { category: 'programming' }],
    [
      'a category and a price sort',
      { category: 'programming', sort: 'input-price-high-to-low' },
    ],
  ])(
    'replaces the prices of the filtered list with %s',
    async (_name, args) => {
      serveUnfiltered(UNFILTERED);
      serveFiltered(FILTERED);
      expect(
        await pricesOf({ ...args, supported_parameters: ['tools'] }),
      ).toEqual([
        ['a/x', 1, 5],
        ['b/y', 0.8, 4],
      ]);
    },
  );

  it('keeps the models of the filtered list, whatever the unfiltered list holds', async () => {
    serveUnfiltered([...UNFILTERED, model('d/other', 3, 3)]);
    serveFiltered([model('b/y', 0.8, 4)]);
    expect(await pricesOf({ supported_parameters: ['tools'] })).toEqual([
      ['b/y', 0.8, 4],
    ]);
  });

  it('gives null prices to a model the unfiltered list lacks', async () => {
    serveUnfiltered(UNFILTERED);
    serveFiltered([model('c/z', 2, 2)]);
    expect(await pricesOf({})).toEqual([['c/z', null, null]]);
  });
});

describe('search_models unfiltered list', () => {
  it('asks for every output modality and no filter', async () => {
    const reads = serveUnfiltered(UNFILTERED);
    serveFiltered(FILTERED);
    await pageOf({ supported_parameters: ['tools'], sort: 'newest' });
    expect(reads).toEqual([
      { output_modalities: 'all', offset: '0', limit: '1000' },
    ]);
  });

  it('is read once for the searches of a run, one after another and together', async () => {
    const reads = serveUnfiltered(UNFILTERED);
    serveFiltered(FILTERED);
    const context = newContext();
    await Promise.all([
      pageOf({ sort: 'newest' }, context),
      pageOf({ supported_parameters: ['tools'] }, context),
    ]);
    await pageOf({ category: 'programming' }, context);
    expect(reads).toHaveLength(1);
  });

  it('is read through as many pages as it takes', async () => {
    nock(HOST)
      .get('/api/v1/models')
      .query((q) => isUnfilteredQuery(q) && q.offset === '0')
      .reply(200, list([model('a/x', 1, 5)], '/api/v1/models?offset=1'));
    nock(HOST)
      .get('/api/v1/models')
      .query((q) => isUnfilteredQuery(q) && q.offset === '1')
      .reply(200, list([model('b/y', 0.8, 4)]));
    serveFiltered(FILTERED);
    expect(await pricesOf({})).toEqual([
      ['a/x', 1, 5],
      ['b/y', 0.8, 4],
    ]);
  });

  it.each([
    ['an API sort', { sort: 'newest' }],
    ['a price sort', { sort: 'input-price-low-to-high' }],
  ])(
    'gives its failure as the result with %s, with no price of the filtered list, and is read again',
    async (_name, args) => {
      nock(HOST)
        .get('/api/v1/models')
        .query(isUnfilteredQuery)
        .reply(400, { error: { code: 400, message: 'no listing' } });
      serveFiltered(FILTERED);
      const context = newContext();
      expect(await call(args, context)).toEqual({
        ok: false,
        message: 'API error 400: no listing',
      });

      const reads = serveUnfiltered(UNFILTERED);
      expect((await pageOf(args, context)).total).toBe(2);
      expect(reads).toHaveLength(1);
    },
  );

  it('does not ask to narrow the filters when the unfiltered list itself is too long', async () => {
    nock(HOST)
      .persist()
      .get('/api/v1/models')
      .query(isUnfilteredQuery)
      .reply(200, list([model('a/x', 1, 5)], '/api/v1/models?offset=1'));
    serveFiltered(FILTERED);
    expect(await call({})).toEqual({
      ok: false,
      message:
        'OpenRouter lists more than 5000 models, too many to read their prices.',
    });
  });
});

describe('search_models sharing a read that is too long', () => {
  it('gives each call its own advice, when a search asks for what the unfiltered read asks for', async () => {
    nock(HOST)
      .persist()
      .get('/api/v1/models')
      .query(true)
      .reply(200, list([model('a/x', 1, 5)], '/api/v1/models?offset=1'));
    const context = newContext();
    const [whole, other] = await Promise.all([
      call(
        { output_modalities: ['all'], sort: 'input-price-low-to-high' },
        context,
      ),
      call({}, context),
    ]);
    expect(whole).toMatchObject({
      message: expect.stringContaining('Narrow the filters'),
    });
    expect(other).toMatchObject({
      message:
        'OpenRouter lists more than 5000 models, too many to read their prices.',
    });
  });
});

describe('search_models price rules', () => {
  const BOUNDS = [
    ['max_prompt_price', 'input', 'max'],
    ['min_prompt_price', 'input', 'min'],
    ['max_completion_price', 'output', 'max'],
    ['min_completion_price', 'output', 'min'],
  ] as const;

  it.each([
    [0, true],
    [0.5, true],
    [1, true],
    [1.01, false],
    [null, false],
  ])(
    'keeps a model with a listing input price of %s under max_prompt_price 1: %s',
    async (input, kept) => {
      serveUnfiltered([model('a/x', input, 1)]);
      serveFiltered([model('a/x', 0.1, 1)]);
      expect((await pageOf({ max_prompt_price: 1 })).total).toBe(kept ? 1 : 0);
    },
  );

  it.each(BOUNDS)(
    '%s bounds the %s price, the bound included',
    async (name, side, end) => {
      const priced = (id: string, value: number | null) =>
        side === 'input' ? model(id, value, 100) : model(id, 100, value);
      const models = [
        priced('a/below', 1),
        priced('b/at', 2),
        priced('c/above', 3),
        priced('d/none', null),
      ];
      serveUnfiltered(models);
      serveFiltered(models);
      expect(
        (await pageOf({ [name]: 2 })).models.map((entry) => entry.id),
      ).toEqual(end === 'max' ? ['a/below', 'b/at'] : ['b/at', 'c/above']);
    },
  );

  it.each(BOUNDS)(
    '%s of 0 drops a model with no price, which is no price of 0',
    async (name) => {
      const models = [model('a/free', 0, 0), model('b/none', null, null)];
      serveUnfiltered(models);
      serveFiltered(models);
      expect(
        (await pageOf({ [name]: 0 })).models.map((entry) => entry.id),
      ).toEqual(['a/free']);
    },
  );

  it('drops a model that only its filtered price would put within the bound', async () => {
    serveUnfiltered(UNFILTERED);
    serveFiltered(FILTERED);
    expect(
      await pricesOf({
        supported_parameters: ['tools'],
        max_prompt_price: 0.9,
      }),
    ).toEqual([['b/y', 0.8, 4]]);
  });

  it.each([{}, { category: 'programming' }])(
    'ranks by the listing price, with %j',
    async (args) => {
      serveUnfiltered(UNFILTERED);
      serveFiltered(FILTERED);
      expect(
        (await pageOf({ ...args, sort: 'input-price-low-to-high' })).models.map(
          (entry) => entry.id,
        ),
      ).toEqual(['b/y', 'a/x']);
    },
  );

  it.each([{ sort: 'newest' }, { sort: 'newest', category: 'programming' }])(
    'applies a bound before the page and the total, in the order of the API, with %j',
    async (args) => {
      // The order of the API differs from the order of the ids and of the prices.
      const models = (
        [
          ['m/f', 1],
          ['m/e', 5],
          ['m/b', 0.5],
          ['m/d', 0.9],
          ['m/a', 5],
          ['m/c', 0.2],
        ] as const
      ).map(([id, price]) => model(id, price, 1));
      serveUnfiltered(models);
      serveFiltered(models);
      const page = await pageOf({
        ...args,
        max_prompt_price: 1,
        limit: 2,
        offset: 2,
      });
      expect(page).toMatchObject({ total: 4, next_offset: null });
      expect(page.models.map((entry) => entry.id)).toEqual(['m/d', 'm/c']);
    },
  );

  it('returns exactly the models whose listing prices meet every bound, whatever the filtered list says', async () => {
    const price = fc.option(fc.integer({ min: 0, max: 5 }), { nil: null });
    const bound = fc.option(fc.integer({ min: 0, max: 5 }), { nil: undefined });
    await fc.assert(
      fc.asyncProperty(
        fc.array(fc.tuple(price, price, price, price), { maxLength: 8 }),
        fc.record({
          min_prompt_price: bound,
          max_prompt_price: bound,
          min_completion_price: bound,
          max_completion_price: bound,
        }),
        fc.constantFrom(undefined, 'newest', ...PRICE_SORTS),
        async (prices, bounds, sort) => {
          nock.cleanAll();
          serveUnfiltered(
            prices.map(([input, output], i) => model(`m/${i}`, input, output)),
          );
          serveFiltered(
            prices.map(([, , input, output], i) =>
              model(`m/${i}`, input, output),
            ),
          );
          const within = (
            value: number | null,
            min: number | undefined,
            max: number | undefined,
          ) =>
            (min === undefined || (value !== null && value >= min)) &&
            (max === undefined || (value !== null && value <= max));
          const expected = prices.flatMap(([input, output], i) =>
            within(input, bounds.min_prompt_price, bounds.max_prompt_price) &&
            within(
              output,
              bounds.min_completion_price,
              bounds.max_completion_price,
            )
              ? [`m/${i}`]
              : [],
          );
          const page = await pageOf({ ...bounds, sort, limit: 10 });
          expect(page.models.map((entry) => entry.id).sort()).toEqual(expected);
          expect(page.total).toBe(expected.length);
        },
      ),
      { numRuns: 60 },
    );
  });
});

describe('search_models reads under a price bound', () => {
  const EVERY_BOUND = {
    min_prompt_price: 0,
    max_prompt_price: 9,
    min_completion_price: 0,
    max_completion_price: 9,
  };

  it.each([
    [{}, {}],
    [{ sort: 'newest' }, { sort: 'newest' }],
    [{ sort: 'input-price-low-to-high' }, {}],
  ])(
    'sends the API no bound, and reads every match with %j',
    async (args, sent) => {
      serveUnfiltered(UNFILTERED);
      const seen = serveFiltered(FILTERED);
      await pageOf({
        ...args,
        ...EVERY_BOUND,
        supported_parameters: ['tools'],
        limit: 1,
        offset: 1,
      });
      expect(seen).toEqual([
        { ...sent, supported_parameters: 'tools', offset: '0', limit: '1000' },
      ]);
    },
  );

  it('sends the API no bound beside a category', async () => {
    serveUnfiltered(UNFILTERED);
    const seen = serveFiltered(FILTERED);
    await pageOf({ category: 'programming', ...EVERY_BOUND });
    expect(seen).toEqual([{ category: 'programming' }]);
  });

  it('reads the matches once for other bounds, price sorts and pages, and again for another API sort', async () => {
    serveUnfiltered(UNFILTERED);
    const seen = serveFiltered(FILTERED);
    const context = newContext();
    await pageOf({ max_prompt_price: 1 }, context);
    await pageOf({ max_prompt_price: 2, limit: 1 }, context);
    await pageOf({ sort: 'output-price-low-to-high', offset: 1 }, context);
    expect(seen).toHaveLength(1);
    await pageOf({ sort: 'newest', max_prompt_price: 1 }, context);
    await pageOf({ sort: 'newest', min_prompt_price: 1 }, context);
    expect(seen).toHaveLength(2);
  });

  it('asks to narrow the filters when the matches are too many, and offers no price bound for it', async () => {
    serveUnfiltered(UNFILTERED);
    nock(HOST)
      .persist()
      .get('/api/v1/models')
      .query((query) => !isUnfilteredQuery(query))
      .reply(200, list([model('a/x', 1, 1)], '/api/v1/models?offset=1'));
    expect(await call({ max_prompt_price: 1 })).toEqual({
      ok: false,
      message:
        'More than 5000 models match, too many to compare their prices. Narrow the filters (a context length, a modality, a supported parameter, an author) and call again.',
    });
  });
});

describe('search_models description of prices', () => {
  const description = functionTools([searchModels]) as unknown as {
    function: { description: string };
  }[];
  const text = description[0]?.function.description ?? '';

  it('says what prompt_price and completion_price are, and what they are not', () => {
    expect(text).toContain(
      'prompt_price and completion_price of a model are its listing price: what OpenRouter lists for the model with no filter, whatever the filters of the search. It names no endpoint, endpoints of the model may cost more or less, and price sorts and bounds use it.',
    );
  });
});
