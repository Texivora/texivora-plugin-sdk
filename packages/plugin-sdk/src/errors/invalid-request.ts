import { z } from 'zod';
import { createSdkError } from './blueprint.js';

export class InvalidRequestError extends createSdkError({
  code: 'invalid_request',
  family: 'capability',
})
  .defineContext(z.void())
  .implement(() => 'invalid_request') {}
