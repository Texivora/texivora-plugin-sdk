import { createError, type CreateErrorConfig, type ErrorFamilyFactory } from '@jfdevelops/create-error';

import { familySchema, safeContext } from './schema.js';

const blueprint = {
  definition: familySchema,
  data: { property: 'context', resolve: ({ input }) => safeContext(input) },
  message: ({ data, implementation }) => implementation(data),
  properties: ({ definition }) => ({ family: definition.family }),
} as const satisfies CreateErrorConfig<typeof familySchema>;

export const createSdkError: ErrorFamilyFactory<typeof familySchema, typeof blueprint> = createError(blueprint);

export const SdkError: abstract new (...args: never[]) => Error = createSdkError.Error;
