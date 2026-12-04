import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { run } from '../src/cli.js';
import { type FakeApi, startFakeApi } from './fakeApi.js';
import {
  contentChunk,
  recordedEndpoints,
  recordedModel,
  sseBody,
  toolRound,
  usageChunk,
} from './fixtures.js';

const LOOKUP = {
  slug: 'openai/gpt-oss-20b',
  supported_parameters: ['tools'],
};

describe('a question about the price of one model', () => {
  let api: FakeApi;
  let emptyDir: string;

  beforeAll(async () => {
    api = await startFakeApi();
    emptyDir = await mkdtemp(join(tmpdir(), 'endpoints-cwd-'));
  });
  afterAll(async () => {
    await api.close();
    await rm(emptyDir, { recursive: true, force: true });
  });

  it('sends the model the cheapest endpoints that support what it needs, each with the slug to request it', async () => {
    api.reply(
      200,
      toolRound([
        { id: 'c1', name: 'get_model', arguments: JSON.stringify(LOOKUP) },
      ]),
    );
    api.replyGet('/model/openai/gpt-oss-20b', 200, recordedModel);
    api.replyGet(
      '/models/openai/gpt-oss-20b/endpoints',
      200,
      recordedEndpoints,
    );
    api.reply(200, sseBody(contentChunk('darkbloom/fp4'), usageChunk()));
    const nothing = { write: () => {} };

    const code = await run(
      ['-q', 'What does gpt-oss-20b cost with tools?'],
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
    const result = JSON.parse(String(message?.content));
    expect(
      result.endpoints.map((endpoint: { slug: string }) => endpoint.slug),
    ).toEqual([
      'darkbloom/fp4',
      'akashml/fp4',
      'coreweave/fp4',
      'deepinfra/bf16',
      'parasail/fp4',
    ]);
    expect(result.endpoints[0]).toEqual({
      slug: 'darkbloom/fp4',
      service_tier: 'standard',
      prompt_price: 0.017,
      completion_price: 0.085,
      context_length: 131072,
    });
    // Eleven endpoints: one is not available and one lacks tools.
    expect(result.endpoint_count).toBe(9);
    expect(result.pricing.prompt).toBe(0.018);
  });
});
