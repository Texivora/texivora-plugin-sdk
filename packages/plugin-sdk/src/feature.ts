import { z } from 'zod';
import { actionSchema, querySchema } from './capability.js';
import { componentSchema } from './components.js';
import {
  type Contribution,
  checkContributions,
  type UsedPlugins,
  usesSchema,
} from './contributions.js';
import { onboardingSchema } from './definition.js';
import { pluginEditsSchema } from './edits.js';
import { keySchema } from './key.js';
import { pluginBaseSchema } from './plugin-base.js';
import { RefusedContribution } from './refusal.js';
import {
  type Placeholder,
  placeholderSchema,
  settingSchema,
} from './settings-and-placeholders.js';

const featureFieldsSchema = z.strictObject({
  /** What it can look up, by their names. */
  queries: z.record(keySchema, querySchema).readonly().optional(),
  /** What it can do, by their names. */
  actions: z.record(keySchema, actionSchema).readonly().optional(),
  /** What it can draw, by their names. */
  components: z.record(keySchema, componentSchema).readonly().optional(),
  /** Values that it owns and that other plugins can change, by their names. */
  settings: z.record(keySchema, settingSchema).readonly().optional(),
  onboarding: onboardingSchema.optional(),
});

/** What a `feature` plugin declares: what it can do and how to set it up. */
// An interface, because a plugin can use plugins and a type cannot name itself.
export interface FeatureFields extends z.infer<typeof featureFieldsSchema> {
  /** Where other plugins put things in, by their names. */
  placeholders?: Readonly<Record<string, Placeholder>> | undefined;
  /** The plugins it builds on, by names of its own. */
  uses?: UsedPlugins | undefined;
  /** What it puts in the placeholders of those plugins. */
  contributes?: readonly Contribution[] | undefined;
}

const featureBaseSchema = pluginBaseSchema.extend({
  type: z.literal('feature'),
  /** What `withEdits` lets change. Without it, nothing can. */
  edits: pluginEditsSchema.readonly().optional(),
});

/** A plugin that can do `Feature`: any, or exactly what it was defined with. */
export type FeaturePlugin<Feature extends FeatureFields = FeatureFields> =
  z.infer<typeof featureBaseSchema> & Feature;

const featureSchema = featureBaseSchema.extend({
  ...featureFieldsSchema.shape,
  placeholders: z.record(keySchema, placeholderSchema).readonly().optional(),
  uses: usesSchema.optional(),
  // Checked with the placeholders it goes in, once the rest is.
  contributes: z.unknown().optional(),
});

export const featurePluginSchema = featureSchema
  .superRefine((feature, context) => {
    const { about, queries, actions, components, placeholders, settings } =
      feature;
    const names = new Set<string>();

    // Each has one name, as plugins use them all the same way.
    for (const [field, parts = {}] of Object.entries({
      queries,
      actions,
      components,
      placeholders,
      settings,
    })) {
      for (const name of Object.keys(parts)) {
        if (names.has(name)) {
          context.addIssue({ code: 'custom', path: [field, name] });
        }

        names.add(name);
      }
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
  .transform(({ contributes, ...feature }, context): FeaturePlugin => {
    if (contributes === undefined) {
      return feature;
    }

    try {
      return {
        ...feature,
        contributes: checkContributions(contributes, feature),
      };
    } catch (error) {
      if (!(error instanceof RefusedContribution)) {
        throw error;
      }

      context.addIssue({
        code: 'custom',
        path: [...error.path],
        params: { cause: error.cause },
      });

      return z.NEVER;
    }
  });
