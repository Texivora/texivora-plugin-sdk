import { z } from 'zod';
import { createSdkError } from './blueprint.js';

export class InvalidPromptKeysError extends createSdkError({
  code: 'invalid_prompt_keys',
  family: 'definition',
})
  .defineContext(z.void())
  .implement(() => 'Prompt keys must be unique non-numeric identifiers') {}
