import { z } from 'zod';
import { packageFile, text } from './utils.js';

/** Starts with a letter, because an object moves numbers to its front. */
const keySchema = z.string().regex(/^[a-z][a-z0-9]{0,39}$/i);

const optionSchema = z.strictObject({
  /** What the setting becomes, such as `dark`. */
  value: z.string().regex(/^[a-z0-9][a-z0-9-]{0,39}$/i),
  /** What people see, such as `Dark`. */
  label: text(40),
  /**
   * The import specifier of its icon, an SVG file. An element can show it while
   * the option is chosen.
   */
  icon: packageFile(/\.svg$/i).optional(),
});

const elementActionSchema = z.strictObject({
  /** What people choose it by in the builder, such as `Toggle theme`. */
  label: text(40),
  /** One sentence on what it does for visitors. */
  description: text(300),
  /**
   * The name of the application's setting that it changes for the visitor. The
   * application decides which settings there are and what values they take.
   */
  setting: keySchema,
  /** The values it chooses, in the order that pressing goes through them. */
  options: z
    .array(optionSchema)
    .min(1)
    .refine(
      (options) =>
        new Set(options.map(({ value }) => value)).size === options.length,
    )
    .readonly(),
});

export const elementActionsSchema = z
  .record(keySchema, elementActionSchema)
  .refine((actions) => {
    const labels = Object.values(actions).map(({ label }) => label);

    return labels.length <= 20 && new Set(labels).size === labels.length;
  });

/** One of the values that an element action chooses. */
export type ElementActionOption = z.infer<typeof optionSchema>;

/**
 * Something that people can have an element of a page do when it is pressed. It
 * says which setting changes and never how, so the plugin adds no code to a
 * site.
 */
export type ElementAction = z.infer<typeof elementActionSchema>;
