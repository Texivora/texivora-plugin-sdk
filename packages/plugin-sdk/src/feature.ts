import { z } from 'zod';
import { type CapabilityContract, permissionSchema } from './capability.js';
import { type Component, componentSchema } from './components.js';
import {
  type Contribution,
  checkContributions,
  type UsedPlugins,
  usesSchema,
} from './contributions.js';
import type { Condition, Onboarding } from './definition.js';
import { type PluginEdits, pluginEditsSchema } from './edits.js';
import { keySchema } from './key.js';
import { type Offer, offersSchema } from './offers.js';
import { type PluginBase, pluginBaseSchema } from './plugin-base.js';
import { RefusedContribution } from './refusal.js';
import { standardSchema } from './utils.js';

/** What a `feature` plugin declares: what it can do and how to set it up. */
export interface FeatureFields extends CapabilityContract {
  /** What others can build on, by their names. */
  offers?: Readonly<Record<string, Offer>>;
  /** Components that only this plugin uses, by their names. */
  components?: Readonly<Record<string, Component>>;
  /** The plugins it builds on, by names of its own. */
  uses?: UsedPlugins;
  /** What it puts in the placeholders of those plugins. */
  contributes?: readonly Contribution[];
  onboarding?: Onboarding;
}

/** A plugin that can do `Feature`: any, or exactly what it was defined with. */
export type FeaturePlugin<Feature extends FeatureFields = FeatureFields> =
  PluginBase & {
    type: 'feature';
    /** What `withEdits` lets change. Without it, nothing can. */
    edits?: PluginEdits;
  } & Feature;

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
  offers: offersSchema.optional(),
  components: z.record(keySchema, componentSchema).optional(),
  uses: usesSchema.optional(),
  // Checked with the placeholders it goes in, once the rest is.
  contributes: z.unknown().optional(),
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

type CheckedFeature = Omit<z.infer<typeof featureSchema>, 'contributes'> & {
  contributes?: readonly Contribution[];
};

export const featurePluginSchema = featureSchema
  .superRefine(({ about, components = {}, offers = {} }, context) => {
    const shared = Object.keys(components).find((name) =>
      Object.hasOwn(offers, name),
    );

    if (shared !== undefined) {
      context.addIssue({ code: 'custom', path: ['components', shared] });
    }

    const index =
      about?.sections?.findIndex(({ type }) => type === 'gallery') ?? -1;

    // A feature has no icons of its own to show.
    if (index >= 0) {
      context.addIssue({
        code: 'custom',
        path: ['about', 'sections', index, 'type'],
      });
    }
  })
  .transform(({ contributes, ...feature }, context): CheckedFeature => {
    if (contributes === undefined) {
      return feature;
    }

    try {
      return {
        ...feature,
        contributes: checkContributions(
          contributes,
          // Checked, but its type has `undefined` for what is left out.
          feature as FeaturePlugin,
        ),
      };
    } catch (error) {
      if (!(error instanceof RefusedContribution)) {
        throw error;
      }

      context.addIssue({ code: 'custom', path: error.path });

      return z.NEVER;
    }
  });
