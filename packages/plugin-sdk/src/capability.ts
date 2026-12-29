import type { StandardSchemaV1 } from '@standard-schema/spec';
import { z } from 'zod';
import { InvalidInputError } from './errors/invalid-input.js';
import { InvalidOutputError } from './errors/invalid-output.js';
import { standardSchema } from './utils.js';

export const permissionSchema = z.enum(['read', 'write']);

export type Permission = z.infer<typeof permissionSchema>;

const permissionDefinitionSchema = z.strictObject({ description: z.string() });

export type PermissionDefinition = z.infer<typeof permissionDefinitionSchema>;

const capabilitySchema = z.strictObject({
  description: z.string().optional(),
  permission: permissionSchema,
  input: standardSchema.optional(),
  output: standardSchema,
});

export type Capability = z.infer<typeof capabilitySchema>;

export const capabilityContractSchema = z.strictObject({
  permissions: z
    .strictObject({
      read: permissionDefinitionSchema.optional(),
      write: permissionDefinitionSchema.optional(),
    })
    .readonly()
    .optional(),
  queries: z.record(z.string(), capabilitySchema).readonly().optional(),
  actions: z.record(z.string(), capabilitySchema).readonly().optional(),
});

export type CapabilityContract = z.infer<typeof capabilityContractSchema>;

export type CapabilityMap<P, K extends 'queries' | 'actions'> =
  P extends Record<K, infer C extends Readonly<Record<string, Capability>>>
    ? C
    : Record<never, never>;

export type HandlerInput<C extends Capability> = C extends {
  input: infer S extends StandardSchemaV1;
}
  ? StandardSchemaV1.InferOutput<S>
  : undefined;
export type ClientArgs<C> = C extends {
  input: infer S extends StandardSchemaV1;
}
  ? [input: StandardSchemaV1.InferInput<S>]
  : [];
export type CapabilityOutput<C> = C extends {
  output: infer S extends StandardSchemaV1;
}
  ? StandardSchemaV1.InferOutput<S>
  : never;
export type HandlerOutput<C extends Capability> = StandardSchemaV1.InferInput<
  C['output']
>;

export async function validateValue(
  schema: StandardSchemaV1,
  value: unknown,
  code: 'invalid_input' | 'invalid_output',
): Promise<unknown> {
  const error =
    code === 'invalid_input' ? InvalidInputError : InvalidOutputError;

  try {
    const result = await schema['~standard'].validate(value);

    if (result.issues) {
      throw new error();
    }

    return result.value;
  } catch {
    throw new error();
  }
}
