import { z } from 'zod';
import { createSdkError } from './blueprint.js';

export class InvalidHandlersError extends createSdkError({
  code: 'invalid_handlers',
  family: 'definition',
})
  .defineContext(z.void())
  .implement(() => 'Handlers must exactly match declared capabilities') {}
