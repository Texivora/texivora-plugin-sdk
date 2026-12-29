# @texivora/plugin-sdk-devtools

What devtools need to follow plugins during development. It draws nothing: `@texivora/plugin-sdk-devtools-react` has the panels.

## Inspect the plugins on a page

`createPluginInspector` follows the plugins of a [`PluginHost`](../react/README.md#host-plugins). Give its `observer` to the host:

```tsx
import { createPluginInspector } from '@texivora/plugin-sdk-devtools';
import { type HostedPlugin, PluginHost } from '@texivora/plugin-sdk-react';
import type { ReactNode } from 'react';

export const inspector = createPluginInspector();

const plugins: HostedPlugin[] = [];

export function App({ children }: { children: ReactNode }) {
  return (
    <PluginHost
      plugins={plugins}
      run={() => Promise.reject(new Error('Nothing to run'))}
      observer={inspector.observer}
    >
      {children}
    </PluginHost>
  );
}
```

`getSnapshot` returns what is there now, and `subscribe` calls a function after each change:

- `plugins` has the names of the plugins on the page.
- `placeholders` has each placeholder on the page, with what fills it.
- `views` has each component on the page, the plugin that put it there, and its `error` if it could not be drawn.
- `calls` has the queries and actions that ran, newest first, with who asked, how long each took and whether it failed.

It keeps the last 50 calls. Pass another number, from 1 to 500, to keep more or fewer. `clearCalls` removes them.

It never keeps what a query or an action was given or gave, and of an error only its code or its name. The message of an error in a component is kept.

## Inspect a plugin's onboarding

Attach `createInspector(controller, limit)` explicitly during development. Subscribe to its bounded snapshot history with `subscribe` and `getSnapshot`. Sensitive prompt values, option lists and default identities are redacted before snapshots enter history. Labels and non-sensitive answers must still be safe for inspection. The default history limit is 50; dispose the inspector to detach and clear its retained history.
