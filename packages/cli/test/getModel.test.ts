import nock from 'nock';
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import { createClient } from '../src/client.js';
import { getModel } from '../src/tools/getModel.js';
import { recordedEndpoints, recordedModel } from './fixtures.js';

vi.mock('node:timers/promises', () => ({ setTimeout: async () => undefined }));

const HOST = 'https://openrouter.ai';
const client = createClient('sk-test-key');
const parsed = (args: { slug: string }) => getModel.parameters.parse(args);
const run = (args: { slug: string }) =>
  getModel.run(parsed(args), { client, timeoutMs: 60_000 });

beforeAll(() => nock.disableNetConnect());
beforeEach(() => {
  nock(HOST)
    .persist()
    .get(/\/endpoints$/)
    .reply(200, recordedEndpoints);
});
afterEach(() => nock.cleanAll());

describe('get_model arguments', () => {
  it.each([
    ['openai/gpt-5', true],
    ['openai/gpt-5:free', true],
    ['meta-llama/llama-3.3-70b-instruct', true],
    ['gpt-5', false],
    ['/gpt-5', false],
    ['openai/', false],
    ['a/b/c', false],
    ['', false],
    ['open ai/gpt-5', false],
    ['../models', false],
    ['./x', false],
    ['a/..', false],
    ['a/.', false],
    ['...//x', false],
    ['.hidden/x.y', true],
    ['a/b..c', true],
  ])('slug %j is valid: %s', (slug, valid) => {
    expect(getModel.parameters.safeParse({ slug }).success).toBe(valid);
  });

  it.each([[{}], [{ slug: 5 }], [{ slug: 'a/b', extra: 1 }], [null], ['a/b']])(
    'rejects the arguments %j',
    (args) => {
      expect(getModel.parameters.safeParse(args).success).toBe(false);
    },
  );
});

