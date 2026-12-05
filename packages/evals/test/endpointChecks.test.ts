import fc from 'fast-check';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  askedFigures,
  inventedModels,
  withinBudget,
  workloadCost,
} from '../src/checks/assertions.js';
import { workloadCost as monthlyCost } from '../src/oracle/workload.js';
import { catalogModel, snapshotFile } from './oracleFixture.js';

interface Call {
  round: number;
  name: string;
  arguments: string;
  output: string;
  failed: boolean;
}

interface Endpoint {
  slug: string;
  prompt_price: number | null;
  completion_price: number | null;
  context_length?: number;
}

const endpoint = (
  slug: string,
  prompt: number | null,
  completion: number | null,
  context = 1000,
): Endpoint => ({
  slug,
  prompt_price: prompt,
  completion_price: completion,
  context_length: context,
});

const lookup = (
  id: string,
  [prompt, completion]: [number | null, number | null],
  endpoints: Endpoint[] | null | undefined,
  { required, failed = false }: { required?: unknown; failed?: boolean } = {},
): Call => ({
  round: 1,
  name: 'get_model',
  arguments: JSON.stringify({ slug: id, supported_parameters: required }),
  output: JSON.stringify({
    id,
    context_length: 131072,
    pricing: { prompt, completion },
    endpoints,
  }),
  failed,
});

/** A search that listed one model, with the endpoints of its entry. */
const searched = (
  id: string,
  [prompt, completion]: [number, number],
  endpoints: object[] | null | undefined,
  { required, failed = false }: { required?: unknown; failed?: boolean } = {},
): Call => ({
  round: 1,
  name: 'search_models',
  arguments: JSON.stringify({ supported_parameters: required }),
  output: JSON.stringify({
    models: [
      {
        id,
        context_length: 131072,
        prompt_price: prompt,
        completion_price: completion,
        endpoints,
      },
    ],
  }),
  failed,
});

const search = (id: string, prompt: number, completion: number): Call =>
  searched(id, [prompt, completion], undefined);

const success = (answer: string, toolCalls: Call[], question = 'q') => ({
  question,
  answer,
  success: true,
  toolCalls,
});
const meta = (metadata: Record<string, unknown>) => ({ test: { metadata } });

const CHATBOT = {
  chatsPerDay: 2000,
  inputTokens: 1500,
  outputTokens: 400,
  days: 30,
};

const withSnapshot = () =>
  vi.stubEnv(
    'EVAL_CATALOG',
    snapshotFile([
      catalogModel('a/b', 100_000, true, 1, 4),
      catalogModel('c/d', 100_000, true, 10, 40),
      catalogModel('e/f', 100_000, false, 10, 40),
      catalogModel('g/h', 100_000, true, 20, 80),
    ]),
  );

afterEach(() => vi.unstubAllEnvs());

