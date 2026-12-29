import { createError } from '@jfdevelops/create-error';
import { z } from 'zod';

export const createSdkError = createError({
  definition: z.object({
    code: z.enum([
      'invalid_request',
      'unknown_capability',
      'permission_denied',
      'invalid_input',
      'invalid_output',
      'execution_failed',
      'invalid_handlers',
      'authored_identity',
      'invalid_order',
      'invalid_plugin',
      'invalid_view',
      'invalid_views',
      'locked_field',
      'invalid_prompt_keys',
      'missing_host',
      'missing_source',
      'not_editable',
      'source_cycle',
      'unknown_prompt',
      'unused_plugin',
      'resolution_failed',
      'disposed',
      'incomplete',
      'setup_failed',
    ]),
    family: z.enum(['capability', 'definition', 'onboarding']),
  }),
  data: { property: 'context', resolve: ({ input }) => input },
  message: ({ data, implementation }) => implementation(data),
  properties: ({ definition }) => ({
    code: definition.code,
    family: definition.family,
  }),
  toJSON: (error) => ({
    name: error.name,
    code: error.code,
    message: error.message,
  }),
});

export const SdkError = createSdkError.Error;
