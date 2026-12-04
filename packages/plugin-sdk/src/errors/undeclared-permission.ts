import { z } from 'zod';
import { createSdkError } from './blueprint.js';

export class UndeclaredPermissionError extends createSdkError({
  code: 'undeclared_permission',
  family: 'definition',
})
  .defineContext(z.void())
  .implement(() => 'Capability references an undeclared permission') {}
