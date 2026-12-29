# @texivora/plugin-sdk-devtools-react

## 0.2.0

### Minor Changes

- b676aac: An application can draw what plugins contribute, and their views can use queries and actions.
  - `PluginHost` gives everything inside it the plugins of an application, and runs their queries and actions.
  - `useContributions` returns what plugins put in a placeholder. `PluginView` draws one view of it, and keeps an error inside.
  - `usePlugin` gives a view the queries and actions of its own plugin, and those of the plugins in its `uses`.
  - `createPluginInspector` and `PluginInspectorPanel` show the plugins on a page, what fills each placeholder, and the queries and actions that ran.
  - New errors: `MissingHostError` and `UnusedPluginError`.

### Patch Changes

- Updated dependencies [1f14432]
- Updated dependencies [b676aac]
  - @texivora/plugin-sdk-devtools@0.2.0

## 0.1.0

### Minor Changes

- 4fd4979: Add composable React onboarding bindings and an explicitly attached inspector with bounded, redacted history.
- 7ddb23e: Establish independently versioned SDK package boundaries.

### Patch Changes

- 3cc83db: Update create-error to 0.2.3 so inferred error blueprints support declaration generation without explicit type annotations. Add repository metadata to published packages for provenance.
- c1b3f15: Align adapter and devtools package names under the plugin-sdk prefix. Update workspace dependencies and consumer imports to the new package names.
- Updated dependencies [3cc83db]
- Updated dependencies [4fd4979]
- Updated dependencies [7ddb23e]
- Updated dependencies [c1b3f15]
  - @texivora/plugin-sdk-devtools@0.1.0
