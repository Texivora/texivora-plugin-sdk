import { z } from 'zod';

/** Starts with a letter, because an object moves numbers to its front. */
export const keySchema = z.string().regex(/^[a-z][a-z0-9]{0,39}$/i);
