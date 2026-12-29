---
"@texivora/plugin-sdk": minor
"@texivora/plugin-sdk-react": minor
"@texivora/plugin-sdk-drizzle": minor
---

**Breaking:** a definition is plain objects, grouped by what they are. `offers` is gone, and so are `query()`, `action()`, `component()`, `placeholder()`, `setting()` and `table()`.

```ts
// Before
definePlugin({
  type: 'feature',
  name: 'Notes',
  offers: {
    list: query({ label: 'See notes', output: z.array(note) }),
    toolbar: placeholder({ label: 'Toolbar', accepts: button }),
  },
  actions: { tidy: action({ label: 'Tidy up notes' }) },
});

// After
definePlugin({
  type: 'feature',
  name: 'Notes',
  queries: { list: { label: 'See notes', output: z.array(note) } },
  actions: { tidy: { label: 'Tidy up notes', internal: true } },
  placeholders: { toolbar: { label: 'Toolbar', accepts: button } },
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
