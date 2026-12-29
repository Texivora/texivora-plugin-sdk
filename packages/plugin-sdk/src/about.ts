import { z } from 'zod';
import { httpsUrl, packageFile, text } from './utils.js';

/** Up to 50 items, each with its own `key`, so that a host can tell them apart. */
function itemList<Item extends z.ZodType>(
  item: Item,
  key: keyof z.output<Item>,
) {
  return z
    .array(item)
    .min(1)
    .max(50)
    .refine(
      (items) =>
        new Set(items.map((value) => value[key])).size === items.length,
    )
    .readonly();
}

/** An image that a host shows as one, so nothing in it can run. */
const imageFile = packageFile(/\.(?:svg|png|webp)$/i);

const sectionBaseSchema = z.strictObject({ title: text(100).optional() });

const textSectionSchema = sectionBaseSchema.extend({
  type: z.literal('text'),
  text: text(2000),
});

/** A paragraph. */
export type TextSection = z.infer<typeof textSectionSchema>;

const galleryItemSchema = z.strictObject({
  /** The name of one of the plugin's own icons. */
  icon: text(100),
  /** What to call it, when that is not the icon's name. */
  label: text(100).optional(),
});

export type GalleryItem = z.infer<typeof galleryItemSchema>;

const gallerySectionSchema = sectionBaseSchema.extend({
  type: z.literal('gallery'),
  items: itemList(galleryItemSchema, 'icon'),
});

/** Some of the icons a plugin brings. */
export type GallerySection = z.infer<typeof gallerySectionSchema>;

const factSchema = z.strictObject({
  label: text(100),
  value: text(500),
  /** Where to read more, as an https address. */
  url: httpsUrl().optional(),
});

export type Fact = z.infer<typeof factSchema>;

const factsSectionSchema = sectionBaseSchema.extend({
  type: z.literal('facts'),
  items: itemList(factSchema, 'label'),
});

/** Short facts, each with a label. */
export type FactsSection = z.infer<typeof factsSectionSchema>;

const sectionSchema = z.discriminatedUnion('type', [
  textSectionSchema,
  gallerySectionSchema,
  factsSectionSchema,
]);

export type AboutSection = z.infer<typeof sectionSchema>;

/** Starts with a letter, because an object moves numbers to its front. */
const sourceName = z.string().regex(/^[a-z][a-z0-9-]{0,39}$/i);

const sourceSchema = z.strictObject({
  /** What people see, such as `GitHub`. */
  label: text(40),
  /** Where it is, as an https address. */
  url: httpsUrl(),
  /** The import specifier of its icon, an SVG, PNG or WebP image. */
  icon: imageFile.optional(),
});

/** A place that has more about a plugin, such as its website. */
export type AboutSource = z.infer<typeof sourceSchema>;

export const aboutSchema = z.strictObject({
  /**
   * One sentence on what it is for. Without one, a plugin with counted icons
   * says how many it has.
   */
  description: text(300).optional(),
  /** What people look for it as, such as `Icons`. */
  category: text(40).optional(),
  /** The import specifier of its own icon, an SVG, PNG or WebP image. */
  icon: imageFile.optional(),
  /** Where what it brings comes from, by a name of your own, in order. */
  sources: z
    .record(sourceName, sourceSchema)
    .refine((sources) => Object.keys(sources).length <= 10)
    .readonly()
    .optional(),
  /** What its own page shows, in order. */
  sections: z.array(sectionSchema).max(20).readonly().optional(),
});

/** What a plugin says about itself: content only, never markup or styles. */
export type AboutFields = z.infer<typeof aboutSchema>;
