import { ViewNotLoadedError } from '@texivora/plugin-sdk';
import { type ComponentType, use } from 'react';
import { TryContext } from './host-context.js';

/** A component whose code loads when it is first drawn. */
export type LazyView<Props> = ComponentType<Props> & {
  /** Loads the code now, so that it is drawn at once later. */
  preload(): Promise<void>;
};

/**
 * Like `lazy` of React, for what draws a plugin. `lazy` keeps a failure for
 * good, so trying again can't help. This loads again each time that a
 * `PluginView` tries again, and fails with a `ViewNotLoadedError`. Once loaded,
 * it draws without `loading`.
 */
export function lazyView<Props extends object>(
  load: () => Promise<{ default: ComponentType<Props> }>,
): LazyView<Props> {
  let loaded: ComponentType<Props> | undefined;
  let loading: Promise<ComponentType<Props>> | undefined;
  // React asks more than once within a try, which has to get the same answer.
  const tries = new WeakMap<object, Promise<ComponentType<Props>>>();

  async function start() {
    try {
      // Later, as `load` can throw at once, before `loading` has this try.
      loaded = (await Promise.resolve().then(() => load())).default;

      return loaded;
    } catch (cause) {
      throw new ViewNotLoadedError(undefined, { cause });
    } finally {
      loading = undefined;
    }
  }

  function loadFor(attempt: object) {
    const known = tries.get(attempt);

    if (known) {
      return known;
    }

    loading ??= start();
    tries.set(attempt, loading);

    return loading;
  }

  function Lazy(props: Props) {
    const attempt = use(TryContext);
    const View = loaded ?? use(loadFor(attempt));

    return <View {...props} />;
  }

  return Object.assign(Lazy, {
    preload: async () => {
      if (!loaded) {
        await (loading ??= start());
      }
    },
  });
}
