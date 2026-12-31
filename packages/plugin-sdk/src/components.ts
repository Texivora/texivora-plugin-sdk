import {
  type PropDefinitions,
  PropError,
  type ResolveInputPropsAsDefined,
  type ResolvePropsAsDefined,
  validateProps,
} from '@jfdevelops/react-layout-validator';
import { z } from 'zod';
import { type ActionRef, doesAction } from './capability.js';
import { joinCss, type PartStyle, partStyle } from './css.js';
import { InvalidViewError } from './errors/invalid-view.js';
import type { FeaturePlugin } from './feature.js';
import {
  find,
  partsOf,
  type ResolvedCapability,
  resolveCapability,
  type UsablePlugin,
} from './find.js';
import { keySchema } from './key.js';
import { partError } from './plugin-errors.js';
import { refuse } from './refusal.js';
import { hasMark, isRecord, markOf, standardSchema } from './utils.js';

// React keeps the first two to itself, and the others have a use of their own.
const reservedProps = new Set([
  'key',
  'ref',
  'children',
  'css',
  'part',
  'parts',
]);

export const componentSchema = z.strictObject({
  /**
   * A schema for each prop. They have to check without waiting. It cannot be
   * called `key`, `ref`, `children`, `css`, `part` or `parts`. Without any, it
   * takes none.
   */
  props: z
    .record(
      keySchema.refine((name) => !reservedProps.has(name)),
      standardSchema,
    )
    .optional(),
  /**
   * What it is made of, such as `root` and `icon`, for whoever uses it to
   * style. Their names have to stay when the component is built differently.
   */
  parts: z
    .array(keySchema)
    .min(1)
    .refine((parts) => new Set(parts).size === parts.length)
    .readonly()
    .optional(),
  /** Other things go inside it, which only the code of a plugin can put there. */
  children: z.literal(true).optional(),
  /** Only its own plugin can draw it. */
  internal: z.literal(true).optional(),
});

/** Something that a plugin can draw. How it does is in the plugin's views. */
export type Component = z.infer<typeof componentSchema>;

/** The schemas of the props that a component takes. */
export type PropsOf<C extends Component> = C extends {
  props: infer Props extends PropDefinitions;
}
  ? Props
  : {};

/** The names of the parts that a component has. */
export type PartOf<C extends Component> = C extends {
  parts: readonly (infer Part extends string)[];
}
  ? Part
  : never;

/** What a component is drawn with: its props, and how its parts look. */
export type ComponentProps<C extends Component> = ResolvePropsAsDefined<
  PropsOf<C>
> &
  ([PartOf<C>] extends [never]
    ? unknown
    : {
        /** A class for each part, to put on its element. */
        parts: Readonly<Record<PartOf<C>, string>>;
        /** The CSS of each part, to pass on to a component that draws it. */
        css: Readonly<Record<PartOf<C>, string>>;
      });

const filledViewSchema = z.strictObject({
  type: z.literal('component'),
  component: z.strictObject({
    /** The name in `uses`. Without it, the component is the plugin's own. */
    uses: keySchema.optional(),
    name: keySchema,
  }),
  /** Left out when the placeholder gives them. */
  props: z.record(z.string(), z.unknown()),
  /** How whoever uses it styles its parts, by their names. */
  css: z.record(keySchema, z.string().max(5000)).optional(),
});

/** Together, the texts that several plugins gave a part can be longer. */
const givenCssSchema = z.record(keySchema, z.string()).optional();

const viewSchema = filledViewSchema.partial({ props: true }).extend({
  /** Whoever draws it gives the props that are not here. */
  partial: z.literal(true).optional(),
});

type FilledView = z.infer<typeof filledViewSchema>;

/** Which component to draw, as plain data, and its props if it has them. */
export type View = z.infer<typeof viewSchema>;

// Never there when it runs. It says what a component takes.
declare const takes: unique symbol;

/** A component that can be drawn with `Given`, because it takes no more. */
type DrawableWith<Given> = { readonly [takes]: (given: Given) => void };

export type PropsInput<Props extends PropDefinitions> =
  ResolveInputPropsAsDefined<Props>;

/** What code gives for a prop: a function for one that does an action. */
type InCode<Value> = [Extract<Value, ActionRef>] extends [never]
  ? Value
  : Exclude<Value, ActionRef> | (() => unknown);

/** The props of a component as code gives them, before they are checked. */
export type PropsInCode<Props extends PropDefinitions> = {
  [Name in keyof PropsInput<Props>]: InCode<PropsInput<Props>[Name]>;
};

