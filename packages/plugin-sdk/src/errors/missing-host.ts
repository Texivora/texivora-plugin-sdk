import { z } from 'zod';
import { createSdkError } from './blueprint.js';

export class MissingHostError extends createSdkError({
  code: 'missing_host',
  family: 'definition',
})
  .defineContext(z.void())
  .implement(() => 'Plugins need a PluginHost around them') {}
