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

- Move each part of `offers` to `queries`, `actions`, `components`, `placeholders` or `settings`, and write its object without the function around it.
- Add `internal: true` to what was in `queries`, `actions` or `components` before. Without it, other plugins can use it now.
- Write a table as the object that `table()` took. Add `satisfies PluginTables` to tables that are not written in the call of `defineServer`.
- In the data of a contribution, `to` and the `setting` of a change have a `name` instead of an `offer`. The type `OfferRef` is now `PartRef`, and `Offer` is gone.
- `Query`, `Action`, `Component`, `Placeholder` and `Setting` have no `kind`. The `kind` of a `CapabilityRef` still says whether it is a query or an action. `Component` has no type argument.