type Styled<Part extends string> = [Part] extends [never]
  ? unknown
  : {
      /** CSS for its parts. Of a list, a later one wins. */
      css?:
        | { readonly [Name in Part]?: string | readonly (string | undefined)[] }
        | undefined;
    };

/**
 * What `contributes` gets for a component. Called, it is a view with these
 * props. Not called, it is a view that gets its props from the placeholder.
 */
export type ComponentHandle<
  Props extends PropDefinitions,
  Part extends string = never,
> = ((
  ...props: {} extends PropsInput<Props>
    ? [props?: PropsInput<Props> & Styled<Part>]
    : [props: PropsInput<Props> & Styled<Part>]
) => FilledView) &
  DrawableWith<PropsInCode<Props>> & {
    /** The same component with some of its props. Whoever draws it has the rest. */
    with<const Given extends Partial<PropsInput<Props>> & Styled<Part>>(
      given: Given & {
        readonly [Name in Exclude<
          keyof Given,
          keyof PropsInput<Props> | keyof Styled<Part>
        >]: never;
      },
    ): View & DrawableWith<Omit<PropsInCode<Props>, keyof Given>>;
  };

// Shared by every copy of the SDK, as plugins can be on different versions.
const referred = Symbol.for('@texivora/plugin-sdk/component');
const viewMark = Symbol.for('@texivora/plugin-sdk/draws-view');

// Never there when it runs. It says which props the one who draws it has.
declare const gives: unique symbol;

/**
 * The props that the placeholder gives, as code has them. One that is another
 * component is whatever that one can be, as it is not placed as data.
 */
type PropsGiven<Gives extends PropDefinitions> = {
  [Name in keyof ResolvePropsAsDefined<Gives>]: Name extends keyof Gives &
    keyof PropsInput<Gives>
    ? [GivesOf<Gives[Name]>] extends [never]
      ? ResolvePropsAsDefined<Gives>[Name]
      : PropsInput<Gives>[Name]
    : never;
};

/** The schema of a component to draw, where the placeholder gives `Gives`. */
export interface ViewSchema<Gives extends PropDefinitions = PropDefinitions>
  extends z.ZodType<View, FilledView | DrawableWith<PropsGiven<Gives>>> {
  readonly [gives]: Gives;
}

/** The props that whoever draws the view has for it. */
export type GivesOf<Schema> =
  Schema extends z.ZodOptional<infer Inner>
    ? GivesOf<Inner>
    : Schema extends { readonly [gives]: infer Gives extends PropDefinitions }
      ? Gives
      : never;

/**
 * What a placeholder accepts to draw a component in it, and what a component
 * takes to draw another one. `gives` has the props that it has for that one,
 * such as the person it is about.
 */
export function view<const Gives extends PropDefinitions = {}>(
  // The component checks what it gets, so these are not checked here.
  gives?: Gives,
): ViewSchema<Gives> {
  const schema = z.preprocess(
    (value) =>
      typeof value === 'function' && referred in value
        ? { type: 'component', component: value[referred] }
        : value,
    viewSchema,
  );

  return Object.assign(schema, {
    [viewMark]: gives ?? {},
  }) as unknown as ViewSchema<Gives>;
}

/** Whether a prop is a component to draw, also when it can be left out. */
export function drawsView(schema: object) {
  return hasMark(schema, viewMark);
}

/**
 * The props that code gives something to draw for, by their names. Each has
 * the props that whoever draws it gives, which can have some of those again.
 */
export interface GivenComponents {
  readonly [prop: string]: GivenComponents;
}

function componentsIn(props: PropDefinitions): GivenComponents {
  return Object.fromEntries(
    Object.entries(props).flatMap(([name, schema]) => {
      const gives = markOf(schema, viewMark);

      if (gives === undefined) {
        return [];
      }

      // An older copy of the SDK only says that it is something to draw.
      const inside = isRecord(gives) ? (gives as PropDefinitions) : {};

      return [[name, componentsIn(inside)]];
    }),
  );
}

/** These props as the component's schemas read them, and nothing else. */
function checkProps(
  { props: definitions = {} }: Component,
  props: unknown,
  fail: (...path: string[]) => never,
) {
  if (!isRecord(props)) {
    return fail('props');
  }

  const unknown = Object.keys(props).find(
    (name) => !Object.hasOwn(definitions, name),
  );

  if (unknown !== undefined) {
    return fail(unknown);
  }

  try {
    // Without a prototype, a prop that is left out has no inherited value.
    const own = Object.assign(Object.create(null), props);

    return { ...validateProps<Record<string, unknown>>(definitions, own) };
  } catch (error) {
    // Anything else is a schema that failed itself, or that needs time.
    return fail(error instanceof PropError ? error.path : 'props');
  }
}

