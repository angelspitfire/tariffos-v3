import { inngest } from '@tariffos/runtime';
import { serve } from 'inngest/next';
import { syncBcvRatesFn } from '@/lib/inngest/bcv-sync';
import { inngestFunctions } from '@/lib/inngest/functions';

export const { GET, POST, PUT } = serve({
  client: inngest,
  functions: [...inngestFunctions, syncBcvRatesFn],
});
