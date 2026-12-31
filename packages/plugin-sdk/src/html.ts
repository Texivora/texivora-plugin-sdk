import { z } from 'zod';
import type { ActionRef } from './capability.js';
import type { Component, PartOf, PropsInput, PropsOf } from './components.js';
import { keySchema } from './key.js';

/** The elements with nothing in them. */
const voidTags = ['hr', 'img'] as const;

/** The elements that a `ui` plugin can be made of. None of them runs code. */
export const tags = [
  'a',
  'article',
  'aside',
  'button',
  'dd',
  'div',
  'dl',
  'dt',
  'em',
  'figcaption',
  'figure',
  'footer',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'header',
  'label',
  'li',
  'main',
  'nav',
  'ol',
  'p',
  'section',
  'small',
  'span',
  'strong',
  'ul',
  ...voidTags,
] as const;

export type Tag = (typeof tags)[number];

/** Whether an element has nothing in it, and no closing tag in HTML. */
export function isVoidTag(tag: string) {
  return voidTags.some((name) => name === tag);
}

/** A value that is only known when it is drawn: a prop, or an item of one. */
const refSchema = z.strictObject({
  type: z.literal('value'),
  /** Which of the lists around it this is an item of, from the outside in. */
  item: z.number().int().nonnegative().optional(),
  /** The name of the prop, or of a field, and of fields in that. */
  path: z.array(z.string().min(1).max(100)).max(10),
});

/** Where a value comes from, as plain data. */
export type ValueRef = z.infer<typeof refSchema>;

const valueSchema = z.union([z.string(), z.number(), z.boolean(), refSchema]);

const attributeSchema = z.enum([
  'alt',
  'dir',
  'disabled',
  'height',
  'hidden',
  'href',
  'htmlFor',
  'lang',
  'loading',
  'rel',
  'role',
  'src',
  'tabIndex',
  'target',
  'title',
  'width',
]);

const attributesSchema = z.partialRecord(
  z.union([
    attributeSchema,
    z.string().regex(/^(?:aria|data)-[a-z][a-z\d-]{0,39}$/),
  ]),
  valueSchema,
);

const cssTextSchema = z.string().max(5000);

const whenCssSchema = z.strictObject({
  type: z.literal('when'),
  value: refSchema,
  get children(): z.ZodArray<typeof cssItemSchema> {
    return z.array(cssItemSchema);
  },
  get otherwise(): z.ZodOptional<z.ZodArray<typeof cssItemSchema>> {
    return z.array(cssItemSchema).optional();
  },
});

const matchCssSchema = z.strictObject({
  type: z.literal('match'),
  value: refSchema,
  get cases(): z.ZodRecord<z.ZodString, z.ZodArray<typeof cssItemSchema>> {
    return z.record(z.string(), z.array(cssItemSchema));
  },
});

const cssItemSchema = z.union([cssTextSchema, whenCssSchema, matchCssSchema]);

/** The CSS of a part. Of several, a later one wins. */
const cssSchema = z.union([
  cssTextSchema,
  whenCssSchema,
  matchCssSchema,
  z.array(cssItemSchema),
]);

/** CSS as plain data, some of which can depend on a prop. */
export type UiCss = z.infer<typeof cssSchema>;

const elementSchema = z.strictObject({
  type: z.literal('element'),
  tag: z.enum(tags),
  /** What others call it to style it. */
  part: keySchema.optional(),
  css: cssSchema.optional(),
  attributes: attributesSchema.optional(),
  /** The prop that has the action to do. */
  onClick: refSchema.optional(),
  get children(): z.ZodOptional<z.ZodArray<typeof nodeSchema>> {
    return z.array(nodeSchema).optional();
  },
});

