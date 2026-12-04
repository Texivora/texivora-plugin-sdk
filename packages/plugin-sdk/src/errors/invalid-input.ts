import { z } from 'zod';
import { createSdkError } from './blueprint.js';

export class InvalidInputError extends createSdkError({
  code: 'invalid_input',
  family: 'capability',
})
  .defineContext(z.void())
  .implement(() => 'invalid_input') {}
