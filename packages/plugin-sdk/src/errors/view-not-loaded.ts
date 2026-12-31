import { z } from 'zod';
import { createSdkError } from './blueprint.js';

/** Nothing is wrong with the plugin: its code could not be downloaded. */
export class ViewNotLoadedError extends createSdkError({
  code: 'view_not_loaded',
  family: 'definition',
})
  .defineContext(z.void())
  .implement(() => 'The code of a view could not be loaded') {}
