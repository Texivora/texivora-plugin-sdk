import { createSdkError } from './blueprint.js';
import { messages } from './messages.js';
import { contextSchema } from './schema.js';

export type CapabilityErrorCode =
  | 'invalid_request'
  | 'unknown_capability'
  | 'permission_denied'
  | 'invalid_input'
  | 'invalid_output'
  | 'execution_failed';

const CapabilityBase = createSdkError({ family: 'capability' })
  .defineContext(contextSchema)
  .implement(({ code }) => messages[code]);

export class CapabilityError extends CapabilityBase {
  constructor(readonly code: CapabilityErrorCode) {
    super({ code });
    this.name = 'CapabilityError';
  }

  toJSON() {
    return { name: this.name, code: this.code, message: this.message };
  }
}
