import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { run } from '../src/cli.js';
import { type FakeApi, startFakeApi } from './fakeApi.js';
import {
  contentChunk,
  recordedEndpoints,
  recordedModelsList,
  sseBody,
  toolRound,
  usageChunk,
  wholeCatalog,
} from './fixtures.js';

const SEARCH = { sort: 'newest', supported_parameters: ['tools'], limit: 2 };

describe('a question answered from one search', () => {
  let api: FakeApi;
  let emptyDir: string;

  beforeAll(async () => {
    api = await startFakeApi();
    emptyDir = await mkdtemp(join(tmpdir(), 'search-endpoints-cwd-'));
  });
  afterAll(async () => {
    await api.close();
    await rm(emptyDir, { recursive: true, force: true });
  });

  it('sends the model each model with every endpoint that matches the search, without a lookup', async () => {
    const models = recordedModelsList.data.slice(0, 2) as { id: string }[];
    api.reply(
      200,
      toolRound([
        { id: 'c1', name: 'search_models', arguments: JSON.stringify(SEARCH) },
      ]),
    );
    api.replyGet('/models', 200, { ...recordedModelsList, data: models });
    api.replyUnfiltered(200, wholeCatalog(models));
    const [first] = models;
    // The SDK escapes the colon of a variant.
    api.replyGet(
      `/models/${first?.id.replaceAll(':', '%3A')}/endpoints`,
      200,
      recordedEndpoints,
    );
    api.reply(200, sseBody(contentChunk('darkbloom/fp4'), usageChunk()));
    const nothing = { write: () => {} };

    const code = await run(
      ['-q', 'Cheapest models that can call tools?'],
      { OPENROUTER_API_KEY: 'sk-or-v1-marker', OPENROUTER_MODEL: 'env/model' },
      {
        serverURL: api.url,
        cwd: emptyDir,
        stdin: { isTTY: true, read: async () => '' },
        stdout: nothing,
        stderr: nothing,
      },
    );

    expect(code).toBe(0);
    const [, second] = api.sent.filter((sent) => sent.method === 'POST');
    const message = second?.body.messages?.find((m) => m.role === 'tool');
    const page = JSON.parse(String(message?.content));
    // Eleven endpoints: one is not available and one lacks tools. None is cut.
    expect(page.models[0].endpoint_count).toBe(9);
    expect(page.models[0].endpoints).toHaveLength(9);
    expect(page.models[0].endpoints[0]).toEqual({
      slug: 'darkbloom/fp4',
      service_tier: 'standard',
      prompt_price: 0.017,
      completion_price: 0.085,
      context_length: 131072,
    });
    expect(page.models[1]).toMatchObject({ endpoints: [], endpoint_count: 0 });
    expect(
      api.sent.filter((sent) => sent.path.endsWith('/endpoints')),
    ).toHaveLength(2);
  });
});
