---
"@texivora/plugin-sdk": minor
---

`definePlugin` returns a plugin with methods. `edit(changes)` makes a new plugin of the changes, `editForm()` returns the fields, values and schema for a form that asks for them, and `describe()` does what `describePlugin` does. A plugin names what its owner can change in `editable`. `edit` throws `LockedFieldError` for a field that is not listed there, and without a list no field can change. Who can edit a plugin stays the application's decision.

`loadPlugin(value)` checks a plugin that was stored as JSON and returns it with its methods. `pluginChangesSchema` checks changes before you know which plugin they are for.

A plugin can say who its `author` is and how many icons it has, in `icons.count`. `about.description` is now optional: without it, a plugin with a count gets a description such as `1,200 icons by Harbor.`, or `1,200 icons.` without an author.

`matchesSearch` and `listFacts` search what a plugin shows and list its facts.

To know when you update:

- `definePlugin` returns a checked, read-only copy of the object you pass, instead of that object itself. Spaces around its name, the texts and addresses in `about`, and the license are removed.
- The type of the result is `DefinedAssetPlugin` or `DefinedFeaturePlugin`, which can be used wherever `AssetPlugin` or `FeaturePlugin` is asked for. The texts and numbers in its `icons` are any `string` and `number`, instead of the ones you passed.
- `DefinedPlugin` now has the methods, so a plain object no longer fits it. Use the type `Plugin` for one, or pass it to `loadPlugin`.
- `about.description` can be `undefined`. To show a plugin, read `description` from what `describe()` returns.
