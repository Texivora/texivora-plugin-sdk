# @texivora/plugin-sdk-devtools

Attach `createInspector(controller, limit)` explicitly during development. Subscribe to its bounded snapshot history with `subscribe` and `getSnapshot`. Sensitive prompt values, option lists and default identities are redacted before snapshots enter history. Labels and non-sensitive answers must still be safe for inspection. The default history limit is 50; dispose the inspector to detach and clear its retained history.