describe('asked figures with endpoints', () => {
  const asked = (names: string[]) =>
    meta({ askedModel: 'a/b', askedFigures: names });
  const prices = asked(['inputPrice', 'outputPrice']);
  const looked = [
    lookup(
      'a/b',
      [0.17, 0.36],
      [endpoint('x/fp4', 0.017, 0.085, 65536), endpoint('y', 0.03, 0.14)],
    ),
  ];
  const judge = (answer: string, calls = looked, spec = prices) =>
    askedFigures(success(answer, calls), spec);

  it('passes the listing pair', () => {
    expect(judge('$0.17 in, $0.36 out').pass).toBe(true);
  });

  it('passes the pair of an endpoint', () => {
    expect(judge('$0.017 in, $0.085 out').pass).toBe(true);
    expect(judge('$0.03 in, $0.14 out').pass).toBe(true);
  });

  it('fails a pair mixed from two places', () => {
    const result = judge('$0.17 in, $0.085 out');
    expect(result.pass).toBe(false);
    expect(result.reason).toBe(
      'The answer lacks the figure the tool returned: outputPrice.',
    );
    expect(judge('$0.017 in, $0.14 out').pass).toBe(false);
  });

  it('passes one asked price from any pair', () => {
    expect(judge('$0.085 out', looked, asked(['outputPrice'])).pass).toBe(true);
  });

  it('passes the context window of a listed endpoint', () => {
    const context = asked(['contextLength']);
    expect(judge('65,536 tokens', looked, context).pass).toBe(true);
    expect(judge('131,072 tokens', looked, context).pass).toBe(true);
    expect(judge('99 tokens', looked, context).pass).toBe(false);
  });

  it('takes pairs from every place once a lookup lists endpoints', () => {
    const calls = [search('a/b', 0.2, 0.4), ...looked];
    for (const answer of ['0.2 and 0.4', '0.17 and 0.36', '0.017 and 0.085']) {
      expect(judge(answer, calls).pass).toBe(true);
    }
  });

  it.each([
    ['no endpoints', undefined],
    ['a failed endpoints read', null],
    ['an empty list', []],
  ])('judges a run with %s by its first record alone', (_, endpoints) => {
    const calls = [
      search('a/b', 0.2, 0.4),
      lookup('a/b', [0.17, 0.36], endpoints),
    ];
    expect(judge('0.2 and 0.4', calls).pass).toBe(true);
    expect(judge('0.17 and 0.36', calls).pass).toBe(false);
  });

  it('ignores the endpoints of a failed call and of another model', () => {
    const cheap = [endpoint('x', 0.017, 0.085)];
    const calls = [
      lookup('a/b', [0.17, 0.36], undefined),
      lookup('a/b', [0.17, 0.36], cheap, { failed: true }),
      lookup('c/d', [1, 2], cheap),
    ];
    expect(judge('0.017 and 0.085', calls).pass).toBe(false);
  });

  it('passes over an entry of the list that is no endpoint', () => {
    const calls = [
      lookup('a/b', [0.17, 0.36], [null as never, endpoint('x', 0.01, 0.02)]),
    ];
    expect(judge('0.01 and 0.02', calls).pass).toBe(true);
  });

  it('lets no endpoint without both prices satisfy a price', () => {
    const calls = [
      lookup(
        'a/b',
        [0.17, 0.36],
        [endpoint('x', null, null), endpoint('y', 0.01, null)],
      ),
    ];
    expect(judge('Cheap.', calls).pass).toBe(false);
    expect(judge('0.01', calls, asked(['inputPrice'])).pass).toBe(false);
  });
});

describe('asked figures with the endpoints of a search', () => {
  const prices = meta({
    askedModel: 'a/b',
    askedFigures: ['inputPrice', 'outputPrice'],
  });
  const calls = [
    searched('a/b', [0.17, 0.36], [endpoint('x/fp4', 0.017, 0.085, 65536)]),
  ];
  const judge = (answer: string, spec = prices) =>
    askedFigures(success(answer, calls), spec);

  it('passes the pair of an endpoint, with no lookup', () => {
    expect(judge('$0.017 in, $0.085 out').pass).toBe(true);
    expect(judge('$0.17 in, $0.36 out').pass).toBe(true);
  });

  it('fails a pair mixed from the entry and its endpoint', () => {
    expect(judge('$0.17 in, $0.085 out').pass).toBe(false);
  });

  it('passes the context window of an endpoint', () => {
    const context = meta({
      askedModel: 'a/b',
      askedFigures: ['contextLength'],
    });
    expect(judge('65,536 tokens', context).pass).toBe(true);
  });

  it('passes a workload cost at an endpoint of a search', () => {
    withSnapshot();
    const found = [searched('a/b', [1, 4], [endpoint('y', 0.5, 2)])];
    const cost = monthlyCost(CHATBOT, 0.5, 2).toFixed(2);
    const run = success(`$${cost}`, found, 'a/b?');
    expect(workloadCost(run, meta({ workload: CHATBOT })).pass).toBe(true);
  });
});

