import { z } from 'zod';
import { createSdkError } from './blueprint.js';

export class InvalidPropertyError extends createSdkError({
  code: 'invalid_property',
  family: 'definition',
})
  .defineContext(z.object({ property: z.enum(['permission']) }))
  .implement(({ property }) => `Invalid ${property} property`) {}
