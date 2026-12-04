import { z } from 'zod';
import { createSdkError } from './blueprint.js';

export class SourceCycleError extends createSdkError({
  code: 'source_cycle',
  family: 'onboarding',
})
  .defineContext(z.void())
  .implement(() => 'Source dependencies did not converge') {}
