import {
  type FeaturePlugin,
  isPluginError,
  type ObservedCall,
  type PluginObserver,
} from '@texivora/plugin-sdk';

/** A placeholder on the page, and what is in it. */
export interface InspectedPlaceholder {
  id: number;
  owner: string;
  name: string;
  contributions: readonly { plugin: string; key: string }[];
}

/** A component on the page, and the plugin that put it there. */
export interface InspectedView {
  id: number;
  plugin: string;
  /** The plugin that has the component, which can be another one. */
  owner: string;
  component: string;
  /** Why it could not be drawn. */
  error?: string;
}

/** A query or an action that ran, without what it was given or gave. */
export interface InspectedCall extends Pick<ObservedCall, 'kind' | 'name'> {
  id: number;
  plugin: string;
  /** The plugin whose view asked, or nothing when the host did. */
  caller?: string;
  state: 'running' | 'done' | 'failed';
  /** How long it took, in milliseconds. */
  duration?: number;
  error?: string;
}

/** The plugins on a page, and what they did. */
export interface PluginActivity {
  /** The names of all plugins that are on the page, in order. */
  plugins: readonly string[];
  placeholders: readonly InspectedPlaceholder[];
  views: readonly InspectedView[];
  /** Newest first. */
  calls: readonly InspectedCall[];
}

/** Which error it was. Its message could have what the call was given. */
function nameOf(error: unknown) {
  if (isPluginError(error)) {
    return `${error.name} (${error.step})`;
  }

  if (!(error instanceof Error)) {
    return 'Error';
  }

  return 'code' in error && typeof error.code === 'string'
    ? error.code
    : error.name;
}

/** Which error it was, and what the component threw. */
function messageOf(error: unknown) {
  // With a reason, its author said what others can see of it.
  const cause =
    isPluginError(error) && !error.reason ? (error.cause ?? error) : error;

  return `${nameOf(error)}: ${cause instanceof Error ? cause.message : String(cause)}`;
}

function ownerOf(plugin: FeaturePlugin, uses: string | undefined) {
  return uses === undefined ? plugin : plugin.uses?.[uses];
}

function pluginsIn({
  placeholders,
  views,
}: Pick<PluginActivity, 'placeholders' | 'views'>) {
  return [
    ...new Set([
      ...placeholders.flatMap(({ owner, contributions }) => [
        owner,
        ...contributions.map(({ plugin }) => plugin),
      ]),
      ...views.flatMap(({ plugin, owner }) => [plugin, owner]),
    ]),
  ].sort((one, other) => one.localeCompare(other));
}

/**
 * Follows the plugins of a host. Give `observer` to the host during
 * development. It never keeps what a query or an action was given or gave.
 */
export function createPluginInspector(limit = 50) {
  if (!Number.isInteger(limit) || limit < 1 || limit > 500) {
    throw new Error('Inspector call limit must be between 1 and 500');
  }

  const listeners = new Set<() => void>();
  let activity: PluginActivity = {
    plugins: [],
    placeholders: [],
    views: [],
    calls: [],
  };
  let lastId = 0;

  function change(changes: Partial<PluginActivity>) {
    const next = { ...activity, ...changes };
    activity = { ...next, plugins: pluginsIn(next) };

    for (const listener of listeners) {
      listener();
    }
  }

  function nextId() {
    lastId += 1;

    return lastId;
  }

  const observer: PluginObserver = {
    placeholder({ owner, name, contributions }) {
      const id = nextId();

      change({
        placeholders: [
          ...activity.placeholders,
          {
            id,
            owner: owner.name,
            name,
            contributions: contributions.map(({ plugin, key }) => ({
              plugin: plugin.name,
              key,
            })),
          },
        ],
      });

      return () =>
        change({
          placeholders: activity.placeholders.filter(
            (placeholder) => placeholder.id !== id,
          ),
        });
    },

    view({ plugin, view: { component }, failure }) {
      const id = nextId();

      change({
        views: [
          ...activity.views,
          {
            id,
            plugin: plugin.name,
            owner: ownerOf(plugin, component.uses)?.name ?? 'Unknown',
            component: component.name,
            ...(failure && { error: messageOf(failure.error) }),
          },
        ],
      });

      return () =>
        change({ views: activity.views.filter((view) => view.id !== id) });
    },

    call({ plugin, caller, kind, name }) {
      const id = nextId();
      const startedAt = performance.now();

      change({
        calls: [
          {
            id,
            plugin: plugin.name,
            ...(caller && { caller: caller.name }),
            kind,
            name,
            state: 'running' as const,
          },
          ...activity.calls,
        ].slice(0, limit),
      });

      return (failure) =>
        change({
          calls: activity.calls.map((call) =>
            call.id === id
              ? {
                  ...call,
                  state: failure ? 'failed' : 'done',
                  duration: Math.round(performance.now() - startedAt),
                  ...(failure && { error: nameOf(failure.error) }),
                }
              : call,
          ),
        });
    },
  };

  return {
    observer,
    getSnapshot: () => activity,
    subscribe(listener: () => void) {
      listeners.add(listener);

      return () => {
        listeners.delete(listener);
      };
    },
    clearCalls: () => change({ calls: [] }),
  };
}

export type PluginInspector = ReturnType<typeof createPluginInspector>;
