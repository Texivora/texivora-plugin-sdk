import { z } from 'zod';
import { messages } from './messages.js';

export type SdkErrorCode = keyof typeof messages;

export const familySchema = z.object({
  family: z.enum(['capability', 'definition', 'onboarding']),
});
export const contextSchema = z.object({
  code: z.enum(Object.keys(messages) as SdkErrorCode[]),
});

export function safeContext(input: object) {
  const result = contextSchema.safeParse(input);

  if (!result.success) {
    throw new TypeError('Invalid SDK error code');
  }

  return result.data;
}
