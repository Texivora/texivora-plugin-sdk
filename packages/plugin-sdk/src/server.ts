import { z } from 'zod';
import {
  type Action,
  type CapabilityName,
  type CapabilityOf,
  capabilitiesOf,
  capabilityRefSchema,
  type Declared,
  type HandlerInput,
  type HandlerOutput,
  validateValue,
} from './capability.js';
import { ExecutionFailedError } from './errors/execution-failed.js';
import { InvalidHandlersError } from './errors/invalid-handlers.js';
import { InvalidInputError } from './errors/invalid-input.js';
import { InvalidPluginError } from './errors/invalid-plugin.js';
import { InvalidRequestError } from './errors/invalid-request.js';
import { PermissionDeniedError } from './errors/permission-denied.js';
import { UnknownCapabilityError } from './errors/unknown-capability.js';
import type { FeaturePlugin } from './feature.js';
import { type Plugin, parsePlugin } from './plugin.js';

export interface ExecutionContext {
  readonly executionId: string;
  readonly actor: { readonly id: string };
  readonly scope: {
    readonly applicationId: string;
    readonly installationId: string;
  };
}

/** It can have other fields, which are ignored. */
const requestSchema = z.object({
  kind: capabilityRefSchema.shape.kind,
  name: z.string(),
  input: z.unknown().optional(),
});

export type CapabilityRequest = z.infer<typeof requestSchema>;

export interface ExecutionHost {
  /** Trusted server context, never copied from a request payload. */
  context: ExecutionContext;
  /**
   * Must check the current installation and scope, and whether the actor can
   * use this query or action, on every call.
   */
  authorize(
    capability: Pick<CapabilityRequest, 'kind' | 'name'>,
    context: ExecutionContext,
  ): boolean | Promise<boolean>;
}

type Handler<C> = (
  context: ExecutionContext,
  input: HandlerInput<C>,
) => HandlerOutput<C> | Promise<HandlerOutput<C>>;

/**
 * A handler for any other name. It is a method, as those may take less, and the
 * handlers of the names that are written out have to fit it too.
 */
interface OtherHandler<C> {
  call(...args: Parameters<Handler<C>>): ReturnType<Handler<C>>;
}

// It goes over the fields themselves, as a union of their names loses the
// written out ones when any other text is a name too.
type Handlers<P extends FeaturePlugin, K extends 'queries' | 'actions'> = [
  CapabilityName<P, K>,
] extends [never]
  ? Readonly<Record<string, never>>
  : {
      [Name in keyof Declared<P, K> as [
        CapabilityOf<P, K, Name & CapabilityName<P, K>>,
      ] extends [never]
        ? never
        : Name & CapabilityName<P, K>]: string extends Name
        ? OtherHandler<CapabilityOf<P, K, Name & CapabilityName<P, K>>>['call']
        : Handler<CapabilityOf<P, K, Name & CapabilityName<P, K>>>;
    };

/** A function for each query and action of `P`, offered or its own. */
export type ServerHandlers<P extends FeaturePlugin> = {
  queries: Handlers<P, 'queries'>;
  actions: Handlers<P, 'actions'>;
};

/** Binds handlers to the contract without exposing a transport or choosing a database. */
export function defineServer<const P extends Plugin<'feature'>>(
  plugin: P,
  handlers: ServerHandlers<P>,
) {
  // A copy, so that nothing can change it after this.
  const checked = parsePlugin(plugin);

  if (checked.type !== 'feature') {
    throw new InvalidPluginError({ property: 'type' });
  }

  const declared = {
    query: capabilitiesOf(checked, 'query'),
    action: capabilitiesOf(checked, 'action'),
  };
  // Types are given up only here. The ones above are for whoever writes these.
  const implemented = {
    query: new Map(Object.entries(handlers.queries)),
    action: new Map(Object.entries(handlers.actions)),
  } as Record<CapabilityRequest['kind'], Map<string, Handler<Action>>>;

  for (const kind of ['query', 'action'] as const) {
    if (
      declared[kind].size !== implemented[kind].size ||
      [...declared[kind].keys()].some(
        (name) => typeof implemented[kind].get(name) !== 'function',
      )
    ) {
      throw new InvalidHandlersError();
    }
  }

  return {
    async execute(received: unknown, host: ExecutionHost): Promise<unknown> {
      const parsed = requestSchema.safeParse(received);

      if (!parsed.success) {
        throw new InvalidRequestError();
      }

      const { kind, name, input: sent } = parsed.data;
      const capability = declared[kind].get(name);
      const handler = implemented[kind].get(name);

      if (!capability || !handler) {
        throw new UnknownCapabilityError();
      }

      let context: ExecutionContext;

      try {
        context = structuredClone(host.context);
        const allowed = await host.authorize({ kind, name }, context);

        if (allowed !== true) {
          throw new PermissionDeniedError();
        }
      } catch {
        throw new PermissionDeniedError();
      }

      const input = capability.input
        ? await validateValue(capability.input, sent, 'invalid_input')
        : undefined;

      if (!capability.input && sent !== undefined) {
        throw new InvalidInputError();
      }

      let output: unknown;

      try {
        output = await handler(context, input);
      } catch {
        throw new ExecutionFailedError();
      }

      return capability.output
        ? validateValue(capability.output, output, 'invalid_output')
        : undefined;
    },
  };
}
