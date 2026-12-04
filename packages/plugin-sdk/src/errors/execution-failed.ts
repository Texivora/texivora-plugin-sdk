import { z } from 'zod';
import { createSdkError } from './blueprint.js';

export class ExecutionFailedError extends createSdkError({
  code: 'execution_failed',
  family: 'capability',
})
  .defineContext(z.void())
  .implement(() => 'execution_failed') {}
