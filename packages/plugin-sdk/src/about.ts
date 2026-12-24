import { z } from 'zod';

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

/** What a plugin says about itself: content only, never markup or styles. */
export interface AboutFields {
  /** One sentence on what it is for. */
  description: string;
  /** What people look for it as, such as `Icons`. */
  category?: string;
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
        url: z
          .url({ protocol: /^https$/ })
          .max(500)
          .optional(),
      }),
      'label',
    ),
  }),
]);

export const aboutSchema = z.strictObject({
  description: text(300),
  category: text(40).optional(),
  sections: z.array(sectionSchema).max(20).optional(),
});
