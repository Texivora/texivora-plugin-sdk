import type {
  ActionRef,
  Component,
  ComponentProps,
  GivesOf,
  PropsInput,
  PropsOf,
} from '@texivora/plugin-sdk';
import type { ComponentType } from 'react';

type PropDefinitions = NonNullable<Component['props']>;

/** What draws the component that a prop is, or `Value` for any other prop. */
type Drawn<Schema, Value> = [GivesOf<Schema>] extends [never]
  ? Value
  : ComponentType<GivenInCode<GivesOf<Schema>>> | Extract<Value, undefined>;

/**
 * What code gives for these props: a function for one that does an action, and
 * a React component for one that is a component.
 */
type GivenInCode<Props extends PropDefinitions> = {
  [Name in keyof PropsInput<Props>]: Drawn<
    Name extends keyof Props ? Props[Name] : never,
    | Exclude<PropsInput<Props>[Name], ActionRef>
    | ([Extract<PropsInput<Props>[Name], ActionRef>] extends [never]
        ? never
        : () => unknown)
  >;
};

type SchemaOf<C extends Component, Name> = Name extends keyof PropsOf<C>
  ? PropsOf<C>[Name]
  : never;

/** What the view of a component gets. */
export type PropsInView<C extends Component> = {
  [Name in keyof ComponentProps<C>]: Drawn<
    SchemaOf<C, Name>,
    ComponentProps<C>[Name]
  >;
};

/** What code gives a component. */
export type PropsFromCode<C extends Component> = GivenInCode<PropsOf<C>>;