/** The class of every part, and the CSS that goes with them. */
function stylesOf(
  { parts = [] }: Component,
  css: unknown,
  fail: (...path: string[]) => never,
) {
  const { data: styled, error } = givenCssSchema.safeParse(css);

  if (error) {
    return fail('css', ...error.issues[0]!.path.map(String));
  }

  const styles = Object.entries(styled ?? {}).flatMap(([part, text]) => {
    const style = parts.includes(part) ? partStyle(text) : undefined;

    if (!style) {
      return fail('css', part);
    }

    return text ? [{ part, ...style }] : [];
  });

  return {
    parts: Object.fromEntries(
      parts.map((name) => [
        name,
        styles.find(({ part }) => part === name)?.className ?? '',
      ]),
    ),
    css: Object.fromEntries(parts.map((name) => [name, styled?.[name] ?? ''])),
    styles: styles.map(({ className, css }) => ({ className, css })),
  };
}

/** Each part's CSS in one text. Anything else is left for its schema. */
function joinedCss(css: unknown) {
  return isRecord(css)
    ? Object.fromEntries(
        Object.entries(css).map(([part, texts]) => [
          part,
          Array.isArray(texts) &&
          texts.every((text) => text === undefined || typeof text === 'string')
            ? joinCss(texts)
            : texts,
        ]),
      )
    : css;
}

/** The same component, as if it had only the props with these names. */
function only(
  { props = {}, ...component }: Component,
  names: readonly string[],
): Component {
  return {
    ...component,
    props: Object.fromEntries(
      Object.entries(props).filter(([name]) => names.includes(name)),
    ),
  };
}

export function componentHandle(component: Component, to: View['component']) {
  function fail(...path: string[]): never {
    return refuse('contributes', to.uses ?? 'own', to.name, ...path);
  }

  function place(given: unknown = {}, isPartial = false): FilledView {
    // Anything else than an object is refused with the props.
    const { css: written, ...props } = isRecord(given)
      ? given
      : { css: undefined };
    const css = joinedCss(written);
    stylesOf(component, css, fail);

    return {
      type: 'component',
      component: to,
      props: checkProps(
        isPartial ? only(component, Object.keys(props)) : component,
        isRecord(given) ? props : given,
        fail,
      ),
      ...(css !== undefined && { css: css as FilledView['css'] }),
    };
  }

  return Object.assign((given?: unknown) => place(given), {
    [referred]: to,
    with: (given: unknown): View => ({ ...place(given, true), partial: true }),
  });
}

const dataAttributesSchema = z
  .record(
    z.templateLiteral(['data-', z.string()]),
    z.union([z.string(), z.number(), z.boolean()]).optional(),
  )
  .readonly();

/** An action that a prop does, and what it is given. */
export interface ResolvedAction extends ResolvedCapability {
  input?: unknown;
}

/** What to draw for a view: a component of `owner`, with these props. */
export interface ResolvedView {
  owner: UsablePlugin;
  name: string;
  props: Record<string, unknown>;
  /**
   * The props that code gave, as it gave them. The others are of a view or have
   * a default, so they are only data.
   */
  given: Readonly<Record<string, unknown>>;
  /** The props that do an action, and which one each of them does. */
  actions: Readonly<Record<string, ResolvedAction>>;
  /**
   * The props that are another component to draw. Each is a view of the plugin
   * that placed this one.
   */
  views: Readonly<Record<string, View>>;
  /**
   * The props that code gave something to draw. It belongs to the plugin of
   * that code, not to `owner`.
   */
  components: GivenComponents;
  /** The class of each of its parts, which is empty for one without CSS. */
  parts: Readonly<Record<string, string>>;
  /** What was given for each of its parts, which is empty without any. */
  css: Readonly<Record<string, string>>;
  /** The CSS that has to be on the page for those classes. */
  styles: readonly PartStyle[];
  /** The `data-*` attributes that code gave, if its plugin takes them. */
  dataAttributes: DataAttributes;
}

export type DataAttributes = z.infer<typeof dataAttributesSchema>;

/**
 * The props that code gives for an action or for something to draw. They are
 * code themselves, so there is nothing else to check.
 */
function codeIn(
  { props = {} }: Component,
  given: Readonly<Record<string, unknown>>,
  fail: (...path: string[]) => never,
) {
  return Object.fromEntries(
    Object.entries(props).flatMap(([name, schema]) => {
      const { [name]: value } = given;

      if (value === undefined) {
        return [];
      }

      if (doesAction(schema)) {
        return typeof value === 'function'
          ? // A view can count on a promise, whatever the function gives.
            [[name, async () => void (await value())]]
          : fail(name);
      }

      return drawsView(schema) ? [[name, value]] : [];
    }),
  );
}

