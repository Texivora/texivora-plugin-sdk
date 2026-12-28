import type { StandardSchemaV1 } from '@standard-schema/spec';
import { z } from 'zod';
import { type CapabilityContract, permissionSchema } from './capability.js';
import type { Condition, Onboarding } from './definition.js';
import { type PluginEdits, pluginEditsSchema } from './edits.js';
import { type ElementAction, elementActionsSchema } from './element-actions.js';
import { type PluginBase, pluginBaseSchema } from './plugin-base.js';

/** What a `feature` plugin declares: what it can do and how to set it up. */
export interface FeatureFields extends CapabilityContract {
  /** What elements of a page can do with it, by a name of your own. */
  elementActions?: Readonly<Record<string, ElementAction>>;
  onboarding?: Onboarding;
}

/** A plugin that can do `Feature`: any, or exactly what it was defined with. */
export type FeaturePlugin<Feature extends FeatureFields = FeatureFields> =
  PluginBase & {
    type: 'feature';
    /** What `withEdits` lets change. Without it, nothing can. */
    edits?: PluginEdits;
  } & Feature;

const standardSchema = z.custom<StandardSchemaV1>((value) => {
  const standard = (value as StandardSchemaV1 | undefined)?.['~standard'];

  return standard?.version === 1 && typeof standard.validate === 'function';
});

const capability = z.strictObject({
  description: z.string().optional(),
  permission: permissionSchema,
  input: standardSchema.optional(),
  output: standardSchema,
});

const permission = z.strictObject({ description: z.string() });

const condition: z.ZodType<Condition> = z.lazy(() =>
  z.union([
    z.strictObject({ answer: z.string(), equals: z.string() }),
    z.strictObject({ all: z.array(condition) }),
    z.strictObject({ any: z.array(condition) }),
  ]),
);

/** What options, prompts and steps share. */
const onboardingItemSchema = z.strictObject({
  order: z.number().optional(),
  when: condition.optional(),
});

const option = onboardingItemSchema.extend({
  label: z.string(),
  default: z.boolean().optional(),
  disabled: z.string().optional(),
});

const prompt = onboardingItemSchema.extend({
  label: z.string(),
  type: z.enum(['text', 'choice', 'resource']),
  required: z.boolean().optional(),
  sensitive: z.boolean().optional(),
  options: z.record(z.string(), option).optional(),
  source: z
    .strictObject({
      name: z.string(),
      dependsOn: z.array(z.string()).optional(),
    })
    .optional(),
});

const prompts = z.record(z.string(), prompt);

const step = onboardingItemSchema.extend({
  title: z.string(),
  prompts,
});

const featureSchema = pluginBaseSchema.extend({
  type: z.literal('feature'),
  edits: pluginEditsSchema.optional(),
  permissions: z
    .strictObject({ read: permission.optional(), write: permission.optional() })
    .optional(),
  queries: z.record(z.string(), capability).optional(),
  actions: z.record(z.string(), capability).optional(),
  elementActions: elementActionsSchema.optional(),
  onboarding: z
    .discriminatedUnion('mode', [
      z.strictObject({ mode: z.literal('form'), prompts }),
      z.strictObject({
        mode: z.literal('steps'),
        steps: z.record(z.string(), step),
      }),
    ])
    .optional(),
});

export const featurePluginSchema = featureSchema.superRefine(
  ({ about }, context) => {
    const index =
      about?.sections?.findIndex(({ type }) => type === 'gallery') ?? -1;

    // A feature has no icons of its own to show.
    if (index >= 0) {
      context.addIssue({
        code: 'custom',
        path: ['about', 'sections', index, 'type'],
      });
    }
  },
);
