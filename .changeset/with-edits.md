---
"@texivora/plugin-sdk": minor
---

A plugin says what can change about it with `.withEdits()`, in the shape of the plugin: `definePlugin({ … }).withEdits({ name: true, author: { plugin: true }, icons: { count: true } })`. Only what is `true` can change, at any depth, and TypeScript knows which changes `edit` takes. This replaces the list in `editable`, which could only name a few fields. Now everything in `about` and `icons` can be allowed to change too.

To know when you update from 0.9.0:
- Write `.withEdits({ name: true, about: { description: true }, icons: { license: true } })` instead of `editable: ['name', 'description', 'license']`. TypeScript only offers `edit` and `editForm` on a plugin with edits, and always on one from `loadPlugin`.
- Changes have the shape of the plugin: `edit({ about: { description } })` instead of `edit({ description })`, and `edit({ icons: { license } })` instead of `edit({ license })`. The inputs and values of `editForm` follow it, such as `icons.license.url`.
- What can change is stored with the plugin as `edits`. A plugin you stored with `editable` is refused, so convert it before you load it.
- `edit` checks whether a change is allowed before it checks its value. `LockedFieldError` names the first path that can't change, such as `about.category`, or `about` when nothing in it can, and is now also thrown for a field that no plugin can change.
- `pluginChangesSchema` is gone. Check a submitted form with the `schema` of the plugin's `editForm()`, which needs every value that the form asks for. For other changes, `edit` checks them itself.
- The types `EditableField`, `EditableAssetsField` and `PluginValues` are gone. `loadPlugin` returns a `LoadedPlugin`. `PluginChanges` takes edits instead of names, such as `PluginChanges<{ name: true }>`, and `EditFieldName` takes the values of a form. `edit` and `editForm` moved from `PluginMethods` to `EditMethods`.
