import { z } from 'zod';
import { createSdkError } from './blueprint.js';

export class InvalidPluginError extends createSdkError({
  code: 'invalid_plugin',
  family: 'definition',
})
  .defineContext(z.object({ property: z.string() }))
  .implement(({ property }) =>
    property ? `Invalid plugin property: ${property}` : 'Invalid plugin',
  ) {}