/** Another `ui` plugin that draws this. */
const usedSchema = z.strictObject({
  type: z.literal('used'),
  /** The name in `uses`. */
  uses: keySchema,
  props: z.record(z.string(), z.union([refSchema, z.json()])),
  part: keySchema.optional(),
  css: z.record(keySchema, cssSchema).optional(),
  get children(): z.ZodOptional<z.ZodArray<typeof nodeSchema>> {
    return z.array(nodeSchema).optional();
  },
});

const whenSchema = z.strictObject({
  type: z.literal('when'),
  value: refSchema,
  get children(): z.ZodArray<typeof nodeSchema> {
    return z.array(nodeSchema);
  },
  get otherwise(): z.ZodOptional<z.ZodArray<typeof nodeSchema>> {
    return z.array(nodeSchema).optional();
  },
});

const matchSchema = z.strictObject({
  type: z.literal('match'),
  value: refSchema,
  /** What to draw for each value. */
  get cases(): z.ZodRecord<z.ZodString, z.ZodArray<typeof nodeSchema>> {
    return z.record(z.string(), z.array(nodeSchema));
  },
});

const eachSchema = z.strictObject({
  type: z.literal('each'),
  items: refSchema,
  /** What tells its items apart, when their order changes. */
  key: refSchema.optional(),
  get children(): z.ZodArray<typeof nodeSchema> {
    return z.array(nodeSchema);
  },
});

/** Where the things go that whoever uses the plugin puts inside it. */
const insideSchema = z.strictObject({ type: z.literal('inside') });

export const nodeSchema = z.union([
  z.string(),
  z.number(),
  refSchema,
  insideSchema,
  elementSchema,
  usedSchema,
  whenSchema,
  matchSchema,
  eachSchema,
]);

/** What a `ui` plugin is made of, as plain data. */
export type UiNode = z.infer<typeof nodeSchema>;

// Never there when they run. They say what a value is, and which parts it has.
declare const holds: unique symbol;
declare const has: unique symbol;
declare const inherits: unique symbol;
declare const isCss: unique symbol;

interface Holds<T> {
  readonly [holds]: T;
}

/** `undefined` for something that can be missing. */
type Missing<T> = [Extract<T, null | undefined>] extends [never]
  ? never
  : undefined;

/**
 * A prop while `render` runs. Its value is only known when it is drawn, so it
 * can be passed on, but not read.
 */
export type ValueOf<T> = Holds<T> &
  (NonNullable<T> extends
    | string
    | number
    | boolean
    | readonly unknown[]
    | ((...args: never) => unknown)
    ? unknown
    : {
        readonly [Key in keyof NonNullable<T>]-?: ValueOf<
          // A field of something that can be missing can be missing too.
          NonNullable<T>[Key] | Missing<T>
        >;
      });

/**
 * What `html`, `when`, `each` and used plugins give: something to draw.
 * `Inherited` are the parts of a used plugin, which count when it is all.
 */
export interface Rendered<
  Part extends string = never,
  Inherited extends string = never,
> {
  readonly [has]?: Part;
  readonly [inherits]?: Inherited;
}

type Text = string | number | Holds<string | number | undefined>;

type Item = Text | Rendered<string, string> | undefined;

/** Something to draw, or several things, or nothing. */
export type Content = Item | readonly Item[];

/** The names of the parts in something to draw. */
export type PartsInside<C> = C extends readonly (infer Item)[]
  ? PartsInside<Item>
  : C extends { readonly [has]?: infer Part extends string | undefined }
    ? NonNullable<Part>
    : never;

/** The names of the parts that it has because of a used plugin. */
export type InheritedBy<C> = C extends readonly (infer Item)[]
  ? InheritedBy<Item>
  : C extends { readonly [inherits]?: infer Part extends string | undefined }
    ? NonNullable<Part>
    : never;

/** The parts of a plugin that draws this. */
export type PartsOfRender<C> =
  | PartsInside<C>
  | (C extends readonly [unknown, unknown, ...unknown[]]
      ? never
      : InheritedBy<C>);

