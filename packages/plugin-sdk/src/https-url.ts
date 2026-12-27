import { z } from 'zod';

/** An address that people can open to read more. */
export function httpsUrl(error?: string) {
  return z
    .url({ protocol: /^https$/, ...(error && { error }) })
    .trim()
    .max(500);
}
