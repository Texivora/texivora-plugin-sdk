import { z } from 'zod';
import { createSdkError } from './blueprint.js';

export class UnknownPromptError extends createSdkError({
  code: 'unknown_prompt',
  family: 'onboarding',
})
  .defineContext(z.void())
  .implement(() => 'Unknown prompt') {}
