import { z } from 'zod';
import { createSdkError } from './blueprint.js';

export class InvalidViewError extends createSdkError({
  code: 'invalid_view',
  family: 'definition',
})
  .defineContext(z.object({ property: z.string() }))
  .implement(({ property }) => `Invalid view property: ${property}`) {}
