import type { StandardSchemaV1 } from '@standard-schema/spec';
import { z } from 'zod';
import { type CapabilityContract, permissionSchema } from './capability.js';
import type { Condition, Onboarding } from './definition.js';
import { pluginName } from './plugin-name.js';

/** What a `feature` plugin declares: what it can do and how to set it up. */
export interface FeatureFields extends CapabilityContract {
  onboarding?: Onboarding;
}

const standardSchema = z.custom<StandardSchemaV1>((value) => {
  const standard = (value as StandardSchemaV1 | undefined)?.['~standard'];

  return standard?.version === 1 && typeof standard.validate === 'function';
});

const capability = z
  .object({
    description: z.string().optional(),
    permission: permissionSchema,
    input: standardSchema.optional(),
    output: standardSchema,
  })
  .strict();

const permission = z.object({ description: z.string() }).strict();

const condition: z.ZodType<Condition> = z.lazy(() =>
  z.union([
    z.object({ answer: z.string(), equals: z.string() }).strict(),
    z.object({ all: z.array(condition) }).strict(),
    z.object({ any: z.array(condition) }).strict(),
  ]),
);

const option = z
  .object({
    order: z.number().optional(),
    label: z.string(),
    default: z.boolean().optional(),
    when: condition.optional(),
    disabled: z.string().optional(),
  })
  .strict();

const prompt = z
  .object({
    order: z.number().optional(),
    label: z.string(),
    type: z.enum(['text', 'choice', 'resource']),
    required: z.boolean().optional(),
    sensitive: z.boolean().optional(),
    when: condition.optional(),
    options: z.record(z.string(), option).optional(),
    source: z
      .object({
        name: z.string(),
        dependsOn: z.array(z.string()).optional(),
      })
      .strict()
      .optional(),
  })
  .strict();

const prompts = z.record(z.string(), prompt);

const step = z
  .object({
    order: z.number().optional(),
    title: z.string(),
    when: condition.optional(),
    prompts,
  })
  .strict();

export const featurePluginSchema = z
  .object({
    type: z.literal('feature'),
    name: pluginName,
    permissions: z
      .object({ read: permission.optional(), write: permission.optional() })
      .strict()
      .optional(),
    queries: z.record(z.string(), capability).optional(),
    actions: z.record(z.string(), capability).optional(),
    onboarding: z
      .discriminatedUnion('mode', [
        z.object({ mode: z.literal('form'), prompts }).strict(),
        z
          .object({
            mode: z.literal('steps'),
            steps: z.record(z.string(), step),
          })
          .strict(),
      ])
      .optional(),
  })
  .strict();
