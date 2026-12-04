import { z } from 'zod';
import { createSdkError } from './blueprint.js';

export class InvalidOutputError extends createSdkError({
  code: 'invalid_output',
  family: 'capability',
})
  .defineContext(z.void())
  .implement(() => 'invalid_output') {}
