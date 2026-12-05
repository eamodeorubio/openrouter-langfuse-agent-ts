import { describe, expect, it } from 'vitest';
import { INSTRUCTIONS } from '../src/instructions.js';
import { DEFAULT_MIX } from '../src/tools/priceSort.js';

describe('the system message', () => {
  it.each([
    ['the job', /OpenRouter/],
    ['cost against need', /cost-effective/],
    ['the unit of every price', /USD per million tokens/],
    ['tools before memory', /Never answer from memory/],
    ['independent calls together', /call the tools together/],
    ['arithmetic goes to the calculator', /arithmetic with the calculate tool/],
    [
      'to show the formula and result of a cost',
      /show the formula and its result/,
    ],
  ])('tells the model %s', (_what, pattern) => {
    expect(INSTRUCTIONS).toMatch(pattern);
  });

  it('says what to assume for a question about the cheapest model that gives no usage', () => {
    expect(INSTRUCTIONS).toMatch(/says nothing about usage/);
    expect(INSTRUCTIONS).toMatch(/blend of/);
    expect(INSTRUCTIONS).toMatch(/three input tokens for every output token/);
    expect(INSTRUCTIONS).toMatch(/unless the user says otherwise/);
    expect(INSTRUCTIONS).toMatch(/say which mix you assumed/);
  });

  it('assumes the mix that the blended sorts use when they get none, so the model and the tool agree', () => {
    const words: Record<number, string> = { 3: 'three' };
    expect(INSTRUCTIONS).toContain(
      `${words[DEFAULT_MIX]} input tokens for every output token`,
    );
  });

  it('lets one price alone decide when only that price matters', () => {
    expect(INSTRUCTIONS).toMatch(/one price alone matters/);
    expect(INSTRUCTIONS).toMatch(/rank by that price alone/);
    expect(INSTRUCTIONS).toMatch(/input for a long prompt/);
  });

  it.each([
    ['what a batch variant is', 'slug ends in `:batch` is a batch variant'],
    [
      'where its prices apply',
      'prices apply only to requests sent through the Batch API',
    ],
    [
      'when it answers',
      'answers later, usually within 24 hours and with some providers within a few days, and does not stream',
    ],
    [
      'that its endpoints are batch endpoints, whatever they say',
      'All its endpoints are batch endpoints, whatever tier they show, `standard` included',
    ],
    ['to keep the suffix', 'Write the slug of a batch variant with its suffix'],
    [
      'not to pass its price off',
      'Never state its price as the price of another model or of a live request',
    ],
    [
      'not to recommend it to a user who waits',
      'do not recommend it where someone waits for the answer',
    ],
    [
      'when to offer it',
      'When the user says the work can wait, you may offer a batch variant beside the price of a live request',
    ],
    ['not to recommend it otherwise', 'Otherwise, do not recommend one'],
    [
      'to name the price whenever it states one',
      'Whenever you state the price of a batch variant, say that it is a batch price',
    ],
    ['the address of a batch', 'POST https://openrouter.ai/api/v1/batches'],
    ['the model of a batch', '"model" set to the slug without the suffix'],
    [
      'how to pin an endpoint of a batch',
      'to pin an endpoint, "provider": {"only": ["<slug>"]} beside "model"',
    ],
    [
      'that this replaces the request of a live endpoint',
      'and show its request in place of the request of a live endpoint',
    ],
  ])('tells the model %s', (_what, words) => {
    expect(INSTRUCTIONS).toContain(words);
  });

  // The evals treat the text before the first blank line as public.
  it('opens with the role alone, and keeps every rule after a blank line', () => {
    const [role, rules] = INSTRUCTIONS.split('\n\n');
    expect(role).toMatch(/^You are an assistant/);
    expect(role).not.toContain('\n');
    // A rule added to this paragraph would go unchecked: extending it is a decision.
    expect(role).toMatch(/not the best model at any price\.$/);
    expect(rules).toMatch(/^Rules:\n- /);
  });

  it('names no catalog tool, so it stays true whichever of them are offered', () => {
    expect(INSTRUCTIONS).not.toMatch(/get_model|search_models/);
  });
});
