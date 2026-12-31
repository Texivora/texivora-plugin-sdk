import { z } from 'zod';
import {
  type Action,
  type CapabilityNameWithout,
  type CapabilityOf,
  capabilitiesOf,
  capabilityRefSchema,
  type HandlerInput,
  type HandlerOutput,
  validateValue,
} from './capability.js';
import { InvalidHandlersError } from './errors/invalid-handlers.js';
import { InvalidPluginError } from './errors/invalid-plugin.js';
import { InvalidRequestError } from './errors/invalid-request.js';
import { PermissionDeniedError } from './errors/permission-denied.js';
import { UnknownCapabilityError } from './errors/unknown-capability.js';
import type { FeaturePlugin } from './feature.js';
import {
  filesFor,
  type OpenedFile,
  type PluginFileReader,
  type PluginFiles,
  type StoredFile,
} from './files.js';
import { type Plugin, parsePlugin } from './plugin.js';
import { isErrorOf, isPluginError, partError } from './plugin-errors.js';
import { type PluginStorage, storageFor } from './storage.js';
import {
  type Commit,
  type PluginTables,
  type TableReaders,
  tablesSchema,
} from './tables.js';
import {
  type PluginAccess,
  type PluginReader,
  type UseHost,
  useFor,
} from './use.js';
import { freezeDeep, isRecord, issueProperty, type Strict } from './utils.js';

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
  readonly files: PluginFileReader;
  /** Another plugin, which has to be in `uses`. */
  use<P extends FeaturePlugin>(plugin: P): PluginReader<P>;
}

/** What an action gets. It writes with `commit`, and keeps files with `files`. */
export interface ActionContext<Tables extends PluginTables = PluginTables>
  extends QueryContext<Tables> {
  readonly commit: Commit<Tables>;
  readonly files: PluginFiles;
  use<P extends FeaturePlugin>(plugin: P): PluginAccess<P>;
}

/** It can have other fields, which are ignored. */
const requestSchema = z.object({
  kind: capabilityRefSchema.shape.kind,
  name: z.string(),
  input: z.unknown().optional(),
});

export type CapabilityRequest = z.infer<typeof requestSchema>;

interface FilesHost {
  /**
   * Keeps a file of the plugin. It must be kept for the scope, so that no other
   * plugin, application or workspace gets it by its `id`. The `id` comes from
   * what is in it, so one that is there already is the same file.
   */
  saveFile?(file: StoredFile, context: ExecutionContext): Promise<void>;
  /**
   * Finds a file that was kept for this plugin and scope, or gives nothing. It
   * must never give the file of another one.
   */
  openFile?(
    id: string,
    context: ExecutionContext,
  ): Promise<OpenedFile | undefined>;
}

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
    FilesHost &
    UseHost &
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

/** The names of those that a server runs. */
type ServerName<
  P extends FeaturePlugin,
  Field extends 'queries' | 'actions',
> = CapabilityNameWithout<P, Field, { browser: true }>;

type Handlers<
  P extends FeaturePlugin,
  Field extends 'queries' | 'actions',
  Context,
> = {
  [Name in ServerName<P, Field>]: Handler<
    CapabilityOf<P, Field, Name>,
    Context
  >;
} & ([ServerName<P, Field>] extends [never]
  ? Readonly<Record<string, never>>
  : unknown);

/** A function for each query and action of `P` that a server runs. */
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

function onServer(plugin: FeaturePlugin, kind: CapabilityRequest['kind']) {
  return new Map(
    [...capabilitiesOf(plugin, kind)].filter(([, { browser }]) => !browser),
  );
}

/** Goes by the code, as a host can have a copy of the SDK of its own. */
function isDenied(error: unknown) {
  return isRecord(error) && error['code'] === new PermissionDeniedError().code;
}

/**
 * What the function of a query or an action threw, as an error of that.
 * `isFromUse` is for what a plugin that it used threw.
 */