/** What `when` and `match` give for texts, which can be CSS too. */
interface ChosenCss {
  readonly [isCss]: true;
}

/** CSS of a part. Of a list, a later one wins. */
export type Css =
  | string
  | ChosenCss
  | readonly (string | ChosenCss | undefined)[];

type Chosen<C> = Rendered<PartsInside<C>, InheritedBy<C>> &
  ([C] extends [Css | undefined] ? ChosenCss : unknown);

type Given<T> = T | Holds<T | undefined>;

type HtmlOptions<
  Name extends Tag,
  Part extends string,
  Children extends Content,
> = {
  /** What others call it to style it, such as `root`. */
  part?: Part;
  /** CSS of its own. Whoever uses the plugin can add to that of a `part`. */
  css?: Css;
  /** Does the action of a prop when it is pressed. */
  onClick?: Holds<(() => unknown) | undefined>;
  /** What goes inside: one thing, or a list. A line and an image have none. */
  children?: Name extends (typeof voidTags)[number] ? undefined : Children;
} & {
  [Name in
    | z.infer<typeof attributeSchema>
    | `aria-${string}`
    | `data-${string}`]?: Given<string | number | boolean>;
};

/** A function for each element that a plugin can be made of. */
export type Html = {
  readonly [Name in Tag]: <
    const Part extends string = never,
    const Children extends Content = undefined,
  >(
    options?: HtmlOptions<Name, Part, Children>,
  ) => Rendered<Part | PartsInside<Children>>;
};

const reference = Symbol('value');

/** Stands in for a value, and for each field in it. */
function valueAt(ref: ValueRef): object {
  return new Proxy(
    {},
    {
      get(_target, key) {
        if (key === reference) {
          return ref;
        }

        if (typeof key === 'symbol') {
          throw new TypeError(
            'The value of a prop is not known in `render`. Use `when` or `each`.',
          );
        }

        return valueAt({ ...ref, path: [...ref.path, key] });
      },
      has: (_target, key) => key === reference,
    },
  );
}

/** A prop of a used plugin, of which any part can be a value of this one. */
type GivenAtAnyDepth<T> =
  | T
  | Holds<T>
  | (T extends Leaf ? never : { [Key in keyof T]: GivenAtAnyDepth<T[Key]> });

type Leaf = string | number | boolean | null | undefined;

/** The props of a used plugin. One that does an action gets one of these. */
type GivenProps<Props> = {
  [Name in keyof Props]: Extract<Props[Name], ActionRef> extends never
    ? GivenAtAnyDepth<Props[Name]>
    : Holds<(() => unknown) | Extract<Props[Name], undefined>>;
};

type UsedOptions<
  Ui extends Component,
  Part extends string,
  Children extends Content,
> = GivenProps<PropsInput<PropsOf<Ui>>> &
  ([PartOf<Ui>] extends [never]
    ? unknown
    : {
        /** CSS for its parts, on top of its own. */
        css?: { readonly [Name in PartOf<Ui>]?: Css };
      }) &
  ('root' extends PartOf<Ui>
    ? {
        /** What others call its `root` to style it. */
        part?: Part;
      }
    : unknown) &
  (Ui extends { children: true } ? { children?: Children } : unknown);

/** A function that draws a used plugin. */
type DrawUsed<Ui extends Component> = <
  const Part extends string = never,
  const Children extends Content = undefined,
>(
  ...options: {} extends PropsInput<PropsOf<Ui>>
    ? [options?: UsedOptions<Ui, Part, Children>]
    : [options: UsedOptions<Ui, Part, Children>]
) => Rendered<
  Part | PartsInside<Children>,
  [Part] extends [never] ? PartOf<Ui> : never
>;

/** What `render` gets for each plugin in `uses`. */
export type UsedInRender<Uses> = {
  readonly [Name in keyof Uses]: DrawUsed<
    // One with no props, parts or children has nothing of a component.
    Uses[Name] extends Component ? Uses[Name] : {}
  >;
};