describe('get_model', () => {
  it('requests the model by author and slug, variant included', async () => {
    const scope = nock(HOST)
      // The SDK encodes the colon of a variant; the live API decodes it (checked).
      .get('/api/v1/model/openai/gpt-5%3Afree')
      .reply(200, recordedModel);
    const result = await run({ slug: 'openai/gpt-5:free' });
    expect(result.ok).toBe(true);
    expect(scope.isDone()).toBe(true);
  });

  it('asks for the endpoints of a variant under the same author and slug', async () => {
    nock.cleanAll();
    const scope = nock(HOST)
      .get('/api/v1/model/openai/gpt-5%3Afree')
      .reply(200, recordedModel)
      .get('/api/v1/models/openai/gpt-5%3Afree/endpoints')
      .reply(200, recordedEndpoints);
    await run({ slug: 'openai/gpt-5:free' });
    expect(scope.isDone()).toBe(true);
  });

  it('asks for the endpoints without waiting for the model', async () => {
    let asked = () => {};
    const endpointsAsked = new Promise<void>((resolve) => {
      asked = resolve;
    });
    const waiting = {
      models: {
        // Answers only once the endpoints are asked for: reads made one after the other would never end.
        get: async () => {
          await endpointsAsked;
          return {
            data: {
              created: 0,
              topProvider: {},
              architecture: {},
              pricing: {},
            },
          };
        },
      },
      endpoints: {
        list: async () => {
          asked();
          return { data: { endpoints: [] } };
        },
      },
    } as never;
    const result = await getModel.run(parsed({ slug: 'a/b' }), {
      client: waiting,
      timeoutMs: 60_000,
    });
    expect(result.ok).toBe(true);
  });

  it('sends the key as a bearer token', async () => {
    const scope = nock(HOST, {
      reqheaders: { authorization: 'Bearer sk-test-key' },
    })
      .get('/api/v1/model/openai/gpt-oss-20b')
      .reply(200, recordedModel);
    await run({ slug: 'openai/gpt-oss-20b' });
    expect(scope.isDone()).toBe(true);
  });

  it('returns the fields a model needs to judge cost, flattened and in dollars per million tokens', async () => {
    nock(HOST)
      .get('/api/v1/model/openai/gpt-oss-20b')
      .reply(200, recordedModel);
    const result = await run({ slug: 'openai/gpt-oss-20b' });
    if (!result.ok) {
      throw new Error(result.message);
    }
    const value = JSON.parse(JSON.stringify(result.value));
    const source = recordedModel.data as Record<string, unknown>;
    expect(Object.keys(value).sort()).toEqual(
      [
        'id',
        'name',
        'expiration_date',
        'description',
        'created',
        'knowledge_cutoff',
        'context_length',
        'max_completion_tokens',
        'input_modalities',
        'output_modalities',
        'tokenizer',
        'supported_parameters',
        'pricing',
        'reasoning',
        'benchmarks',
        'endpoints',
        'endpoint_count',
      ].sort(),
    );
    expect(value).toMatchObject({
      id: 'openai/gpt-oss-20b',
      name: 'OpenAI: gpt-oss-20b',
      description: source.description,
      created: '2025-08-05',
      knowledge_cutoff: '2024-06-30',
      context_length: 131072,
      max_completion_tokens: 32768,
      input_modalities: ['text'],
      output_modalities: ['text'],
      tokenizer: 'GPT',
      supported_parameters: source.supported_parameters,
      pricing: { prompt: 0.018, completion: 0.09, input_cache_read: 0.009 },
      reasoning: {
        mandatory: true,
        supported_efforts: ['high', 'medium', 'low'],
        default_effort: 'medium',
      },
    });
    expect(value.benchmarks.artificial_analysis).toEqual({
      intelligence_index: 10,
    });
  });

  it('drops the retired coding and agentic indexes, scored or not, and keeps the rest', async () => {
    const scored = {
      data: {
        ...(recordedModel.data as object),
        benchmarks: {
          artificial_analysis: {
            ...(
              recordedModel.data as {
                benchmarks: { artificial_analysis: object };
              }
            ).benchmarks.artificial_analysis,
            coding_index: 36.5,
            agentic_index: null,
            legal_index: 41.2,
          },
          design_arena: [
            {
              arena: 'models',
              category: 'website',
              elo: 853,
              win_rate: 27.9,
              rank: 141,
            },
          ],
        },
      },
    };
    nock(HOST).get('/api/v1/model/openai/gpt-oss-20b').reply(200, scored);

    const result = await run({ slug: 'openai/gpt-oss-20b' });

    if (!result.ok) {
      throw new Error(result.message);
    }
    const { benchmarks } = JSON.parse(JSON.stringify(result.value));
    expect(benchmarks.artificial_analysis).toMatchObject({
      intelligence_index: 10,
      legal_index: 41.2,
    });
    expect(benchmarks.artificial_analysis).not.toHaveProperty('coding_index');
    expect(benchmarks.artificial_analysis).not.toHaveProperty('agentic_index');
    expect(benchmarks.design_arena).toEqual([
      {
        arena: 'models',
        category: 'website',
        elo: 853,
        win_rate: 27.9,
        rank: 141,
      },
    ]);
  });

  it('passes on benchmarks without Artificial Analysis scores as they are', async () => {
    const arenaOnly = {
      design_arena: [
        {
          arena: 'models',
          category: 'website',
          elo: 853,
          win_rate: 27.9,
          rank: 141,
        },
      ],
    };
    nock(HOST)
      .get('/api/v1/model/openai/gpt-oss-20b')
      .reply(200, {
        data: { ...(recordedModel.data as object), benchmarks: arenaOnly },
      });

    const result = await run({ slug: 'openai/gpt-oss-20b' });

    if (!result.ok) {
      throw new Error(result.message);
    }
    expect(JSON.parse(JSON.stringify(result.value)).benchmarks).toStrictEqual(
      arenaOnly,
    );
  });

  it('keeps token prices and overrides and drops the prices that are not per token', async () => {
    const model = {
      data: {
        ...(recordedModel.data as object),
        pricing: {
          prompt: '0.000003',
          completion: '0.000015',
          input_cache_read: '0.0000003',
          request: '0.01',
          image: '0.004',
          web_search: '0.01',
          overrides: [
            {
              min_prompt_tokens: 200000,
              prompt: '0.000006',
              completion: '0.0000225',
            },
          ],
        },
      },
    };
    nock(HOST).get('/api/v1/model/a/b').reply(200, model);
    const result = await run({ slug: 'a/b' });
    if (!result.ok) {
      throw new Error(result.message);
    }
    expect(
      JSON.parse(
        JSON.stringify((result.value as { pricing: unknown }).pricing),
      ),
    ).toEqual({
      prompt: 3,
      completion: 15,
      input_cache_read: 0.3,
      overrides: [{ min_prompt_tokens: 200000, prompt: 6, completion: 22.5 }],
    });
  });

  it('gives null for the price of a router that has none', async () => {
    const model = {
      data: {
        ...(recordedModel.data as object),
        pricing: { prompt: '-1', completion: '-1' },
      },
    };
    nock(HOST).get('/api/v1/model/openrouter/auto').reply(200, model);
    const result = await run({ slug: 'openrouter/auto' });
    expect(result).toMatchObject({
      ok: true,
      value: { pricing: { prompt: null, completion: null } },
    });
  });

  it('drops every override field that is neither a token price nor a condition', async () => {
    const model = {
      data: {
        ...(recordedModel.data as object),
        pricing: {
          prompt: '0.000003',
          completion: '0.000015',
          overrides: [
            {
              min_prompt_tokens: 200000,
              utc_days: ['monday'],
              utc_start: 9,
              utc_end: 17,
              prompt: '0.000006',
              audio: '0.000001',
              input_audio_cache: '0.000002',
            },
          ],
        },
      },
    };
    nock(HOST).get('/api/v1/model/a/b').reply(200, model);
    const result = await run({ slug: 'a/b' });
    if (!result.ok) {
      throw new Error(result.message);
    }
    const { pricing } = JSON.parse(JSON.stringify(result.value));
    expect(pricing.overrides).toEqual([
      {
        min_prompt_tokens: 200000,
        utc_days: ['monday'],
        utc_start: 9,
        utc_end: 17,
        prompt: 6,
      },
    ]);
  });

  it('omits what the API omits', async () => {
    const {
      description: _d,
      reasoning: _r,
      benchmarks: _b,
      ...rest
    } = recordedModel.data as Record<string, unknown>;
    nock(HOST).get('/api/v1/model/a/b').reply(200, { data: rest });
    const result = await run({ slug: 'a/b' });
    if (!result.ok) {
      throw new Error(result.message);
    }
    const value = JSON.parse(JSON.stringify(result.value));
    expect(value).not.toHaveProperty('description');
    expect(value).not.toHaveProperty('reasoning');
    expect(value).not.toHaveProperty('benchmarks');
  });

  it.each(['model', 'endpoints'])(
    'lets an unexpected failure of the %s read through, because it is a bug and not a result',
    async (failing) => {
      const read = (name: string) => async () => {
        if (name === failing) {
          throw new RangeError('bug');
        }
        // Enough of a reply for either read to shape it.
        return {
          data: {
            endpoints: [],
            created: 0,
            topProvider: {},
            architecture: {},
            pricing: {},
          },
        };
      };
      const broken = {
        models: { get: read('model') },
        endpoints: { list: read('endpoints') },
      } as never;
      await expect(
        getModel.run(parsed({ slug: 'a/b' }), {
          client: broken,
          timeoutMs: 60_000,
        }),
      ).rejects.toThrow(new RangeError('bug'));
    },
  );

  it('reports an unknown model to the model, not as a crash', async () => {
    nock(HOST)
      .get('/api/v1/model/openai/nope')
      .reply(404, {
        error: { message: 'Model not found: openai/nope', code: 404 },
      });
    expect(await run({ slug: 'openai/nope' })).toEqual({
      ok: false,
      message: 'Model not found: openai/nope',
    });
  });

  it('reports another API failure with its status, after the retries', async () => {
    const scope = nock(HOST)
      .get('/api/v1/model/a/b')
      .times(5)
      .reply(503, { error: { message: 'busy', code: 503 } });
    const result = await run({ slug: 'a/b' });
    expect(scope.isDone()).toBe(true);
    expect(result).toMatchObject({ ok: false });
    expect((result as { message: string }).message).toMatch(
      /^API error 503: .*busy/,
    );
  });

  it('recovers from a transient failure', async () => {
    nock(HOST)
      .get('/api/v1/model/a/b')
      .reply(503, { error: { message: 'busy', code: 503 } })
      .get('/api/v1/model/a/b')
      .reply(200, recordedModel);
    expect((await run({ slug: 'a/b' })).ok).toBe(true);
  });

  it('keeps the not-found text for a 404 only; another status shows its own', async () => {
    nock(HOST)
      .get('/api/v1/model/a/b')
      .reply(400, { error: { message: 'bad slug', code: 400 } });
    const result = await run({ slug: 'a/b' });
    expect((result as { message: string }).message).toMatch(
      /^API error 400: .*bad slug/,
    );
  });

  it('reports a dropped connection after the retries, not as a missing model', async () => {
    nock(HOST)
      .get('/api/v1/model/a/b')
      .times(5)
      .replyWithError('socket hang up');
    const result = await run({ slug: 'a/b' });
    expect(result.ok).toBe(false);
    expect((result as { message: string }).message).toMatch(
      /^Cannot reach OpenRouter/,
    );
  });

  it('does not retry a refused key', async () => {
    const scope = nock(HOST)
      .get('/api/v1/model/a/b')
      .once()
      .reply(401, { error: { message: 'No auth', code: 401 } });
    const result = await run({ slug: 'a/b' });
    expect(scope.isDone()).toBe(true);
    expect(result).toMatchObject({ ok: false });
    expect((result as { message: string }).message).toMatch(
      /^API error 401: .*No auth/,
    );
  });
});
