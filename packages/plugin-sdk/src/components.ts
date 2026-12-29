import {
  type PropDefinitions,
  PropError,
  type ResolveInputPropsAsDefined,
  type ResolvePropsAsDefined,
  validateProps,
} from '@jfdevelops/react-layout-validator';
import { z } from 'zod';
import { InvalidViewError } from './errors/invalid-view.js';
import type { FeaturePlugin } from './feature.js';
import { keySchema } from './key.js';
import { refuse } from './refusal.js';
import { isRecord, standardSchema } from './utils.js';

export const componentSchema = z.strictObject({
  kind: z.literal('component'),
  /**
   * A schema for each prop. They have to check without waiting. React keeps
   * `key` to itself, and `ref` for a class.
   */
  props: z.record(
    keySchema.refine((name) => name !== 'key' && name !== 'ref'),
    standardSchema,
  ),
});

type AnyComponent = z.infer<typeof componentSchema>;

/** Something that a plugin can draw. How it does is in the plugin's views. */
export type Component<Props extends PropDefinitions = AnyComponent['props']> =
  Omit<AnyComponent, 'props'> & { props: Props };

/** The props that a component is drawn with. */
export type ComponentProps<C extends Component> = ResolvePropsAsDefined<
  C['props']
>;

/**
 * A component of a plugin. In `offers` other plugins can use it, and in
 * `components` only its own plugin can.
 */
export function component(options?: { props?: never }): Component<{}>;

export function component<const Props extends PropDefinitions>(options: {
  props: Props;
}): Component<Props>;

export function component({ props = {} }: { props?: PropDefinitions } = {}) {
  return { kind: 'component', props };
}

const filledViewSchema = z.strictObject({
  type: z.literal('component'),
  component: z.strictObject({
    /** The name in `uses`. Without it, the component is the plugin's own. */
    uses: keySchema.optional(),
    name: keySchema,
  }),
  /** Left out when the placeholder gives them. */
  props: z.custom<Record<string, unknown>>(isRecord),
});

const viewSchema = filledViewSchema.partial({ props: true });

type FilledView = z.infer<typeof filledViewSchema>;

/** Which component to draw, as plain data, and its props if it has them. */
export type View = z.infer<typeof viewSchema>;

// Never there when it runs. It says what a component takes.
declare const takes: unique symbol;

/** A component that can be drawn with `Given`, because it takes no more. */
type DrawableWith<Given> = { readonly [takes]: (given: Given) => void };

type PropsInput<Props extends PropDefinitions> =
  ResolveInputPropsAsDefined<Props>;

/**
 * What `contributes` gets for a component. Called, it is a view with these
 * props. Not called, it is a view that gets its props from the placeholder.
 */
export type ComponentHandle<Props extends PropDefinitions> = ((
  ...props: {} extends PropsInput<Props>
    ? [props?: PropsInput<Props>]
    : [props: PropsInput<Props>]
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
  { props: definitions }: Component,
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

export function componentHandle(offer: Component, to: View['component']) {
  const place = (props: unknown = {}): FilledView => ({
    type: 'component',
    component: to,
    props: checkProps(offer, props, (...path) =>
      refuse('contributes', to.uses ?? 'own', to.name, ...path),
    ),
  });

  return Object.assign(place, { [referred]: to });
}

function componentOf(plugin: FeaturePlugin, { uses, name }: View['component']) {
  const owner =
    uses === undefined
      ? plugin
      : Object.hasOwn(plugin.uses ?? {}, uses) && plugin.uses?.[uses];

  if (!owner) {
    return undefined;
  }

  const components = {
    ...owner.offers,
    // Private to the plugin that has them.
    ...(owner === plugin && owner.components),
  };
  const found = Object.hasOwn(components, name) ? components[name] : undefined;

  return found?.kind === 'component' ? { owner, component: found } : undefined;
}

/** What to draw for a view: a component of `owner`, with these props. */
export interface ResolvedView {
  owner: FeaturePlugin;
  name: string;
  props: Record<string, unknown>;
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
  const found = componentOf(plugin, view.component);

  if (!found) {
    throw new InvalidViewError({ property: 'component' });
  }

  const { owner, component } = found;
  const props =
    view.props ??
    Object.fromEntries(
      Object.entries(given).filter(([name]) =>
        Object.hasOwn(component.props, name),
      ),
    );

  return {
    owner,
    name: view.component.name,
    props: checkProps(component, props, (...path) => {
      throw new InvalidViewError({ property: ['props', ...path].join('.') });
    }),
  };
}
