import { z } from 'zod';
import { createSdkError } from './blueprint.js';

export class UnusedPluginError extends createSdkError({
  code: 'unused_plugin',
  family: 'definition',
})
  .defineContext(z.object({ plugin: z.string(), caller: z.string() }))
  .implement(
    ({ plugin, caller }) => `${caller} does not have ${plugin} in its uses`,
  ) {}