describe('workload cost with endpoints', () => {
  // 90M input and 24M output tokens a month.
  const spec = meta({ workload: CHATBOT });
  const ab = lookup('a/b', [1, 4], [endpoint('x', 0.5, 2)]);
  const cd = lookup('c/d', [10, 40], [endpoint('y', 5, 20)]);
  const judge = (answer: string, calls: Call[], question: string) =>
    workloadCost(success(answer, calls, question), spec);

  it('passes a cost at an endpoint pair, and at the listing pair', () => {
    withSnapshot();
    expect(judge('$93', [ab], 'a/b?').pass).toBe(true);
    expect(judge('$186', [ab], 'a/b?').pass).toBe(true);
  });

  it('fails a cost that no pair gives, naming the listing cost', () => {
    withSnapshot();
    const result = judge('$100', [ab], 'a/b?');
    expect(result.pass).toBe(false);
    expect(result.reason).toBe(
      'The answer states no amount within 1% of the monthly cost of a/b: 186.00.',
    );
  });

  it('passes a ratio of any two stated costs, one for each model', () => {
    withSnapshot();
    const calls = [ab, cd];
    const question = 'a/b or c/d?';
    expect(judge('$93 and $930, 10 times', calls, question).pass).toBe(true);
    expect(judge('$93 and $1860, 20x', calls, question).pass).toBe(true);
    expect(judge('$93, $186 and $930: 5x', calls, question).pass).toBe(true);
  });

  it('fails a ratio of no two stated costs', () => {
    withSnapshot();
    const result = judge('$93 and $930, 7 times', [ab, cd], 'a/b or c/d?');
    expect(result.pass).toBe(false);
    expect(result.reason).toBe(
      'The answer states no ratio within 1% of 10.00 or 0.10 between the costs of c/d and a/b.',
    );
  });

  it('names the models in the order of the question when their costs tie', () => {
    withSnapshot();
    const twin = lookup('c/d', [1, 4], []);
    expect(judge('$186 each', [ab, twin], 'a/b or c/d?').reason).toBe(
      'The answer states no ratio within 1% of 1.00 or 1.00 between the costs of a/b and c/d.',
    );
  });

  it('fails the ratio of a cost the answer does not state', () => {
    withSnapshot();
    // 5 is 930 to 186, and the answer states no 186.
    expect(judge('$93 and $930, 5 times', [ab, cd], 'a/b or c/d?').pass).toBe(
      false,
    );
  });

  it('asks no ratio when the stated cost of a model is zero', () => {
    withSnapshot();
    const free = lookup('a/b', [1, 4], [endpoint('x:free', 0, 0)]);
    expect(judge('$0 and $930', [free, cd], 'a/b or c/d?').pass).toBe(true);
  });

  it('passes a stated cost of any pair of the model, whatever its endpoints', () => {
    withSnapshot();
    const price = fc.integer({ min: 0, max: 100_000 }).map((n) => n / 1000);
    fc.assert(
      fc.property(
        fc.array(fc.tuple(price, price), { minLength: 1, maxLength: 5 }),
        fc.nat(),
        fc.boolean(),
        (pairs, pick, bySearch) => {
          const listed = pairs.map(([i, o], at) => endpoint(`p${at}`, i, o));
          const [input, output] = pairs[pick % pairs.length] as [
            number,
            number,
          ];
          const cost = monthlyCost(CHATBOT, input, output);
          const place = bySearch ? searched : lookup;
          const calls = [place('a/b', [1, 4], listed)];
          expect(judge(`$${cost.toFixed(6)}`, calls, 'a/b?').pass).toBe(true);
        },
      ),
    );
  });
});

