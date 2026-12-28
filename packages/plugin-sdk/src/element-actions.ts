import { z } from 'zod';
import { packageFile, text } from './utils.js';

/** How a site can look. `system` follows the visitor's device. */
export type ColorScheme = 'light' | 'dark' | 'system';

/** One of the values that an element action switches between. */
export interface ElementActionOption<Value extends string = string> {
  /** What is chosen, such as `dark`. */
  value: Value;
  /** What people see, such as `Dark`. */
  label: string;
  /**
   * The import specifier of its icon, an SVG file. An element can show it while
   * the option is chosen.
   */
  icon?: string;
}

/** Lets visitors choose how a site looks. */
export interface ColorSchemeAction {
  /** What people choose it by in the builder, such as `Toggle theme`. */
  label: string;
  /** One sentence on what it does for visitors. */
  description: string;
  /** What it changes for the visitor who presses the element. */
  changes: 'colorScheme';
  /** At least two, in the order that pressing goes through them. */
  options: readonly ElementActionOption<ColorScheme>[];
}

/**
 * Something that people can have an element of a page do when it is pressed. It
 * says what changes and never how, so the plugin adds no code to a site.
 */
export type ElementAction = ColorSchemeAction;

const option = z.strictObject({
  value: z.enum(['light', 'dark', 'system']),
  label: text(40),
  icon: packageFile(/\.svg$/i).optional(),
});

const elementAction = z.strictObject({
  label: text(40),
  description: text(300),
  changes: z.literal('colorScheme'),
  options: z
    .array(option)
    .min(2)
    .refine(
      (options) =>
        new Set(options.map(({ value }) => value)).size === options.length,
    ),
});

/** Starts with a letter, because an object moves numbers to its front. */
const actionName = z.string().regex(/^[a-z][a-z0-9]{0,39}$/i);

export const elementActionsSchema = z
  .record(actionName, elementAction)
  .refine((actions) => {
    const labels = Object.values(actions).map(({ label }) => label);

    return labels.length <= 20 && new Set(labels).size === labels.length;
  });
