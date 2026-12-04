import type {
  Capability,
  CapabilityMap,
  HandlerInput,
  HandlerOutput,
} from './capability.js';
import { assertContract, validateValue } from './capability.js';
import type { Plugin } from './definition.js';
import { CapabilityError } from './errors/capability.js';
import { DefinitionError } from './errors/definition.js';

export interface ExecutionContext {
  readonly executionId: string;
  readonly actor: { readonly id: string };
  readonly scope: {
    readonly applicationId: string;
    readonly installationId: string;
  };
}

export interface CapabilityRequest {
  kind: 'query' | 'action';
  name: string;
  input?: unknown;
}

export interface ExecutionHost {
  /** Trusted server context, never copied from a request payload. */
  context: ExecutionContext;
  /** Must check current installation, scope, actor access and permission on every call. */
  authorize(
    capability: { kind: 'query' | 'action'; name: string; permission: string },
    context: ExecutionContext,
  ): boolean | Promise<boolean>;
}

type Handlers<C extends Readonly<Record<string, Capability>>> =
  keyof C extends never
    ? Readonly<Record<string, never>>
    : {
        [K in keyof C]: (
          context: ExecutionContext,
          input: HandlerInput<C[K]>,
        ) => HandlerOutput<C[K]> | Promise<HandlerOutput<C[K]>>;
      };

export type ServerHandlers<P extends Plugin> = {
  queries: Handlers<CapabilityMap<P, 'queries'>>;
  actions: Handlers<CapabilityMap<P, 'actions'>>;
};

function isRequest(value: unknown): value is CapabilityRequest {
  if (typeof value !== 'object' || value === null) {
    return false;
  }

  return (
    'kind' in value &&
    (value.kind === 'query' || value.kind === 'action') &&
    'name' in value &&
    typeof value.name === 'string'
  );
}

/** Binds handlers to the contract without exposing a transport or choosing a database. */
export function defineServer<const P extends Plugin>(
  plugin: P,
  handlers: ServerHandlers<P>,
) {
  assertContract(plugin);
  const declarations = {
    queries: Object.fromEntries(
      Object.entries(plugin.queries ?? {}).map(([name, capability]) => [
        name,
        { ...capability },
      ]),
    ),
    actions: Object.fromEntries(
      Object.entries(plugin.actions ?? {}).map(([name, capability]) => [
        name,
        { ...capability },
      ]),
    ),
  };
  // Erasure is confined to dispatch; mapped handler types above preserve author inference.
  const dispatch = {
    queries: { ...handlers.queries },
    actions: { ...handlers.actions },
  } as {
    queries: Record<
      string,
      (context: ExecutionContext, input: unknown) => unknown
    >;
    actions: Record<
      string,
      (context: ExecutionContext, input: unknown) => unknown
    >;
  };

  for (const kind of ['queries', 'actions'] as const) {
    const declared = Object.keys(declarations[kind]);
    const implemented = Object.keys(dispatch[kind]);

    if (
      declared.length !== implemented.length ||
      declared.some(
        (name) =>
          !Object.hasOwn(dispatch[kind], name) ||
          typeof dispatch[kind][name] !== 'function',
      )
    ) {
      throw new DefinitionError('invalid_handlers');
    }
  }

  return {
    async execute(request: unknown, host: ExecutionHost): Promise<unknown> {
      if (!isRequest(request)) {
        throw new CapabilityError('invalid_request');
      }

      const kind = request.kind === 'query' ? 'queries' : 'actions';
      const capabilities = declarations[kind];

      if (!Object.hasOwn(capabilities, request.name)) {
        throw new CapabilityError('unknown_capability');
      }

      const capability = capabilities[request.name]!;
      const handler = dispatch[kind][request.name]!;
      let context: ExecutionContext;

      try {
        context = structuredClone(host.context);
        const allowed = await host.authorize(
          {
            kind: request.kind,
            name: request.name,
            permission: capability.permission,
          },
          context,
        );

        if (allowed !== true) {
          throw new CapabilityError('permission_denied');
        }
      } catch {
        throw new CapabilityError('permission_denied');
      }

      const input = capability.input
        ? await validateValue(capability.input, request.input, 'invalid_input')
        : undefined;

      if (!capability.input && request.input !== undefined) {
        throw new CapabilityError('invalid_input');
      }

      let output: unknown;

      try {
        output = await handler(context, input);
      } catch {
        throw new CapabilityError('execution_failed');
      }

      return validateValue(capability.output, output, 'invalid_output');
    },
  };
}
