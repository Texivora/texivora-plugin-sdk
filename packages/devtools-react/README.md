# @texivora/plugin-sdk-devtools-react

React panels for `@texivora/plugin-sdk-devtools`. Mount them during development only.

## Show the plugins on a page

`PluginInspectorPanel` shows which plugins have something on the page, what fills each placeholder, which components are drawn, and the queries and actions that ran. Give it the inspector whose `observer` the [host](../devtools/README.md#inspect-the-plugins-on-a-page) has:

```tsx
import type { PluginInspector } from '@texivora/plugin-sdk-devtools';
import { PluginInspectorPanel } from '@texivora/plugin-sdk-devtools-react';

export function PluginDevtools({ inspector }: { inspector: PluginInspector }) {
  return <PluginInspectorPanel inspector={inspector} />;
}
```

It takes its colors from what is around it, so it fits in a panel of other devtools. It passes other props on to the element around it.

## Show a plugin's onboarding

Render `OnboardingInspector` with an inspector from `@texivora/plugin-sdk-devtools`. It displays the current step, resolved prompt/option order, condition outcomes, source status, values, validation and first available defaults. Mount it explicitly in development. It does not attach to controllers or retain raw values on its own. Detailed condition traces and setup execution IDs are not implemented in this proof.
