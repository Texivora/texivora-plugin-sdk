import { z } from 'zod';
import { createSdkError } from './blueprint.js';

export class SetupFailedError extends createSdkError({
  code: 'setup_failed',
  family: 'onboarding',
})
  .defineContext(z.void())
  .implement(() => 'Setup failed. Review and retry.') {}