/** A component with the props that code gives it, and those placed before. */
function resolve(
  {
    owner,
    name,
    component,
  }: {
    owner: UsablePlugin;
    name: string;
    component: Component;
  },
  {
    placed = {},
    given,
    css,
    dataAttributes = {},
  }: {
    placed?: Readonly<Record<string, unknown>> | undefined;
    given: Readonly<Record<string, unknown>>;
    css: unknown;
    dataAttributes?: Readonly<Record<string, unknown>>;
  },
): ResolvedView {
  function fail(...path: string[]): never {
    throw partError(owner, name, { step: 'props', property: path.join('.') });
  }

  const attributes = dataAttributesSchema.safeParse(dataAttributes);

  if (attributes.error) {
    return fail(String(attributes.error.issues[0]?.path[0]));
  }

  const code = codeIn(component, given, fail);
  const isData = (prop: string) => !Object.hasOwn(code, prop);
  const { props: definitions = {} } = component;
  const names = Object.keys(definitions);

  return {
    owner,
    name,
    props: {
      ...checkProps(
        only(component, names.filter(isData)),
        {
          ...Object.fromEntries(
            Object.entries(given).filter(([prop]) => isData(prop)),
          ),
          ...placed,
        },
        fail,
      ),
      ...code,
    },
    given,
    actions: {},
    views: {},
    components: componentsIn(
      Object.fromEntries(
        Object.entries(definitions).filter(([prop]) => !isData(prop)),
      ),
    ),
    dataAttributes: attributes.data,
    ...stylesOf(component, joinedCss(css), fail),
  };
}

/** What code gives, with the `data-*` attributes apart if `owner` takes them. */
function splitGiven(
  owner: UsablePlugin,
  given: Readonly<Record<string, unknown>>,
) {
  const isAttribute = (prop: string) =>
    owner.dataAttributes === true && prop.startsWith('data-');
  const entries = Object.entries(given);

  return {
    given: Object.fromEntries(entries.filter(([prop]) => !isAttribute(prop))),
    dataAttributes: Object.fromEntries(
      entries.filter(([prop]) => isAttribute(prop)),
    ),
  };
}

/**
 * Checks what the code of a plugin gives a component of `owner`: a function
 * for each prop that does an action, and what draws it for each one that is
 * another component. If the plugin takes `data-*` attributes, those are kept
 * apart from its props.
 */
export function resolveComponent(
  owner: UsablePlugin,
  name: string,
  { css, ...given }: Readonly<Record<string, unknown>>,
): ResolvedView {
  const found = partsOf(owner).get(name);

  if (found?.kind !== 'component') {
    throw new InvalidViewError({ property: 'component' });
  }

  return resolve(
    { owner, name, component: found.part },
    { ...splitGiven(owner, given), css },
  );
}

/**
 * Finds what a view of `plugin` draws. `given` is what the one who draws it has
 * for it, of which the component gets only the props that it takes and that the
 * view does not have, and `data-*` attributes if its plugin takes those.
 */
export function resolveView(
  plugin: FeaturePlugin,
  { component: { uses, name }, props: placed, partial, css }: View,
  given: Readonly<Record<string, unknown>> = {},
): ResolvedView {
  const found = find(plugin, { uses, name });

  if (found?.kind !== 'component') {
    throw new InvalidViewError({ property: 'component' });
  }

  const { owner, part: component } = found;
  const { props: takes = {} } = component;
  const isOpen = !placed || partial;
  const { given: props, dataAttributes } = splitGiven(owner, given);
  const rest = Object.entries(props).filter(
    ([prop]) =>
      isOpen &&
      Object.hasOwn(takes, prop) &&
      !Object.hasOwn(placed ?? {}, prop),
  );
  const resolved = resolve(
    { owner, name, component },
    { placed, given: Object.fromEntries(rest), css, dataAttributes },
  );
  const refs = Object.entries(takes).filter(
    ([prop]) => placed?.[prop] !== undefined,
  );

  return {
    ...resolved,
    actions: Object.fromEntries(
      refs
        .filter(([, schema]) => doesAction(schema))
        .map(([prop]) => {
          const { input, ...ref } = resolved.props[prop] as ActionRef;

          // It is of the plugin that placed the view, as it chose the action.
          return [prop, { ...resolveCapability(plugin, ref), input }];
        }),
    ),
    views: Object.fromEntries(
      refs
        .filter(([, schema]) => drawsView(schema))
        // As it was placed, so that it is the same one each time.
        .map(([prop]) => [prop, placed?.[prop] as View]),
    ),
  };
}
