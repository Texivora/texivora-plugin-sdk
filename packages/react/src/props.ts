import type {
  ActionRef,
  Component,
  ComponentProps,
  GivesOf,
  PropsInCode,
  PropsInput,
  PropsOf,
} from '@texivora/plugin-sdk';
import type { ComponentType } from 'react';

/** What draws the component that a prop is, or `Value` for any other prop. */
type Drawn<Schema, Value> = [GivesOf<Schema>] extends [never]
  ? Value
  : ComponentType<PropsInCode<GivesOf<Schema>>> | Extract<Value, undefined>;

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

type Input<C extends Component> = PropsInput<PropsOf<C>>;

/**
 * What code gives a component: a function for each prop that does an action,
 * and a React component for each one that is a component.
 */
export type PropsFromCode<C extends Component> = {
  [Name in keyof Input<C>]: Drawn<
    SchemaOf<C, Name>,
    | Exclude<Input<C>[Name], ActionRef>
    | ([Extract<Input<C>[Name], ActionRef>] extends [never]
        ? never
        : () => unknown)
  >;
};
