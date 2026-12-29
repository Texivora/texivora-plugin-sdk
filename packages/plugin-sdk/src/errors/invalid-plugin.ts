import { z } from 'zod';
import { createSdkError } from './blueprint.js';

export class InvalidPluginError extends createSdkError({
  code: 'invalid_plugin',
  family: 'definition',
})
  .defineContext(
    z.object({
      property: z.string(),
      /** Its name, when it has one. */
      plugin: z.string().optional(),
    }),
  )
  .implement(
    ({ property, plugin }) =>
      `Invalid plugin${property && ` property: ${property}`}${plugin ? ` of ${plugin}` : ''}`,
  ) {}
