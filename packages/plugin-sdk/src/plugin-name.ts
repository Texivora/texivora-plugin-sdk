import { z } from 'zod';

const pluginName = z.string().trim().min(1).max(100);
export const pluginNameSchema = z.strictObject({
  name: pluginName,
});
