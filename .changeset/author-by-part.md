---
"@texivora/plugin-sdk": minor
---

A plugin's `author` is now a name, such as `'Harbor'`, or a name for each part of it, such as `{ plugin: 'Texivora', icons: 'Harbor' }`. That tells who made the plugin apart from who made the icons it brings. The generated description names whoever made the `icons`, or else the `plugin`.

To know when you update from 0.8.0:

- Write `author: 'Harbor'` instead of `author: { name: 'Harbor' }`. The old form is not refused, but reads as the author of a part called `name`, so change it in plugins you stored too.
- `describe()` returns `authors`, a list with the `id`, `label` and `name` of each part, instead of `author`. `matchesSearch` reads that list, so describe a plugin again if you stored its description, or pass `authors: []`.
- In `editForm()`, the inputs for the author are named after the part, such as `author.plugin`, and so are their labels, such as `Plugin by` and `Icons by`, instead of `Made by`.
- `edit` changes the names of the parts you pass and keeps the others.
