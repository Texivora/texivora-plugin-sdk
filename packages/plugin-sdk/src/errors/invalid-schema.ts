import { z } from 'zod';
import { createSdkError } from './blueprint.js';

export class InvalidSchemaError extends createSdkError({
  code: 'invalid_schema',
  family: 'definition',
})
  .defineContext(z.void())
  .implement(() => 'Capabilities require Standard Schema v1 validators') {}
