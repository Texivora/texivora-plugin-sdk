import { z } from 'zod';
import { createSdkError } from './blueprint.js';

export class DisposedError extends createSdkError({
  code: 'disposed',
  family: 'onboarding',
})
  .defineContext(z.void())
  .implement(() => 'Onboarding was disposed before setup could be applied') {}
