import type { StandardSchemaV1 } from '@standard-schema/spec';
import { z } from 'zod';
import { InvalidInputError } from './errors/invalid-input.js';
import { InvalidOutputError } from './errors/invalid-output.js';
import { InvalidPropertyError } from './errors/invalid-property.js';
import { InvalidSchemaError } from './errors/invalid-schema.js';

export const permissionSchema = z.enum(['read', 'write']);

export type Permission = z.infer<typeof permissionSchema>;

export interface PermissionDefinition {
  description: string;
}

export interface Capability {
  description?: string;
  permission: Permission;
  input?: StandardSchemaV1;
  output: StandardSchemaV1;
}

export interface CapabilityContract {
  permissions?: Readonly<Partial<Record<Permission, PermissionDefinition>>>;
  queries?: Readonly<Record<string, Capability>>;
  actions?: Readonly<Record<string, Capability>>;
}

export function assertContract(contract: CapabilityContract) {
  for (const capabilities of [contract.queries, contract.actions]) {
    for (const capability of Object.values(capabilities ?? {})) {
      if (!permissionSchema.safeParse(capability.permission).success) {
        throw new InvalidPropertyError({ property: 'permission' });
      }

      for (const schema of [
        capability.output,
        ...(capability.input ? [capability.input] : []),
      ]) {
        if (
          schema?.['~standard']?.version !== 1 ||
          typeof schema['~standard'].validate !== 'function'
        ) {
          throw new InvalidSchemaError();
        }
      }
    }
  }
}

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
