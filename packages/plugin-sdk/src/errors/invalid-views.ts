import { z } from 'zod';
import { createSdkError } from './blueprint.js';

export class InvalidViewsError extends createSdkError({
  code: 'invalid_views',
  family: 'definition',
})
  .defineContext(z.void())
  .implement(() => 'Views must exactly match declared components') {}
