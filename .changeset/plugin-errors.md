---
"@texivora/plugin-sdk": minor
"@texivora/plugin-sdk-react": minor
"@texivora/plugin-sdk-devtools": minor
---

Every query, action, component and placeholder has an error of its own, so an error says which part of which plugin failed, and at what. `definePlugin` makes them, so there is nothing to set up.

```ts
if (notes.isError(error)) {
  error.message; // Notes › create failed while checking its input (title)
  error.part; // create
  error.step; // input
}

// In the function of an action, for people to read
throw new notes.errors.create('A title can have 500 characters.');
```

- A server throws these from `execute`, with what caused it as the `cause`, if there is something. JSON leaves the `cause` out, and `createClient` makes the same error of that JSON again.
- `isPluginError` tells whether something is an error of any plugin, and `pluginErrorFrom` makes one for a host that calls plugins in another way.
- The devtools show the error and the step that failed.
- The message of an `InvalidPluginError` also names the plugin.

**Breaking:** `InvalidInputError`, `InvalidOutputError` and `ExecutionFailedError` are gone. The new errors have the same `code` as these had. `execute` also throws them instead of `PermissionDeniedError`, `resolveView` instead of an `InvalidViewError` for wrong props, and a client instead of what its transport threw. A plugin's error is not an `SdkError`. The `observer` of a `PluginHost` gets these errors instead of what was thrown, and the devtools name them, as in `NotesCreateError (input)`.
