import { z } from 'zod';
import { InvalidOrderError } from './errors/invalid-order.js';

const orderedSchema = z.strictObject({ order: z.number().optional() });

export type Ordered = z.infer<typeof orderedSchema>;

const conditionSchema = z.union([
  z.strictObject({ answer: z.string(), equals: z.string() }),
  z.strictObject({
    get all() {
      return z.array(conditionSchema).readonly();
    },
  }),
  z.strictObject({
    get any() {
      return z.array(conditionSchema).readonly();
    },
  }),
]);

export type Condition = z.infer<typeof conditionSchema>;

/** What options, prompts and steps share. */
const onboardingItemSchema = orderedSchema.extend({
  when: conditionSchema.optional(),
});

const optionSchema = onboardingItemSchema.extend({
  label: z.string(),
  default: z.boolean().optional(),
  disabled: z.string().optional(),
});

export type Option = z.infer<typeof optionSchema>;

const sourceSchema = z.strictObject({
  name: z.string(),
  dependsOn: z.array(z.string()).readonly().optional(),
});

export type Source = z.infer<typeof sourceSchema>;

const promptSchema = onboardingItemSchema.extend({
  label: z.string(),
  type: z.enum(['text', 'choice', 'resource']),
  required: z.boolean().optional(),
  sensitive: z.boolean().optional(),
  options: z.record(z.string(), optionSchema).readonly().optional(),
  source: sourceSchema.optional(),
});

export type Prompt = z.infer<typeof promptSchema>;

const promptsSchema = z.record(z.string(), promptSchema).readonly();

const stepSchema = onboardingItemSchema.extend({
  title: z.string(),
  prompts: promptsSchema,
});

export type Step = z.infer<typeof stepSchema>;

export const onboardingSchema = z.discriminatedUnion('mode', [
  z.strictObject({ mode: z.literal('form'), prompts: promptsSchema }),
  z.strictObject({
    mode: z.literal('steps'),
    steps: z.record(z.string(), stepSchema).readonly(),
  }),
]);

export type Onboarding = z.infer<typeof onboardingSchema>;

/** Declaration positions fill unspecified orders; ties retain declaration order. */
export function ordered<T extends Ordered>(items: Readonly<Record<string, T>>) {
  return Object.entries(items)
    .map(([id, value], index) => {
      if (value.order !== undefined && !Number.isFinite(value.order)) {
        throw new InvalidOrderError();
      }

      return { id, value, index, order: value.order ?? index };
    })
    .sort((a, b) => a.order - b.order || a.index - b.index);
}

export function matches(
  condition: Condition | undefined,
  answers: Readonly<Record<string, string>>,
): boolean {
  if (!condition) {
    return true;
  }

  if ('answer' in condition) {
    return answers[condition.answer] === condition.equals;
  }

  if ('all' in condition) {
    return condition.all.every((child) => matches(child, answers));
  }

  return condition.any.some((child) => matches(child, answers));
}
