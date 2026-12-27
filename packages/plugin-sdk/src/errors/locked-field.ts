import { z } from 'zod';
import { createSdkError } from './blueprint.js';

export class LockedFieldError extends createSdkError({
  code: 'locked_field',
  family: 'definition',
})
  .defineContext(z.object({ property: z.string() }))
  .implement(
    ({ property }) => `This plugin does not let anyone change: ${property}`,
  ) {}
