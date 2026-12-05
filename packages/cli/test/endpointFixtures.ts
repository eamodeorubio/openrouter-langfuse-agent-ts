import nock from 'nock';
import { recordedEndpoints } from './fixtures.js';

const template = recordedEndpoints.data.endpoints[0] as Record<
  string,
  unknown
> & { pricing: object };

export const perToken = (perMillion: number | null): string =>
  perMillion === null ? '-1' : (perMillion / 1e6).toFixed(12);

export interface GivenEndpoint {
  tier?: string | null;
  input?: number | null;
  output?: number | null;
  status?: number | undefined;
  parameters?: string[];
  context?: number;
  provider?: string;
}

/** An endpoint as the API gives it. */
export const apiEndpoint = (
  tag: string,
  {
    tier = null,
    input = 1,
    output = 1,
    status = 0,
    parameters = ['tools'],
    context = 1000,
    provider = 'Together',
  }: GivenEndpoint = {},
) => ({
  ...template,
  tag,
  service_tier: tier,
  status,
  supported_parameters: parameters,
  context_length: context,
  provider_name: provider,
  pricing: { prompt: perToken(input), completion: perToken(output) },
});

/** The reply of an endpoints read. */
export const endpointsReply = (endpoints: object[]) => ({
  data: { ...recordedEndpoints.data, endpoints },
});

/**
 * Answers every endpoints read with none, for a test that is about the models
 * of a search. Register it before the list reads: `nock` runs the query
 * predicate of an earlier interceptor even for another path.
 */
export const serveNoEndpoints = () =>
  nock('https://openrouter.ai')
    .persist()
    .get(/\/api\/v1\/models\/.+\/endpoints$/)
    .reply(200, endpointsReply([]));
