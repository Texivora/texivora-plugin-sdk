---
"@texivora/plugin-sdk": minor
---

A plugin can keep data in tables of its own, and let one of its queries answer something for a host.

- `table` describes the rows that a plugin keeps, with a schema for each column. `defineServer` takes `tables`. A query gets them to read, and an action also gets `commit`, which makes several changes together or none.
- A host of a plugin with tables needs `storage`, which finds and changes rows. It gets plain data and can use any database.
- The scope of a call has a `workspaceId`, which a host has to give. `applicationId` can be left out for a plugin that runs for a whole workspace, so a handler has to expect that.
- `answeredBy` is what a placeholder accepts to have a query of another plugin answer it.
- A handler that throws a `PermissionDeniedError` ends the call with one. It ended with an `ExecutionFailedError`.
- A handler gets a context of its own that is frozen, as a `QueryContext` or an `ActionContext`, and not the object that `authorize` got. Use `executionId` to connect the two. Code that calls a handler directly has to give it `tables` too.
- `ExecutionHost` is a type and no longer an interface, so extend it in a type of your own.
- `Handles` and `OwnHandles` have a `CapabilityHandle` for each query and action, which knows what it takes and gives. `CapabilityRef` is still what is stored.
- The package can also be loaded with `require`, as tools such as Drizzle Kit do.
