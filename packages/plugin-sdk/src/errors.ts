import { createError } from '@jfdevelops/create-error';

import type { StandardSchemaV1 } from '@standard-schema/spec';

const messages = {
  invalid_request: 'invalid_request',
  unknown_capability: 'unknown_capability',
  permission_denied: 'permission_denied',
  invalid_input: 'invalid_input',
  invalid_output: 'invalid_output',
  execution_failed: 'execution_failed',
  undeclared_permission: 'Capability references an undeclared permission',
  invalid_schema: 'Capabilities require Standard Schema v1 validators',
  invalid_handlers: 'Handlers must exactly match declared capabilities',
  authored_identity: 'Registry identity is not part of plugin definitions',
  invalid_order: 'Order must be finite',
  invalid_prompt_keys: 'Prompt keys must be unique non-numeric identifiers',
  missing_source: 'Resource prompts require a source',
  not_editable: 'Onboarding is not editable',
  source_cycle: 'Source dependencies did not converge',
  unknown_prompt: 'Unknown prompt',
  resolution_failed: 'Unable to resolve setup',
  disposed: 'Onboarding was disposed before setup could be applied',
  incomplete: 'Complete the available prompts before submitting',
  setup_failed: 'Setup failed. Review and retry.',
} as const;

type SdkErrorCode = keyof typeof messages;
export type CapabilityErrorCode =
  'invalid_request' | 'unknown_capability' | 'permission_denied' | 'invalid_input' | 'invalid_output' | 'execution_failed';
export type DefinitionErrorCode =
  | 'undeclared_permission'
  | 'invalid_schema'
  | 'invalid_handlers'
  | 'authored_identity'
  | 'invalid_order'
  | 'invalid_prompt_keys'
  | 'missing_source';
export type OnboardingErrorCode =
  'not_editable' | 'source_cycle' | 'unknown_prompt' | 'resolution_failed' | 'disposed' | 'incomplete' | 'setup_failed';

const familySchema: StandardSchemaV1<{ family: string }> = {
  '~standard': {
    version: 1,
    vendor: 'texivora',
    validate(value) {
      if (typeof value === 'object' && value !== null && 'family' in value && typeof value.family === 'string') {
        return { value: { family: value.family } };
      }

      return { issues: [{ message: 'Expected an error family' }] };
    },
  },
};

function safeContext(input: object) {
  if (!('code' in input) || typeof input.code !== 'string' || !Object.hasOwn(messages, input.code)) {
    throw new TypeError('Invalid SDK error code');
  }

  return { code: input.code as SdkErrorCode };
}

const createSdkError = createError({
  definition: familySchema,
  data: { property: 'context', resolve: ({ input }) => safeContext(input) },
  message: ({ data, implementation }) => implementation(data),
  properties: ({ definition }) => ({ family: definition.family }),
});

const contextSchema: StandardSchemaV1<{ code: SdkErrorCode }> = {
  '~standard': {
    version: 1,
    vendor: 'texivora',
    validate(value) {
      if (typeof value === 'object' && value !== null) {
        try {
          return { value: safeContext(value) };
        } catch {
          return { issues: [{ message: 'Invalid SDK error code' }] };
        }
      }

      return { issues: [{ message: 'Invalid SDK error context' }] };
    },
  },
};

export const SdkError: abstract new (...args: never[]) => Error = createSdkError.Error;

interface SdkErrorInstance extends Error {
  readonly family: string;
  readonly context: { code: SdkErrorCode };
}

type ErrorConstructor = new (context: { code: SdkErrorCode }) => SdkErrorInstance;

const CapabilityBase: ErrorConstructor = createSdkError({ family: 'capability' })
  .defineContext(contextSchema)
  .implement(({ code }) => messages[code]);
const DefinitionBase: ErrorConstructor = createSdkError({ family: 'definition' })
  .defineContext(contextSchema)
  .implement(({ code }) => messages[code]);
const OnboardingBase: ErrorConstructor = createSdkError({ family: 'onboarding' })
  .defineContext(contextSchema)
  .implement(({ code }) => messages[code]);

/** Contains only a safe code, fixed message and family; never retains the original cause. */
export class CapabilityError extends CapabilityBase {
  constructor(readonly code: CapabilityErrorCode) {
    super({ code });
    this.name = 'CapabilityError';
  }

  toJSON() {
    return { name: this.name, code: this.code, message: this.message };
  }
}

export class DefinitionError extends DefinitionBase {
  constructor(readonly code: DefinitionErrorCode) {
    super({ code });
    this.name = 'DefinitionError';
  }

  toJSON() {
    return { name: this.name, code: this.code, message: this.message };
  }
}

export class OnboardingError extends OnboardingBase {
  constructor(readonly code: OnboardingErrorCode) {
    super({ code });
    this.name = 'OnboardingError';
  }

  toJSON() {
    return { name: this.name, code: this.code, message: this.message };
  }
}
