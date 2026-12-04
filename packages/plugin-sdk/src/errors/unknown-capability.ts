import { z } from 'zod';
import { createSdkError } from './blueprint.js';

export class UnknownCapabilityError extends createSdkError({
  code: 'unknown_capability',
  family: 'capability',
})
  .defineContext(z.void())
  .implement(() => 'unknown_capability') {}
