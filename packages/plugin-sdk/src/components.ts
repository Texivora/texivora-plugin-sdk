import {
  type PropDefinitions,
  PropError,
  type ResolveInputPropsAsDefined,
  type ResolvePropsAsDefined,
  validateProps,
} from '@jfdevelops/react-layout-validator';
import { z } from 'zod';
import { type CapabilityRef, doesAction } from './capability.js';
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
import { isRecord, standardSchema } from './utils.js';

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

const viewSchema = filledViewSchema.partial({ props: true });

type FilledView = z.infer<typeof filledViewSchema>;

/** Which component to draw, as plain data, and its props if it has them. */
export type View = z.infer<typeof viewSchema>;

// Never there when it runs. It says what a component takes.
declare const takes: unique symbol;

/** A component that can be drawn with `Given`, because it takes no more. */
type DrawableWith<Given> = { readonly [takes]: (given: Given) => void };

export type PropsInput<Props extends PropDefinitions> =
  ResolveInputPropsAsDefined<Props>;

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
  DrawableWith<PropsInput<Props>>;

// Shared by every copy of the SDK, as plugins can be on different versions.
const referred = Symbol.for('@texivora/plugin-sdk/component');

/** The schema of a component to draw, where the placeholder gives `Gives`. */
export interface ViewSchema<Gives extends PropDefinitions = PropDefinitions>
  extends z.ZodType<
    View,
    FilledView | DrawableWith<ResolvePropsAsDefined<Gives>>
  > {}

/**
 * What a placeholder accepts to draw a component in it. `gives` has the props
 * that the placeholder has for one, such as the person it is about.
 */
export function view<const Gives extends PropDefinitions = {}>(
  // Only its type is used. The component checks what it gets.
  _gives?: Gives,
): ViewSchema<Gives> {
  return z.preprocess(
    (value) =>
      typeof value === 'function' && referred in value
        ? { type: 'component', component: value[referred] }
        : value,
    viewSchema,
  ) as unknown as ViewSchema<Gives>;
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

export function componentHandle(component: Component, to: View['component']) {
  function fail(...path: string[]): never {
    return refuse('contributes', to.uses ?? 'own', to.name, ...path);
  }

  function place(given: unknown = {}): FilledView {
    // Anything else than an object is refused with the props.
    const { css: written, ...props } = isRecord(given)
      ? given
      : { css: undefined };
    const css = joinedCss(written);
    stylesOf(component, css, fail);

    return {
      type: 'component',
      component: to,
      props: checkProps(component, isRecord(given) ? props : given, fail),
      ...(css !== undefined && { css: css as FilledView['css'] }),
    };
  }

  return Object.assign(place, { [referred]: to });
}

/** What to draw for a view: a component of `owner`, with these props. */
export interface ResolvedView {
  owner: UsablePlugin;
  name: string;
  props: Record<string, unknown>;
  /** The props that do an action, and which one each of them does. */
  actions: Readonly<Record<string, ResolvedCapability>>;
  /** The class of each of its parts, which is empty for one without CSS. */
  parts: Readonly<Record<string, string>>;
  /** What was given for each of its parts, which is empty without any. */
  css: Readonly<Record<string, string>>;
  /** The CSS that has to be on the page for those classes. */
  styles: readonly PartStyle[];
}

/**
 * Checks what the code of a plugin gives a component of `owner`. It gives a
 * function for each prop that does an action.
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

  const { part: component } = found;

  function fail(...path: string[]): never {
    throw partError(owner, name, { step: 'props', property: path.join('.') });
  }

  const props = Object.entries(component.props ?? {});
  const does = props.filter(([, schema]) => doesAction(schema));
  const functions = Object.fromEntries(
    does.flatMap(([prop, schema]) => {
      const { [prop]: value } = given;

      if (typeof value === 'function') {
        // A view can count on a promise, whatever the function gives.
        return [[prop, async () => void (await value())]];
      }

      const canLeaveOut =
        value === undefined &&
        !('issues' in schema['~standard'].validate(undefined));

      return canLeaveOut ? [] : fail(prop);
    }),
  );
  const isData = ([prop]: [string, unknown]) =>
    !does.some(([name]) => name === prop);

  return {
    owner,
    name,
    props: {
      ...checkProps(
        { ...component, props: Object.fromEntries(props.filter(isData)) },
        Object.fromEntries(Object.entries(given).filter(isData)),
        fail,
      ),
      ...functions,
    },
    actions: {},
    ...stylesOf(component, joinedCss(css), fail),
  };
}

/**
 * Finds what a view of `plugin` draws. `given` is what the placeholder has for
 * it, of which the component gets only the props it takes.
 */
export function resolveView(
  plugin: FeaturePlugin,
  view: View,
  given: Readonly<Record<string, unknown>> = {},
): ResolvedView {
  const found = find(plugin, view.component);

  if (found?.kind !== 'component') {
    throw new InvalidViewError({ property: 'component' });
  }

  const { owner, part: component } = found;
  const props =
    view.props ??
    Object.fromEntries(
      Object.entries(given).filter(([name]) =>
        Object.hasOwn(component.props ?? {}, name),
      ),
    );

  function fail(...path: string[]): never {
    throw partError(owner, view.component.name, {
      step: 'props',
      property: path.join('.'),
    });
  }

  const checked = checkProps(component, props, fail);

  return {
    owner,
    name: view.component.name,
    props: checked,
    actions: Object.fromEntries(
      Object.entries(component.props ?? {})
        .filter(([name, schema]) => doesAction(schema) && checked[name])
        .map(([name]) => [
          name,
          // It is of the plugin that placed the view, as it chose the action.
          resolveCapability(plugin, checked[name] as CapabilityRef),
        ]),
    ),
    ...stylesOf(component, view.css, fail),
  };
}
