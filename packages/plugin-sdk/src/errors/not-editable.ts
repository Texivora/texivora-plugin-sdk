import { z } from 'zod';
import { createSdkError } from './blueprint.js';

export class NotEditableError extends createSdkError({
  code: 'not_editable',
  family: 'onboarding',
})
  .defineContext(z.void())
  .implement(() => 'Onboarding is not editable') {}
