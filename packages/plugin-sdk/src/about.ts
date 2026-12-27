import { z } from 'zod';
import { packageFile } from './package-file.js';

interface SectionBase {
  title?: string;
}

/** A paragraph. */
export interface TextSection extends SectionBase {
  type: 'text';
  text: string;
}

export interface GalleryItem {
  /** The name of one of the plugin's own icons. */
  icon: string;
  /** What to call it, when that is not the icon's name. */
  label?: string;
}

/** Some of the icons a plugin brings. */
export interface GallerySection extends SectionBase {
  type: 'gallery';
  items: readonly GalleryItem[];
}

export interface Fact {
  label: string;
  value: string;
  /** Where to read more, as an https address. */
  url?: string;
}

/** Short facts, each with a label. */
export interface FactsSection extends SectionBase {
  type: 'facts';
  items: readonly Fact[];
}

export type AboutSection = TextSection | GallerySection | FactsSection;

/** A place that has more about a plugin, such as its website. */
export interface AboutSource {
  /** What people see, such as `GitHub`. */
  label: string;
  /** Where it is, as an https address. */
  url: string;
  /**
   * The import specifier of its icon, an SVG, PNG or WebP image. A host shows
   * it as an image, so nothing in it can run.
   */
  icon?: string;
}

/** What a plugin says about itself: content only, never markup or styles. */
export interface AboutFields {
  /**
   * One sentence on what it is for. Without one, a plugin with counted icons
   * says how many it has.
   */
  description?: string;
  /** What people look for it as, such as `Icons`. */
  category?: string;
  /**
   * The import specifier of its own icon, an SVG, PNG or WebP image. A host
   * shows it as an image, so nothing in it can run.
   */
  icon?: string;
  /** Where what it brings comes from, by a name of your own, in order. */
  sources?: Readonly<Record<string, AboutSource>>;
  /** What its own page shows, in order. */
  sections?: readonly AboutSection[];
}

function text(maximum: number) {
  return z.string().trim().min(1).max(maximum);
}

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
    );
}

const imageFile = packageFile(/\.(?:svg|png|webp)$/i);
const httpsUrl = z.url({ protocol: /^https$/ }).max(500);

const sectionBaseSchema = z.strictObject({ title: text(100).optional() });

const sectionSchema = z.discriminatedUnion('type', [
  sectionBaseSchema.extend({ type: z.literal('text'), text: text(2000) }),
  sectionBaseSchema.extend({
    type: z.literal('gallery'),
    items: itemList(
      z.strictObject({ icon: text(100), label: text(100).optional() }),
      'icon',
    ),
  }),
  sectionBaseSchema.extend({
    type: z.literal('facts'),
    items: itemList(
      z.strictObject({
        label: text(100),
        value: text(500),
        url: httpsUrl.optional(),
      }),
      'label',
    ),
  }),
]);

/** Starts with a letter, because an object moves numbers to its front. */
const sourceName = z.string().regex(/^[a-z][a-z0-9-]{0,39}$/i);

const sourcesSchema = z
  .record(
    sourceName,
    z.strictObject({
      label: text(40),
      url: httpsUrl,
      icon: imageFile.optional(),
    }),
  )
  .refine((sources) => Object.keys(sources).length <= 10);

export const aboutSchema = z.strictObject({
  description: text(300).optional(),
  category: text(40).optional(),
  icon: imageFile.optional(),
  sources: sourcesSchema.optional(),
  sections: z.array(sectionSchema).max(20).optional(),
});
