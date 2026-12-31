# @texivora/plugin-sdk-drizzle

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

- d47b361: **Breaking:** a definition is plain objects, grouped by what they are. `offers` is gone, and so are `query()`, `action()`, `component()`, `placeholder()`, `setting()` and `table()`.

  ```ts
  // Before
  definePlugin({
    type: "feature",
    name: "Notes",
    offers: {
      list: query({ label: "See notes", output: z.array(note) }),
      toolbar: placeholder({ label: "Toolbar", accepts: button }),
    },
    actions: { tidy: action({ label: "Tidy up notes" }) },
  });

  // After
  definePlugin({
    type: "feature",
    name: "Notes",
    queries: { list: { label: "See notes", output: z.array(note) } },
    actions: { tidy: { label: "Tidy up notes", internal: true } },
    placeholders: { toolbar: { label: "Toolbar", accepts: button } },
  });
  ```

  To update a plugin:
  - Move each part of `offers` to `queries`, `actions`, `components`, `placeholders` or `settings`, and write its object without the function around it. `component()` becomes `{}`.
  - Add `internal: true` to what was in `queries`, `actions` or `components` before. Without it, other plugins can use it now.
  - Write a table as the object that `table()` took. Outside of the call of `defineServer`, add `satisfies Table` to one table, or `satisfies PluginTables` to an object of them.
  - In the data of a contribution, `to` and the `setting` of a change have a `name` instead of an `offer`. The type `OfferRef` is now `PartRef`, and `Offer` is gone.
  - `Query`, `Action`, `Component`, `Placeholder` and `Setting` have no `kind`. The `kind` of a `CapabilityRef` still says whether it is a query or an action. `Component` has no type argument, and its `props` can be left out.
  - `OwnHandles` takes `Components, Queries, Actions`. `CapabilityHandle` takes the kind as its second type argument, such as `CapabilityHandle<Query, 'query'>`.
  - `createClient` and `usePlugin` return a `Client`, which has a name so that the types of a package can have it.
  - Update plugins that use each other together. A plugin that was defined with an older version is refused in `uses`.

### Patch Changes

- Updated dependencies [d47b361]
- Updated dependencies [1f14432]
- Updated dependencies [b676aac]
- Updated dependencies [9658183]
  - @texivora/plugin-sdk@0.17.0

## 0.1.0

### Minor Changes

- 7028196: `@texivora/plugin-sdk-drizzle/sqlite` keeps the tables of a plugin in a SQLite database with Drizzle. It needs an async driver, such as the one for Cloudflare D1.
  - `fromDrizzle` describes a Drizzle table for a plugin.
  - `toDrizzle` makes a Drizzle table from what a plugin described.
  - `drizzleStorage` is the storage of a host. It keeps every read and write to the rows of the scope.

### Patch Changes

- Updated dependencies [788c9ef]
  - @texivora/plugin-sdk@0.16.0
