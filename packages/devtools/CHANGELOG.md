# @texivora/plugin-sdk-devtools

## 0.2.11

### Patch Changes

- Updated dependencies [9edeaa8]
  - @texivora/plugin-sdk@0.28.0

## 0.2.10

### Patch Changes

- Updated dependencies [78ee9cb]
  - @texivora/plugin-sdk@0.27.0

## 0.2.9

### Patch Changes

- Updated dependencies [98ee683]
- Updated dependencies [8f462ea]
  - @texivora/plugin-sdk@0.26.0

## 0.2.8

### Patch Changes

- Updated dependencies [b46b095]
  - @texivora/plugin-sdk@0.25.0

## 0.2.7

### Patch Changes

- Updated dependencies [5a56e83]
  - @texivora/plugin-sdk@0.24.0

## 0.2.6

### Patch Changes

- Updated dependencies [8bc26d9]
  - @texivora/plugin-sdk@0.23.0

## 0.2.5

### Patch Changes

- Updated dependencies [9d6eaeb]
  - @texivora/plugin-sdk@0.22.0

## 0.2.4

### Patch Changes

- Updated dependencies [e9a642a]
- Updated dependencies [acc91b4]
- Updated dependencies [1dbb730]
  - @texivora/plugin-sdk@0.21.0

## 0.2.3

### Patch Changes

- Updated dependencies [24df0ff]
  - @texivora/plugin-sdk@0.20.0

## 0.2.2

### Patch Changes

- Updated dependencies [7b93f60]
  - @texivora/plugin-sdk@0.19.0

## 0.2.1

### Patch Changes

- Updated dependencies [fe57dc7]
  - @texivora/plugin-sdk@0.18.0

## 0.2.0

### Minor Changes

- 1f14432: Every query, action, component and placeholder has an error of its own, so an error says which part of which plugin failed, and at what. `definePlugin` makes them, so there is nothing to set up.

  ```ts
  if (notes.isError(error)) {
    error.message; // Notes › create failed while checking its input (title)
    error.part; // create
    error.step; // input
  }

  // In the function of an action, for people to read
  throw new notes.errors.create("A title can have 500 characters.");
  ```

  - A server throws these from `execute`, with what caused it as the `cause`, if there is something. JSON leaves the `cause` out, and `createClient` makes the same error of that JSON again.
  - `isPluginError` tells whether something is an error of any plugin, and `pluginErrorFrom` makes one for a host that calls plugins in another way.
  - The devtools show the error and the step that failed.
  - The message of an `InvalidPluginError` also names the plugin.

  **Breaking:** `InvalidInputError`, `InvalidOutputError` and `ExecutionFailedError` are gone. The new errors have the same `code` as these had. `execute` also throws them instead of `PermissionDeniedError`, `resolveView` instead of an `InvalidViewError` for wrong props, and a client instead of what its transport threw. A plugin's error is not an `SdkError`. The `observer` of a `PluginHost` gets these errors instead of what was thrown, and the devtools name them, as in `NotesCreateError (input)`.

- b676aac: An application can draw what plugins contribute, and their views can use queries and actions.
  - `PluginHost` gives everything inside it the plugins of an application, and runs their queries and actions.
  - `useContributions` returns what plugins put in a placeholder. `PluginView` draws one view of it, and keeps an error inside.
  - `usePlugin` gives a view the queries and actions of its own plugin, and those of the plugins in its `uses`.
  - `createPluginInspector` and `PluginInspectorPanel` show the plugins on a page, what fills each placeholder, and the queries and actions that ran.
  - New errors: `MissingHostError` and `UnusedPluginError`.

### Patch Changes

- Updated dependencies [d47b361]
- Updated dependencies [1f14432]
- Updated dependencies [b676aac]
- Updated dependencies [9658183]
  - @texivora/plugin-sdk@0.17.0

## 0.1.15

### Patch Changes

- Updated dependencies [788c9ef]
  - @texivora/plugin-sdk@0.16.0

## 0.1.14

### Patch Changes

- Updated dependencies [65e97da]
  - @texivora/plugin-sdk@0.15.0

## 0.1.13

### Patch Changes

- Updated dependencies [aa61c46]
- Updated dependencies [e344e5e]
  - @texivora/plugin-sdk@0.14.0

## 0.1.12

### Patch Changes

- Updated dependencies [b9e767b]
  - @texivora/plugin-sdk@0.13.0

## 0.1.11

### Patch Changes

- Updated dependencies [ba9f1cb]
  - @texivora/plugin-sdk@0.12.0

## 0.1.10

### Patch Changes

- Updated dependencies [4b08e76]
  - @texivora/plugin-sdk@0.11.0

## 0.1.9

### Patch Changes

- Updated dependencies [26c9cdd]
  - @texivora/plugin-sdk@0.10.0

## 0.1.8

### Patch Changes

- Updated dependencies [f256ccd]
  - @texivora/plugin-sdk@0.9.0

## 0.1.7

### Patch Changes

- Updated dependencies [889a627]
  - @texivora/plugin-sdk@0.8.0

## 0.1.6

### Patch Changes

- Updated dependencies [715976b]
  - @texivora/plugin-sdk@0.7.0

## 0.1.5

### Patch Changes

- Updated dependencies [b8c60d5]
  - @texivora/plugin-sdk@0.6.0

## 0.1.4

### Patch Changes

- Updated dependencies [ef29b8c]
  - @texivora/plugin-sdk@0.5.0

## 0.1.3

### Patch Changes

- Updated dependencies [7773fe7]
  - @texivora/plugin-sdk@0.4.0

## 0.1.2

### Patch Changes

- Updated dependencies [29142e0]
  - @texivora/plugin-sdk@0.3.0

## 0.1.1

### Patch Changes

- Updated dependencies [f439328]
  - @texivora/plugin-sdk@0.2.0

## 0.1.0

### Minor Changes

- 4fd4979: Add composable React onboarding bindings and an explicitly attached inspector with bounded, redacted history.
- 7ddb23e: Establish independently versioned SDK package boundaries.

### Patch Changes

- 3cc83db: Update create-error to 0.2.3 so inferred error blueprints support declaration generation without explicit type annotations. Add repository metadata to published packages for provenance.
- c1b3f15: Align adapter and devtools package names under the plugin-sdk prefix. Update workspace dependencies and consumer imports to the new package names.
- Updated dependencies [3cc83db]
- Updated dependencies [5dcd56b]
- Updated dependencies [ec98dff]
- Updated dependencies [42616f8]
- Updated dependencies [5ecd7b0]
- Updated dependencies [ca31f5e]
- Updated dependencies [17b4cff]
- Updated dependencies [7ddb23e]
- Updated dependencies [09ecf2d]
  - @texivora/plugin-sdk@0.1.0
