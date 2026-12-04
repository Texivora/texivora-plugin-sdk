import { z } from 'zod';
import { createSdkError } from './blueprint.js';

export class IncompleteError extends createSdkError({
  code: 'incomplete',
  family: 'onboarding',
})
  .defineContext(z.void())
  .implement(() => 'Complete the available prompts before submitting') {}
