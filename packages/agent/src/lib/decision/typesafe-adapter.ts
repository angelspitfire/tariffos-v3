import { choice, TypeSafeClient } from '@typesafe-ai/sdk';
import type {
  ComplianceChoiceAnswer,
  ComplianceChoicePrompt,
  DecisionProvider,
  MultiChoiceAnswers,
  MultiChoicePrompt,
} from './provider.js';

/** TypeSafe Jev decision provider — encapsulates `@typesafe-ai/sdk`. */
function createTypesafeProvider(): DecisionProvider {
  let client: TypeSafeClient | null = null;

  function getClient(): TypeSafeClient {
    if (!client) {
      const apiKey = process.env.TYPESAFE_API_KEY;
      if (!apiKey) {
        throw new Error(
          'TYPESAFE_API_KEY is not set. Populate it in .env.local — TypeSafe judgments refuse to run without a key.',
        );
      }
      client = new TypeSafeClient({ apiKey });
    }
    return client;
  }

  const classifyChoice = async (
    input: ComplianceChoicePrompt,
  ): Promise<ComplianceChoiceAnswer> => {
    const result = await getClient().systemOne({
      state: input.state,
      questions: {
        classification: choice(input.prompt, input.categories),
      },
    });
    const answer = result.answers.classification as
      | { choice?: string; confidence?: number }
      | undefined;
    const hasValidChoice = Boolean(answer?.choice && Object.hasOwn(input.categories, answer.choice));
    const fallback = Object.hasOwn(input.categories, 'allowed')
      ? 'allowed'
      : (Object.keys(input.categories)[0] ?? 'allowed');
    return {
      choice: hasValidChoice ? answer!.choice! : fallback,
      confidence: hasValidChoice && typeof answer?.confidence === 'number' ? answer.confidence : 0,
    };
  };

  const classifyMultiChoice = async (
    input: MultiChoicePrompt,
  ): Promise<MultiChoiceAnswers> => {
    const questions = Object.fromEntries(
      Object.entries(input.questions).map(([key, q]) => [key, choice(q.prompt, q.categories)]),
    );
    const result = await getClient().systemOne({
      state: input.state,
      questions,
    });
    const out: MultiChoiceAnswers = {};
    for (const [key, q] of Object.entries(input.questions)) {
      const answer = result.answers[key] as
        | { choice?: string; confidence?: number }
        | undefined;
      const fallback = Object.hasOwn(q.categories, 'allowed')
        ? 'allowed'
        : (Object.keys(q.categories)[0] ?? '');
      const hasValidChoice = Boolean(answer?.choice && Object.hasOwn(q.categories, answer.choice));
      out[key] = {
        choice: hasValidChoice ? answer!.choice! : fallback,
        confidence: hasValidChoice && typeof answer?.confidence === 'number' ? answer.confidence : 0,
      };
    }
    return out;
  };

  return {
    name: 'typesafe-jev',
    classifyChoice,
    classifyMultiChoice,
  };
}

let cached: DecisionProvider | null = null;

export function typesafeProvider(): DecisionProvider {
  if (!cached) {
    cached = createTypesafeProvider();
  }
  return cached;
}
