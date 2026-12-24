import { z } from 'zod';

export const pluginName = z.string().trim().min(1).max(100);
