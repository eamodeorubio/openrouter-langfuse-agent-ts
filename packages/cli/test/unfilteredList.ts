import nock from 'nock';
import { wholeCatalog } from './fixtures.js';

type Query = Record<string, unknown>;

/** Whether a query of the list endpoint reads the unfiltered list: every output modality, and nothing else but a page. */
export const isUnfilteredQuery = (query: Query): boolean =>
  query.output_modalities === 'all' &&
  Object.keys(query).every((name) =>
    ['output_modalities', 'offset', 'limit'].includes(name),
  );

/** Answers every read of the unfiltered list with these models, and records the queries it saw. */
export const serveUnfiltered = (models: object[]) => {
  const seen: Query[] = [];
  nock('https://openrouter.ai')
    .persist()
    .get('/api/v1/models')
    .query((query) => isUnfilteredQuery(query) && !!seen.push(query))
    .reply(200, wholeCatalog(models));
  return seen;
};
