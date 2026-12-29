---
"@texivora/plugin-sdk": minor
"@texivora/plugin-sdk-react": minor
"@texivora/plugin-sdk-devtools": minor
"@texivora/plugin-sdk-devtools-react": minor
---

An application can draw what plugins contribute, and their views can use queries and actions.

- `PluginHost` gives everything inside it the plugins of an application, and runs their queries and actions.
- `useContributions` returns what plugins put in a placeholder. `PluginView` draws one view of it, and keeps an error inside.
- `usePlugin` gives a view the queries and actions of its own plugin, and what the plugins in its `uses` offer.
- `createPluginInspector` and `PluginInspectorPanel` show the plugins on a page, what fills each placeholder, and the queries and actions that ran.
- New errors: `MissingHostError` and `UnusedPluginError`.
