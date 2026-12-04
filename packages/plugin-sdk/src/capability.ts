import type { StandardSchemaV1 } from '@standard-schema/spec';

export interface Capability {
  description?: string;
  permission: string;
  input?: StandardSchemaV1;
  output: StandardSchemaV1;
}

export interface Permission {
  description: string;
}

export interface CapabilityContract {
  permissions?: Readonly<Record<string, Permission>>;
  queries?: Readonly<Record<string, Capability>>;
  actions?: Readonly<Record<string, Capability>>;
}

export function assertContract(contract: CapabilityContract) {
  for (const capabilities of [contract.queries, contract.actions]) {
    for (const capability of Object.values(capabilities ?? {})) {
      if (!Object.hasOwn(contract.permissions ?? {}, capability.permission)) {
        throw new Error('Capability references an undeclared permission');
      }

      for (const schema of [capability.output, ...(capability.input ? [capability.input] : [])]) {
        if (schema?.['~standard']?.version !== 1 || typeof schema['~standard'].validate !== 'function') {
          throw new Error('Capabilities require Standard Schema v1 validators');
        }
      }
    }
  }
}

export type CapabilityMap<P, K extends 'queries' | 'actions'> =
  P extends Record<K, infer C extends Readonly<Record<string, Capability>>> ? C : Record<never, never>;
type PermissionOf<C> = C extends { permission: infer Name extends string } ? Name : never;
type PermissionNames<P> = PermissionOf<
  CapabilityMap<P, 'queries'>[keyof CapabilityMap<P, 'queries'>] | CapabilityMap<P, 'actions'>[keyof CapabilityMap<P, 'actions'>]
>;
type DeclaredPermissions<P> = P extends { permissions: infer Permissions } ? keyof Permissions : never;

export type ValidPermissions<P> =
  Exclude<PermissionNames<P>, DeclaredPermissions<P>> extends never ? unknown : { readonly undeclaredPermission: never };

export type HandlerInput<C extends Capability> = C extends { input: infer S extends StandardSchemaV1 }
  ? StandardSchemaV1.InferOutput<S>
  : undefined;
export type ClientArgs<C> = C extends { input: infer S extends StandardSchemaV1 } ? [input: StandardSchemaV1.InferInput<S>] : [];
export type CapabilityOutput<C> = C extends { output: infer S extends StandardSchemaV1 } ? StandardSchemaV1.InferOutput<S> : never;
export type HandlerOutput<C extends Capability> = StandardSchemaV1.InferInput<C['output']>;

export type CapabilityErrorCode =
  'invalid_request' | 'unknown_capability' | 'permission_denied' | 'invalid_input' | 'invalid_output' | 'execution_failed';

/** Safe boundary error: schema issues, payloads and original errors are not retained. */
export class CapabilityError extends Error {
  constructor(readonly code: CapabilityErrorCode) {
    super(code);
    this.name = 'CapabilityError';
  }
}

export async function validateValue(schema: StandardSchemaV1, value: unknown, code: 'invalid_input' | 'invalid_output'): Promise<unknown> {
  try {
    const result = await schema['~standard'].validate(value);

    if (result.issues) {
      throw new CapabilityError(code);
    }

    return result.value;
  } catch {
    throw new CapabilityError(code);
  }
}
