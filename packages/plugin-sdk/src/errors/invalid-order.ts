import { z } from 'zod';
import { createSdkError } from './blueprint.js';

export class InvalidOrderError extends createSdkError({
  code: 'invalid_order',
  family: 'definition',
})
  .defineContext(z.void())
  .implement(() => 'Order must be finite') {}
