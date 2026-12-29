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
import { type PluginStorage, storageFor } from './storage.js';
import {
  type Commit,
  type PluginTables,
  type TableReaders,
  tablesSchema,
} from './tables.js';
import { freezeDeep, isRecord, issueProperty } from './utils.js';

export interface ExecutionContext {
  readonly executionId: string;
  readonly actor: { readonly id: string };
  readonly scope: {
    readonly workspaceId: string;
    /** Left out when the plugin runs for the whole workspace. */
    readonly applicationId?: string;
    readonly installationId: string;
  };
}

/** What a query gets. It can only read. */
export interface QueryContext<Tables extends PluginTables = PluginTables>
  extends ExecutionContext {
  readonly tables: TableReaders<Tables>;
}

/** What an action gets. It writes with `commit`. */
export interface ActionContext<Tables extends PluginTables = PluginTables>
  extends QueryContext<Tables> {
  readonly commit: Commit<Tables>;
}

/** It can have other fields, which are ignored. */
const requestSchema = z.object({
  kind: capabilityRefSchema.shape.kind,
  name: z.string(),
  input: z.unknown().optional(),
});

export type CapabilityRequest = z.infer<typeof requestSchema>;

interface StorageHost {
  /**
   * Keeps the rows of the plugin for one call, once that is authorized. It must
   * only reach rows of the scope: of its application for a table that belongs
   * to a project, and of its workspace for any other.
   */
  storage(
    tables: PluginTables,
    capability: Pick<CapabilityRequest, 'kind' | 'name'>,
    context: ExecutionContext,
  ): PluginStorage | Promise<PluginStorage>;
}

/** What runs a server. One for a plugin with tables needs `storage` too. */
export type ExecutionHost<Tables extends PluginTables = Record<never, never>> =
  CapabilityHost &
    (keyof Tables extends never ? Partial<StorageHost> : StorageHost);

interface CapabilityHost {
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

type Handler<C, Context = ExecutionContext> = (
  context: Context,
  input: HandlerInput<C>,
) => HandlerOutput<C> | PromiseLike<HandlerOutput<C>>;

/**
 * A handler for any other name. It is a method, as those may take less, and the
 * handlers of the names that are written out have to fit it too.
 */
interface OtherHandler<C, Context> {
  call(...args: Parameters<Handler<C, Context>>): ReturnType<Handler<C>>;
}

// It goes over the fields themselves, as a union of their names loses the
// written out ones when any other text is a name too.
type Handlers<
  P extends FeaturePlugin,
  K extends 'queries' | 'actions',
  Context,
> = [CapabilityName<P, K>] extends [never]
  ? Readonly<Record<string, never>>
  : {
      [Name in keyof Declared<P, K> as [
        CapabilityOf<P, K, Name & CapabilityName<P, K>>,
      ] extends [never]
        ? never
        : Name & CapabilityName<P, K>]: string extends Name
        ? OtherHandler<
            CapabilityOf<P, K, Name & CapabilityName<P, K>>,
            Context
          >['call']
        : Handler<CapabilityOf<P, K, Name & CapabilityName<P, K>>, Context>;
    };

/** A function for each query and action of `P`, offered or its own. */
export type ServerHandlers<
  P extends FeaturePlugin,
  Tables extends PluginTables = Record<never, never>,
> = {
  /** The tables that the plugin keeps its data in, by names of its own. */
  tables?: Tables;
  queries: Handlers<P, 'queries', QueryContext<Tables>>;
  actions: Handlers<P, 'actions', ActionContext<Tables>>;
  // Functions that use tables would find none if these were left out.
} & (keyof Tables extends never ? unknown : { tables: unknown });

/** Goes by the code, as a host can have a copy of the SDK of its own. */
function isDenied(error: unknown) {
  return isRecord(error) && error['code'] === new PermissionDeniedError().code;
}

/** Binds handlers to the contract without exposing a transport or choosing a database. */
export function defineServer<
  const P extends Plugin<'feature'>,
  Tables extends PluginTables = Record<never, never>,
>(plugin: P, handlers: ServerHandlers<P, Tables>) {
  // A copy, so that nothing can change it after this.
  const checked = parsePlugin(plugin);

  if (checked.type !== 'feature') {
    throw new InvalidPluginError({ property: 'type' });
  }

  const tables = tablesSchema.safeParse(handlers.tables ?? {});

  if (!tables.success) {
    throw new InvalidPluginError({
      property: `tables.${issueProperty(tables.error.issues[0])}`,
    });
  }

  const { data: declaredTables } = tables;
  const declared = {
    query: capabilitiesOf(checked, 'query'),
    action: capabilitiesOf(checked, 'action'),
  };
  // Types are given up only here. The ones above are for whoever writes these.
  const implemented = {
    query: new Map(Object.entries(handlers.queries)),
    action: new Map(Object.entries(handlers.actions)),
  } as Record<CapabilityRequest['kind'], Map<string, Handler<Action, object>>>;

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

  async function withStorage(
    context: ExecutionContext,
    capability: Pick<CapabilityRequest, 'kind' | 'name'>,
    host: Partial<StorageHost>,
  ) {
    if (Object.keys(declaredTables).length === 0) {
      return {
        context: Object.freeze({ ...context, tables: {} }),
        close: () => {},
      };
    }

    if (!host.storage) {
      throw new ExecutionFailedError();
    }

    const { tables, commit, close } = storageFor(
      declaredTables,
      context,
      await host.storage(declaredTables, capability, context),
    );

    return {
      context: Object.freeze({
        ...context,
        tables,
        // A query that writes would skip what decides who can change something.
        ...(capability.kind === 'action' && { commit }),
      }),
      close,
    };
  }

  return {
    async execute(
      received: unknown,
      host: ExecutionHost<Tables>,
    ): Promise<unknown> {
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
        freezeDeep(context);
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
      let close: (() => void) | undefined;

      try {
        const call = await withStorage(context, { kind, name }, host);
        close = call.close;
        output = await handler(call.context, input);
      } catch (error) {
        // What a `commit` refused is not a failure of the plugin.
        throw isDenied(error)
          ? new PermissionDeniedError()
          : new ExecutionFailedError();
      } finally {
        close?.();
      }

      return capability.output
        ? validateValue(capability.output, output, 'invalid_output')
        : undefined;
    },
  };
}
