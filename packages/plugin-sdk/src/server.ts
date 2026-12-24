import type {
  Capability,
  CapabilityMap,
  HandlerInput,
  HandlerOutput,
} from './capability.js';
import { validateValue } from './capability.js';
import { ExecutionFailedError } from './errors/execution-failed.js';
import { InvalidHandlersError } from './errors/invalid-handlers.js';
import { InvalidInputError } from './errors/invalid-input.js';
import { InvalidRequestError } from './errors/invalid-request.js';
import { PermissionDeniedError } from './errors/permission-denied.js';
import { UnknownCapabilityError } from './errors/unknown-capability.js';
import { assertPlugin, type Plugin } from './plugin.js';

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
    capability: {
      kind: 'query' | 'action';
      name: string;
      permission: Capability['permission'];
    },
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

export type ServerHandlers<P extends Plugin<'feature'>> = {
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
export function defineServer<const P extends Plugin<'feature'>>(
  plugin: P,
  handlers: ServerHandlers<P>,
) {
  assertPlugin(plugin);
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
      throw new InvalidHandlersError();
    }
  }

  return {
    async execute(request: unknown, host: ExecutionHost): Promise<unknown> {
      if (!isRequest(request)) {
        throw new InvalidRequestError();
      }

      const kind = request.kind === 'query' ? 'queries' : 'actions';
      const capabilities = declarations[kind];

      if (!Object.hasOwn(capabilities, request.name)) {
        throw new UnknownCapabilityError();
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
          throw new PermissionDeniedError();
        }
      } catch {
        throw new PermissionDeniedError();
      }

      const input = capability.input
        ? await validateValue(capability.input, request.input, 'invalid_input')
        : undefined;

      if (!capability.input && request.input !== undefined) {
        throw new InvalidInputError();
      }

      let output: unknown;

      try {
        output = await handler(context, input);
      } catch {
        throw new ExecutionFailedError();
      }

      return validateValue(capability.output, output, 'invalid_output');
    },
  };
}
