import { z } from 'zod';
import { createSdkError } from './blueprint.js';

export class ResolutionFailedError extends createSdkError({
  code: 'resolution_failed',
  family: 'onboarding',
})
  .defineContext(z.void())
  .implement(() => 'Unable to resolve setup') {}
