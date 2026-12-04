import { z } from 'zod';
import { createSdkError } from './blueprint.js';

export class MissingSourceError extends createSdkError({
  code: 'missing_source',
  family: 'definition',
})
  .defineContext(z.void())
  .implement(() => 'Resource prompts require a source') {}