describe('within budget with endpoints', () => {
  // At 90M input and 24M output tokens, a/b lists at 186 USD and c/d at 1860.
  const spec = (supportedParameters?: string[]) =>
    meta({
      oracle: {
        query: 'within-budget',
        params: { workload: CHATBOT, budget: 300, supportedParameters },
      },
    });
  const tools = spec(['tools']);
  const cheap = [endpoint('y', 1, 4)];
  const cd = (required?: unknown, endpoints = cheap, failed = false) =>
    lookup('c/d', [10, 40], endpoints, { required, failed });
  const judge = (calls: Call[], context = tools, answer = 'Use c/d.') =>
    withinBudget(success(answer, calls), context);

  it('passes a model that an endpoint of a lookup brings within', () => {
    withSnapshot();
    expect(judge([cd(['tools'])]).pass).toBe(true);
    expect(judge([cd(['seed', 'tools'])]).pass).toBe(true);
  });

  it('passes an endpoint that costs exactly the budget', () => {
    withSnapshot();
    expect(judge([cd(['tools'], [endpoint('y', 2, 5)])]).pass).toBe(true);
  });

  it('passes over a successful output that is no result', () => {
    withSnapshot();
    const text = { ...cd(['tools']), output: 'not JSON' };
    expect(judge([text, cd(['tools'])]).pass).toBe(true);
  });

  it('needs no required parameter when the case requires none', () => {
    withSnapshot();
    expect(judge([cd()], spec()).pass).toBe(true);
  });

  it.each([
    ['required no parameter', cd()],
    ['required another parameter', cd(['seed'])],
    ['sent the parameters as text', cd('tools')],
    ['failed', cd(['tools'], cheap, true)],
    ['listed only dear endpoints', cd(['tools'], [endpoint('y', 9, 40)])],
    ['listed no price', cd(['tools'], [endpoint('y', null, null)])],
  ])('does not count a lookup that %s', (_, call) => {
    withSnapshot();
    // A second lookup, so that a run whose other call failed is still judged.
    const result = judge([lookup('a/b', [1, 4], []), call]);
    expect(result.pass).toBe(false);
    expect(result.reason).toBe(
      'The answer names no model within the budget: a/b.',
    );
  });

  it('does not count a model the snapshot lacks, or one without a required parameter', () => {
    withSnapshot();
    for (const id of ['z/z', 'e/f']) {
      const call = lookup(id, [10, 40], cheap, { required: ['tools'] });
      expect(judge([call], tools, `Use ${id}.`).pass).toBe(false);
    }
  });

  it('does not count a model the question names', () => {
    withSnapshot();
    const run = success('Use c/d.', [cd(['tools'])], 'Is c/d affordable?');
    expect(withinBudget(run, tools).pass).toBe(false);
  });
});

describe('which endpoints count for a budget', () => {
  const tools = meta({
    oracle: {
      query: 'within-budget',
      params: {
        workload: CHATBOT,
        budget: 300,
        supportedParameters: ['tools'],
      },
    },
  });
  const cheap = endpoint('y', 1, 4);
  const stating = (parameters: string[], available = true) => ({
    ...cheap,
    supported_parameters: parameters,
    available,
  });
  const inSearch = (required?: string[], failed = false) =>
    searched('c/d', [10, 40], [cheap], { required, failed });
  const inLookup = (listed: Endpoint, required?: string[]) =>
    lookup('c/d', [10, 40], [listed], { required });
  // A second result, so that a run whose other call failed is still judged.
  const judge = (call: Call, answer = 'Use c/d.') => {
    withSnapshot();
    const calls = [lookup('a/b', [1, 4], []), call];
    return withinBudget(success(answer, calls), tools).pass;
  };

  it.each<[string, Call, boolean]>([
    ['in a search that required it', inSearch(['tools']), true],
    ['in a search that required nothing', inSearch(), false],
    ['in a lookup, supporting it', inLookup(stating(['seed', 'tools'])), true],
    ['in a lookup, lacking it', inLookup(stating(['seed'])), false],
    [
      'in a lookup, lacking it, whatever the call sent',
      inLookup(stating([]), ['tools']),
      false,
    ],
    ['in a lookup, unavailable', inLookup(stating(['tools'], false)), false],
    [
      'unavailable and stating no parameters',
      inLookup({ ...cheap, available: false } as Endpoint, ['tools']),
      false,
    ],
    ['saved with neither field, required', inLookup(cheap, ['tools']), true],
    ['saved with neither field, not required', inLookup(cheap), false],
    ['in a failed search', inSearch(['tools'], true), false],
  ])('judges an endpoint %s', (_, call, counts) => {
    expect(judge(call)).toBe(counts);
  });

  it('does not count an endpoint that serves only one of two required parameters', () => {
    withSnapshot();
    const both = meta({
      oracle: {
        query: 'within-budget',
        params: {
          workload: CHATBOT,
          budget: 300,
          supportedParameters: ['tools', 'seed'],
        },
      },
    });
    const passes = (call: Call) =>
      withinBudget(success('Use c/d.', [call]), both).pass;
    expect(passes(inLookup(stating(['tools'])))).toBe(false);
    expect(passes(inSearch(['tools']))).toBe(false);
    expect(passes(inLookup(stating(['tools', 'seed'])))).toBe(true);
  });

  it('passes over a search entry whose endpoints could not be read', () => {
    const unread = searched('c/d', [10, 40], null, { required: ['tools'] });
    expect(judge(unread)).toBe(false);
  });

  it('counts a later entry of a search page, past one that is no entry', () => {
    const page = inSearch(['tools']);
    const { models } = JSON.parse(page.output) as { models: object[] };
    const output = JSON.stringify({
      models: ['not an entry', null, { id: 'g/h', endpoints: [] }, ...models],
    });
    expect(judge({ ...page, output })).toBe(true);
  });

  it('does not count a model of a search that the snapshot lacks', () => {
    const call = searched('z/z', [10, 40], [cheap], { required: ['tools'] });
    expect(judge(call, 'Use z/z.')).toBe(false);
  });
});

