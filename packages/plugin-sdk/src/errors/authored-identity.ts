import { z } from 'zod';
import { createSdkError } from './blueprint.js';

export class AuthoredIdentityError extends createSdkError({
  code: 'authored_identity',
  family: 'definition',
})
  .defineContext(z.void())
  .implement(() => 'Registry identity is not part of plugin definitions') {}
