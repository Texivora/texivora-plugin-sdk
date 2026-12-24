import type { StandardSchemaV1 } from '@standard-schema/spec';

type Keys<Shape> = Shape extends unknown ? keyof Shape : never;
type At<Shape, Key> = Shape extends unknown
  ? Key extends keyof Shape
    ? Shape[Key]
    : never
  : never;
type Leaf =
  | StandardSchemaV1
  | readonly unknown[]
  | string
  | number
  | boolean
  | undefined;

/**
 * `T` with every field `Shape` does not have turned into `never`. A generic
 * parameter that only extends a type takes any extra field, at every depth.
 */
export type Strict<T, Shape> = T extends Leaf
  ? T
  : {
      [Key in keyof T]: Key extends Keys<Shape>
        ? Strict<T[Key], NonNullable<At<Shape, Key>>>
        : never;
    };