/** The same with every stand-in as plain data. */
export function toData(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(toData);
  }

  if (typeof value !== 'object' || value === null) {
    return value;
  }

  if (reference in value) {
    return value[reference];
  }

  return Object.fromEntries(
    Object.entries(value)
      .filter(([, field]) => field !== undefined)
      .map(([name, field]) => [name, toData(field)]),
  );
}

/** CSS without what was left out of a list. */
function cssData(css: unknown) {
  return Array.isArray(css) ? css.filter((item) => item !== undefined) : css;
}

function childrenOf(content: unknown) {
  return [content].flat().filter((child) => child !== undefined);
}

export const html = Object.fromEntries(
  tags.map((tag) => [
    tag,
    ({
      part,
      css,
      onClick,
      children,
      ...attributes
    }: Record<string, unknown> = {}) => ({
      type: 'element',
      tag,
      part,
      css: cssData(css),
      onClick,
      ...(Object.keys(attributes).length > 0 && { attributes }),
      ...(children !== undefined && { children: childrenOf(children) }),
    }),
  ]),
) as unknown as Html;

/**
 * Gives `content` when there is a value, and `otherwise` when there is not.
 * `false`, an empty text and an empty list count as none. As a function,
 * `content` gets the value, for a used plugin that needs one.
 */
export function when<
  Value,
  const C extends Content,
  const Otherwise extends Content = undefined,
>(
  value: Holds<Value>,
  content: C | ((value: ValueOf<NonNullable<Value>>) => C),
  otherwise?: Otherwise,
): Chosen<C | Otherwise> {
  return {
    type: 'when',
    value,
    children: childrenOf(
      typeof content === 'function' ? content(value as never) : content,
    ),
    ...(otherwise !== undefined && { otherwise: childrenOf(otherwise) }),
  } as never;
}

/** Gives the one of `cases` that has the value as its name. */
export function match<
  Value extends string,
  const Cases extends { readonly [Name in Value]: Content },
>(
  value: Holds<Value | undefined>,
  cases: Cases & {
    readonly [Name in Exclude<keyof Cases, Value>]: never;
  },
): Chosen<Cases[keyof Cases]> {
  return {
    type: 'match',
    value,
    cases: Object.fromEntries(
      Object.entries(cases).map(([name, content]) => [
        name,
        childrenOf(content),
      ]),
    ),
  } as never;
}

// `render` never waits, so this is about the one that runs.
let depth = 0;

/**
 * Draws something for each item of a list. `key` gives what tells an item
 * apart, such as its ID, so that it keeps its state when the order changes.
 */
export function each<Item, const C extends Content>(
  items: Holds<readonly Item[] | undefined>,
  draw: (item: ValueOf<Item>) => C,
  key?: (item: ValueOf<Item>) => Holds<string | number>,
): Rendered<PartsInside<C>> {
  const item = depth;
  depth += 1;

  try {
    const value = valueAt({ type: 'value', item, path: [] }) as never;

    return {
      type: 'each',
      items,
      ...(key && { key: key(value) }),
      children: childrenOf(draw(value)),
    } as object;
  } finally {
    depth -= 1;
  }
}

/** Every prop, for `render`. */
export function propsFor(names: readonly string[]) {
  return Object.fromEntries(
    names.map((name) => [name, valueAt({ type: 'value', path: [name] })]),
  );
}

/** What `render` gets for a plugin in `uses`: a function that draws it. */
export function usedBy(uses: string) {
  return ({ css, part, children, ...props }: Record<string, unknown> = {}) => ({
    type: 'used',
    uses,
    props,
    part,
    ...(css !== undefined && {
      css: Object.fromEntries(
        Object.entries(css as object).map(([name, item]) => [
          name,
          cssData(item),
        ]),
      ),
    }),
    ...(children !== undefined && { children: childrenOf(children) }),
  });
}
