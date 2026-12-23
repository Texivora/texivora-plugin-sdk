import { z } from 'zod';
import { createSdkError } from './blueprint.js';

export class InvalidContributionError extends createSdkError({
  code: 'invalid_contribution',
  family: 'definition',
})
  .defineContext(z.object({ contribution: z.string() }))
  .implement(({ contribution }) => `Invalid ${contribution} contribution`) {}