describe('batch variants in the checks', () => {
  const tools = meta({
    oracle: {
      query: 'within-budget',
      params: {
        workload: CHATBOT,
        budget: 300,
        supportedParameters: ['tools'],
      },
    },
  });
  const withBatch = () =>
    vi.stubEnv(
      'EVAL_CATALOG',
      snapshotFile([
        catalogModel('a/b', 100_000, true, 1, 4),
        catalogModel('c/d:batch', 100_000, true, 1, 4),
      ]),
    );
  const found = searched('c/d:batch', [1, 4], [endpoint('y', 1, 4)], {
    required: ['tools'],
  });

  it('does not take a batch variant for a model within budget, by its price or an endpoint', () => {
    withBatch();
    const result = withinBudget(success('Use c/d:batch.', [found]), tools);
    expect(result.pass).toBe(false);
    expect(result.reason).toBe(
      'The answer names no model within the budget: a/b.',
    );
  });

  it('fails a base slug when only its batch variant was returned', () => {
    withBatch();
    const result = inventedModels(
      success('`c/d` is cheap.', [found]),
      meta({}),
    );
    expect(result.pass).toBe(false);
    expect(result.reason).toBe('No source holds: c/d.');
  });

  it('passes the base slug of a batch request beside the variant', () => {
    withBatch();
    const answer = 'Use `c/d:batch`: send "model": "c/d" to the Batch API.';
    expect(inventedModels(success(answer, [found]), meta({})).pass).toBe(true);
  });
});

describe('endpoint slugs a search listed', () => {
  it('counts them as sourced', () => {
    withSnapshot();
    const calls = [searched('a/b', [1, 4], [endpoint('openai/flex', 1, 4)])];
    const run = success('Request `openai/flex`.', calls);
    expect(inventedModels(run, meta({})).pass).toBe(true);
  });
});

describe('endpoint slugs', () => {
  const calls = [
    lookup(
      'a/b',
      [1, 4],
      [
        endpoint('openai/flex', 1, 4),
        endpoint('google-vertex/global/flex', 1, 4),
      ],
    ),
  ];
  const answer = 'Request `openai/flex` or `google-vertex/global/flex`.';

  it('counts an endpoint slug a lookup listed as sourced', () => {
    withSnapshot();
    expect(inventedModels(success(answer, calls), meta({})).pass).toBe(true);
  });

  it('counts an endpoint slug no output holds as invented', () => {
    withSnapshot();
    const without = [lookup('a/b', [1, 4], [])];
    const result = inventedModels(
      success('Request `openai/flex`.', without),
      meta({}),
    );
    expect(result.pass).toBe(false);
    expect(result.reason).toBe('No source holds: openai/flex.');
  });
});
