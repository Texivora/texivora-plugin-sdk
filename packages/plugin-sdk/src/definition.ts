import type { CapabilityContract } from './capability.js';
import { assertContract } from './capability.js';
import { assertContributions, type Contributions } from './contributions.js';
import { AuthoredIdentityError } from './errors/authored-identity.js';
import { InvalidOrderError } from './errors/invalid-order.js';

export interface Ordered {
  order?: number;
}

export type Condition =
  | { answer: string; equals: string }
  | { all: readonly Condition[] }
  | { any: readonly Condition[] };

export interface Option extends Ordered {
  label: string;
  default?: boolean;
  when?: Condition;
  disabled?: string;
}

export interface Source {
  name: string;
  dependsOn?: readonly string[];
}

export interface Prompt extends Ordered {
  label: string;
  type: 'text' | 'choice' | 'resource';
  required?: boolean;
  sensitive?: boolean;
  when?: Condition;
  options?: Readonly<Record<string, Option>>;
  source?: Source;
}

export interface Step extends Ordered {
  title: string;
  when?: Condition;
  prompts: Readonly<Record<string, Prompt>>;
}

export type Onboarding =
  | { mode: 'form'; prompts: Readonly<Record<string, Prompt>> }
  | { mode: 'steps'; steps: Readonly<Record<string, Step>> };

export interface Plugin extends CapabilityContract {
  name: string;
  onboarding?: Onboarding;
  contributions?: Contributions;
}

/** Preserve inference without assigning a registry identity. */
export function definePlugin<const T extends Plugin>(
  plugin: T & { id?: never },
) {
  if ('id' in plugin) {
    throw new AuthoredIdentityError();
  }

  assertContract(plugin);
  assertContributions(plugin.contributions);

  return plugin;
}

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
