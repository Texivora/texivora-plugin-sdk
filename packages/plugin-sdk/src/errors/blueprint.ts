import { createError } from '@jfdevelops/create-error';

import { familySchema, safeContext } from './schema.js';

export const createSdkError = createError({
  definition: familySchema,
  data: { property: 'context', resolve: ({ input }) => safeContext(input) },
  message: ({ data, implementation }) => implementation(data),
  properties: ({ definition }) => ({ family: definition.family }),
});

export const SdkError = createSdkError.Error;
