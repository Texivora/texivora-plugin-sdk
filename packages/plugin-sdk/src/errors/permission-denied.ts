import { z } from 'zod';
import { createSdkError } from './blueprint.js';

export class PermissionDeniedError extends createSdkError({
  code: 'permission_denied',
  family: 'capability',
})
  .defineContext(z.void())
  .implement(() => 'permission_denied') {}
