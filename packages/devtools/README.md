# @texivora/plugin-sdk-devtools

What devtools need to follow plugins during development. It draws nothing: `@texivora/plugin-sdk-devtools-react` has the panels.

## Inspect the plugins on a page

`createPluginInspector` follows the plugins of a [`PluginHost`](../react/README.md#host-plugins). Give its `observer` to the one that your application has:

```tsx
import { createPluginInspector } from '@texivora/plugin-sdk-devtools';
import { PluginHost, type PluginHostProps } from '@texivora/plugin-sdk-react';

export const inspector = createPluginInspector();

export function InspectedPluginHost(props: PluginHostProps) {
  return <PluginHost {...props} observer={inspector.observer} />;
}
```

`getSnapshot` returns a `PluginActivity` with what is there now, and `subscribe` calls a function after each change:

- `plugins` has the names of the plugins that have a placeholder or a component on the page, or fill one. A plugin that only answers calls is not in it.
- `placeholders` has an `InspectedPlaceholder` for each placeholder on the page, with what fills it.
- `views` has an `InspectedView` for each component on the page, the plugin that put it there, and its `error` if it could not be drawn.
- `calls` has an `InspectedCall` for each query and action that ran, newest first, with who asked, how long each took and whether it failed.

It keeps the last 50 calls. Pass another number, from 1 to 500, to keep more or fewer. `clearCalls` removes them.

It never keeps what a query or an action was given or gave, and of an error only its name and the step that failed, such as `NotesCreateError (input)`. For an error that is not one of a plugin, that is its code, or its name without one. The message of what a component threw is kept, or [the reason](../plugin-sdk/README.md#say-why) that its author gave.

## Inspect a plugin's onboarding

Attach `createInspector(controller, limit)` explicitly during development. Subscribe to its bounded snapshot history with `subscribe` and `getSnapshot`. Sensitive prompt values, option lists and default identities are redacted before snapshots enter history. Labels and non-sensitive answers must still be safe for inspection. The default history limit is 50; dispose the inspector to detach and clear its retained history.