function failureOf(
  plugin: FeaturePlugin,
  name: string,
  cause: unknown,
  isFromUse: boolean,
) {
  // What a `commit` refused is not a failure of the plugin.
  if (isDenied(cause)) {
    return partError(plugin, name, { step: 'permission' }, { cause });
  }

  if (isErrorOf(plugin, cause) && cause.part === name) {
    return cause;
  }

  const isForPeople =
    isPluginError(cause) && (isFromUse || isErrorOf(plugin, cause));

  // Its author wrote the reason for people, here or in a plugin that it used.
  return isForPeople && cause.reason
    ? partError(
        plugin,
        name,
        { step: 'running', reason: cause.reason },
        { cause },
      )
    : partError(plugin, name, { step: 'running' }, { cause });
}

/** Binds handlers to the contract without exposing a transport or choosing a database. */
export function defineServer<
  const P extends Plugin<'feature'>,
  Tables extends PluginTables = Record<never, never>,
>(
  plugin: P,
  handlers: ServerHandlers<P, Tables> & {
    tables?: Strict<Tables, PluginTables>;
  },
) {
  // A copy, so that nothing can change it after this.
  const checked = parsePlugin(plugin);

  if (checked.type !== 'feature') {
    throw new InvalidPluginError({
      property: 'type',
      plugin: checked.name,
    });
  }

  // Inside of a function, TypeScript no longer knows that it is a feature.
  const feature: FeaturePlugin = checked;
  const tables = tablesSchema.safeParse(handlers.tables ?? {});

  if (!tables.success) {
    throw new InvalidPluginError({
      property: `tables.${issueProperty(tables.error.issues[0])}`,
      plugin: checked.name,
    });
  }

  const { data: declaredTables } = tables;
  const declared = {
    query: onServer(checked, 'query'),
    action: onServer(checked, 'action'),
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

  async function withHost(
    context: ExecutionContext,
    capability: Pick<CapabilityRequest, 'kind' | 'name'>,
    host: Partial<StorageHost> & FilesHost & UseHost,
  ) {
    const kept = filesFor({
      save: host.saveFile && ((file) => host.saveFile?.(file, context)),
      open: host.openFile && ((id) => host.openFile?.(id, context)),
    });
    // A query that writes would skip what decides who can change something.
    const isAction = capability.kind === 'action';
    const files = isAction ? kept.files : kept.reader;
    const others = useFor(feature, host, context);
    const use = isAction ? others.access : others.read;

    function closeBoth() {
      kept.close();
      others.close();
    }

    if (Object.keys(declaredTables).length === 0) {
      return {
        context: Object.freeze({ ...context, tables: {}, files, use }),
        close: closeBoth,
        isFromUse: others.isFailure,
      };
    }

    if (!host.storage) {
      throw new Error('A host needs `storage` to run a plugin with tables');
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
        ...(isAction && { commit }),
        files,
        use,
      }),
      close: () => {
        close();
        closeBoth();
      },
      isFromUse: others.isFailure,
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

      function failed(
        failure: Parameters<typeof partError>[2],
        cause: unknown,
      ) {
        return partError(plugin, name, failure, { cause });
      }

      let context: ExecutionContext;
      let allowed: unknown;

      try {
        context = structuredClone(host.context);
        freezeDeep(context);
        allowed = await host.authorize({ kind, name }, context);
      } catch (error) {
        throw failed({ step: 'permission' }, error);
      }

      if (allowed !== true) {
        throw partError(plugin, name, { step: 'permission' });
      }

      if (!capability.input && sent !== undefined) {
        throw partError(plugin, name, { step: 'input' });
      }

      const input =
        capability.input &&
        (await validateValue(capability.input, sent, (property, cause) =>
          failed({ step: 'input', property }, cause),
        ));

      let output: unknown;
      let call: Awaited<ReturnType<typeof withHost>> | undefined;

      try {
        call = await withHost(context, { kind, name }, host);
        output = await handler(call.context, input);
      } catch (error) {
        throw failureOf(plugin, name, error, call?.isFromUse(error) ?? false);
      } finally {
        call?.close();
      }

      return capability.output
        ? validateValue(capability.output, output, (property, cause) =>
            failed({ step: 'output', property }, cause),
          )
        : undefined;
    },
  };
}
