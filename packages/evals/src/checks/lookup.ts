import { readCase } from './caseSpec.js';
import { matchesCount, matchesPrice } from './figures.js';
import {
  type ModelFigures,
  type ModelRecord,
  modelFigures,
  modelRecord,
} from './outputs.js';
import { type Check, fail, judgeable, pass } from './verdict.js';

/** wrong-search: the case asks about a model and no successful call returned it. */
export const askedModelFound: Check = (output, context) => {
  const run = judgeable(output);
  const { askedModel: asked } = readCase(context);
  if (!run || asked === undefined) return pass('Nothing to find.');
  return modelRecord(run.toolCalls, asked)
    ? pass(`A tool output holds ${asked}.`)
    : fail(`No tool output holds ${asked}.`);
};

const FIELDS = {
  inputPrice: 'promptPrice',
  outputPrice: 'completionPrice',
  contextLength: 'contextLength',
} as const;

type FigureName = keyof typeof FIELDS;

/** Whether the answer holds the price of that name in the record. A record without it asks nothing, as a price pair does of the context window. */
const holdsPrice = (
  record: ModelRecord,
  name: FigureName,
  answer: string,
): boolean => {
  const price = record[FIELDS[name]];
  return typeof price !== 'number' || matchesPrice(answer, price);
};

const holdsContext = (
  { record, contexts }: ModelFigures,
  answer: string,
): boolean =>
  record.contextLength === undefined ||
  contexts.some((context) => matchesCount(answer, context));

/**
 * The asked figures the answer lacks. The prices asked must all come from one
 * pair: the record's, or another the tools returned.
 */
const lacking = (
  figures: ModelFigures,
  names: readonly FigureName[],
  answer: string,
): string[] => {
  const onePair = figures.pairs.some((pair) =>
    names.every((name) => holdsPrice(pair, name, answer)),
  );
  return names.filter((name) =>
    name === 'contextLength'
      ? !holdsContext(figures, answer)
      : !onePair && !holdsPrice(figures.record, name, answer),
  );
};

/** wrong-value: the answer lacks a figure the tools hold for the asked model. */
export const askedFigures: Check = (output, context) => {
  const run = judgeable(output);
  const { askedModel, askedFigures: names } = readCase(context);
  if (!run || askedModel === undefined || names === undefined) {
    return pass('Nothing to compare.');
  }
  const figures = modelFigures(run.toolCalls, askedModel);
  if (!figures) return pass('Left to wrong-search.');
  const missing = lacking(figures, names, run.answer);
  return missing.length === 0
    ? pass('The answer holds every asked figure.')
    : fail(
        `The answer lacks the figure the tool returned: ${missing.join(', ')}.`,
      );
};
