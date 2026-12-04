import { workloadCost as monthlyCost } from '../oracle/workload.js';
import { readCase } from './caseSpec.js';
import { matchesCost, matchesRatio } from './figures.js';
import { readModels } from './modelPrices.js';
import {
  type ModelFigures,
  modelFigures,
  type PricePair,
  pairOf,
} from './outputs.js';
import { type Check, fail, judgeable, pass } from './verdict.js';

const money = (value: number): string => value.toFixed(2);

/** The costs of a model: at the prices of its record, and those among all its pairs that the answer states. */
interface Costed {
  slug: string;
  listed: number;
  /** The ones the answer states. */
  stated: number[];
}

/** Why the answer states no ratio between the costs of two models, or nothing when it does or none can be asked. */
const ratioFault = (
  answer: string,
  first: Costed,
  second: Costed,
): string | undefined => {
  const pairs = first.stated.flatMap((a) =>
    second.stated.map((b) =>
      a >= b
        ? {
            dear: { slug: first.slug, cost: a },
            cheap: { slug: second.slug, cost: b },
          }
        : {
            dear: { slug: second.slug, cost: b },
            cheap: { slug: first.slug, cost: a },
          },
    ),
  );
  const comparable = pairs.filter(({ cheap }) => cheap.cost > 0);
  const [example] = comparable;
  if (!example) return undefined;
  const isStated = comparable.some(({ dear, cheap }) => {
    const ratio = dear.cost / cheap.cost;
    return matchesRatio(answer, ratio) || matchesRatio(answer, 1 / ratio);
  });
  if (isStated) return undefined;
  const { dear, cheap } = example;
  const ratio = dear.cost / cheap.cost;
  return `The answer states no ratio within 1% of ${money(ratio)} or ${money(1 / ratio)} between the costs of ${dear.slug} and ${cheap.slug}.`;
};

/** wrong-value: the answer lacks the monthly cost of a model, or the ratio of two costs. */
export const workloadCost: Check = (output, context) => {
  const run = judgeable(output);
  if (!run) return pass('Left to an earlier class.');
  const { workload } = readCase(context);
  if (!workload) return pass('No workload.');
  const { read, unread } = readModels(run.question, run.toolCalls);
  const costs: Costed[] = [];
  for (const [slug, record] of read) {
    const [own] = pairOf(record);
    if (!own) {
      return pass(
        `The tools returned no price for ${slug}: left to invented-data and wrong-value.`,
      );
    }
    const costAt = ({ promptPrice, completionPrice }: PricePair): number =>
      monthlyCost(workload, promptPrice, completionPrice);
    // A model that was read has figures.
    const { pairs } = modelFigures(run.toolCalls, slug) as ModelFigures;
    costs.push({
      slug,
      listed: costAt(own),
      stated: pairs.map(costAt).filter((cost) => matchesCost(run.answer, cost)),
    });
  }
  if (unread.length > 0) return pass('Left to wrong-search.');

  const missing = costs.filter(({ stated }) => stated.length === 0);
  if (missing.length > 0) {
    return fail(
      missing
        .map(
          ({ slug, listed }) =>
            `The answer states no amount within 1% of the monthly cost of ${slug}: ${money(listed)}.`,
        )
        .join(' '),
    );
  }
  const [first, second, third] = costs;
  if (first && second && !third) {
    const fault = ratioFault(run.answer, first, second);
    if (fault) return fail(fault);
  }
  return pass(
    `The answer states the monthly cost of every model: ${costs.map(({ stated }) => money(stated[0] as number)).join(', ')}.`,
  );
};
