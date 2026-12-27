import type { z } from 'zod';

/** The path of the field an issue is about, never its value. */
export function issueProperty(issue: z.core.$ZodIssue | undefined) {
  const field =
    issue?.code === 'unrecognized_keys' ? issue.keys.slice(0, 1) : [];

  return [...(issue?.path ?? []), ...field].map(String).join('.');
}
