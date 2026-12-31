import {
  type CapabilityNameWithout,
  type CapabilityOf,
  type CapabilityOutput,
  type ClientArgs,
  capabilitiesOf,
} from './capability.js';
import { createClient } from './client.js';
import { isSamePlugin } from './contributions.js';
import { UnknownCapabilityError } from './errors/unknown-capability.js';
import { UnusedPluginError } from './errors/unused-plugin.js';
import type { FeaturePlugin } from './feature.js';
import { fileIdSchema, type OpenedFile, withUploads } from './files.js';
import type { CapabilityRequest, ExecutionContext } from './server.js';

/** Only its own plugin can use the first kind, and no server the second. */
type UsableName<
  P extends FeaturePlugin,
  Field extends 'queries' | 'actions',
> = CapabilityNameWithout<P, Field, { internal: true } | { browser: true }>;

/** What a query gets of a plugin in its `uses`. */
export interface PluginReader<P extends FeaturePlugin> {
  query<Name extends UsableName<P, 'queries'>>(
    name: Name,
    ...args: ClientArgs<CapabilityOf<P, 'queries', Name>>
  ): Promise<CapabilityOutput<CapabilityOf<P, 'queries', Name>>>;
  /** Opens a file of that plugin, or gives nothing when it has none. */
  openFile(id: string): Promise<OpenedFile | undefined>;
}

/** What an action gets of a plugin in its `uses`. */
export interface PluginAccess<P extends FeaturePlugin> extends PluginReader<P> {
  action<Name extends UsableName<P, 'actions'>>(
    name: Name,
    ...args: ClientArgs<CapabilityOf<P, 'actions', Name>>
  ): Promise<CapabilityOutput<CapabilityOf<P, 'actions', Name>>>;
}

/**
 * What a host does so that a server can use other plugins. The context is of
 * the plugin that uses the other one, so the installation of the other one has
 * to be found, and what the actor can do with that has to be checked.
 */
export interface UseHost {
  /**
   * Runs a query or an action of another plugin, and gives what its
   * `defineServer` gave. It checks that the actor can use it, the same way as
   * when they ask for it themselves.
   */
  usePlugin?(
    plugin: FeaturePlugin,
    request: CapabilityRequest,
    context: ExecutionContext,
  ): Promise<unknown>;
  /**
   * Keeps a file for a query or an action of another plugin, which finds it
   * with `files.open`, and gives its `id`. It comes before `usePlugin`, so it
   * has to check first that the actor can use that query or action.
   */
  giveFile?(
    plugin: FeaturePlugin,
    given: Pick<CapabilityRequest, 'kind' | 'name'> & { file: Blob },
    context: ExecutionContext,
  ): Promise<string>;
  /** Finds a file of another plugin in this scope, if the actor can open it. */
  openFileOf?(
    plugin: FeaturePlugin,
    id: string,
    context: ExecutionContext,
  ): Promise<OpenedFile | undefined>;
}

function missing(method: keyof UseHost) {
  return new Error(`A host needs \`${method}\` for a plugin to use another`);
}

/** What one call uses other plugins with, until `close`. */
export function useFor(
  caller: FeaturePlugin,
  host: UseHost,
  context: ExecutionContext,
) {
  let isOpen = true;
  const failures = new WeakSet<object>();

  function check() {
    if (!isOpen) {
      throw new Error('The call that `use` was for has ended');
    }
  }

  function access<P extends FeaturePlugin>(plugin: P): PluginAccess<P> {
    check();

    if (
      !Object.values(caller.uses ?? {}).some((used) =>
        isSamePlugin(used, plugin),
      )
    ) {
      throw new UnusedPluginError({ plugin: plugin.name, caller: caller.name });
    }

    async function run(request: CapabilityRequest) {
      check();
      const asked = capabilitiesOf(plugin, request.kind).get(request.name);

      // The types refuse these too, for a plugin that they know.
      if (!asked || asked.internal || asked.browser) {
        throw new UnknownCapabilityError();
      }

      if (!host.usePlugin) {
        throw missing('usePlugin');
      }

      const input = await withUploads(request.input, async (file) => {
        check();

        if (!host.giveFile) {
          throw missing('giveFile');
        }

        const { kind, name } = request;

        return host.giveFile(plugin, { kind, name, file }, context);
      });
      check();

      return host.usePlugin(plugin, { ...request, input }, context);
    }

    const { query, action } = createClient(plugin, run);

    /** Remembers what it threw, to tell it from errors of the caller itself. */
    function remember<Args extends unknown[], Output>(
      call: (...args: Args) => Promise<Output>,
    ) {
      return async (...args: Args) => {
        try {
          return await call(...args);
        } catch (error) {
          if (error instanceof Error) {
            failures.add(error);
          }

          throw error;
        }
      };
    }

    return Object.freeze({
      query: remember(query) as typeof query,
      action: remember(action) as typeof action,
      openFile: remember(async (id: string) => {
        check();

        if (!host.openFileOf) {
          throw missing('openFileOf');
        }

        return host.openFileOf(plugin, fileIdSchema.parse(id), context);
      }),
    });
  }

  function read<P extends FeaturePlugin>(plugin: P): PluginReader<P> {
    const { query, openFile } = access(plugin);

    return Object.freeze({ query, openFile });
  }

  return {
    access,
    read,
    /** Whether a query or an action of another plugin threw it. */
    isFailure: (error: unknown) =>
      error instanceof Error && failures.has(error),
    close: () => {
      isOpen = false;
    },
  };
}
