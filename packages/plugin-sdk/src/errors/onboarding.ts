import { createSdkError } from './blueprint.js';
import { messages } from './messages.js';
import { contextSchema } from './schema.js';

export type OnboardingErrorCode =
  | 'not_editable'
  | 'source_cycle'
  | 'unknown_prompt'
  | 'resolution_failed'
  | 'disposed'
  | 'incomplete'
  | 'setup_failed';

const OnboardingBase = createSdkError({ family: 'onboarding' })
  .defineContext(contextSchema)
  .implement(({ code }) => messages[code]);

export class OnboardingError extends OnboardingBase {
  constructor(readonly code: OnboardingErrorCode) {
    super({ code });
    this.name = 'OnboardingError';
  }

  toJSON() {
    return { name: this.name, code: this.code, message: this.message };
  }
}
