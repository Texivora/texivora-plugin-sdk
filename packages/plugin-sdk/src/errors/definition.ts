import { createSdkError } from './blueprint.js';

import { contextSchema } from './schema.js';

import { messages } from './messages.js';

export type DefinitionErrorCode =
  | 'undeclared_permission'
  | 'invalid_schema'
  | 'invalid_handlers'
  | 'authored_identity'
  | 'invalid_order'
  | 'invalid_prompt_keys'
  | 'missing_source';

const DefinitionBase = createSdkError({ family: 'definition' })
  .defineContext(contextSchema)
  .implement(({ code }) => messages[code]);

export class DefinitionError extends DefinitionBase {
  constructor(readonly code: DefinitionErrorCode) {
    super({ code });
    this.name = 'DefinitionError';
  }

  toJSON() {
    return { name: this.name, code: this.code, message: this.message };
  }
}
