import { capabilitiesOf } from './capability.js';
import { type Client, createClient } from './client.js';
import { isSamePlugin } from './contributions.js';
import { UnknownCapabilityError } from './errors/unknown-capability.js';
import { UnusedPluginError } from './errors/unused-plugin.js';
import type { FeaturePlugin } from './feature.js';
import { fileIdSchema, type OpenedFile, withUploads } from './files.js';
import type { CapabilityRequest, ExecutionContext } from './server.js';

/** What a query gets of a plugin in its `uses`. */
export interface PluginReader<P extends FeaturePlugin>
  extends Pick<Client<P>, 'query'> {
  /** Opens a file of that plugin, or gives nothing when it has none. */
  openFile(id: string): Promise<OpenedFile | undefined>;
}

/** What an action gets of a plugin in its `uses`. */
export interface PluginAccess<P extends FeaturePlugin>
  extends PluginReader<P>,
    Pick<Client<P>, 'action'> {}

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

    const { query, action } = createClient(plugin, async (request) => {
      check();
      const asked = capabilitiesOf(plugin, request.kind).get(request.name);

      // Only its own plugin can use the first kind, and no server the second.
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
    });

    return Object.freeze({
      query,
      action,
      openFile: async (id: string) => {
        check();

        if (!host.openFileOf) {
          throw missing('openFileOf');
        }

        return host.openFileOf(plugin, fileIdSchema.parse(id), context);
      },
    });
  }

  function read<P extends FeaturePlugin>(plugin: P): PluginReader<P> {
    const { query, openFile } = access(plugin);

    return Object.freeze({ query, openFile });
  }

  return {
    access,
    read,
    close: () => {
      isOpen = false;
    },
  };
}
