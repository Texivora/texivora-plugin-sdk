---
"@texivora/plugin-sdk": minor
---

`about.source` is now `about.sources`: up to 10 places to link to, by names of your own, each with a `label`, a `url` and an optional `icon`. In a plugin, replace `source: url` with `sources: { website: { label: 'Website', url } }`; the old field is refused. In an application, show the list `description.sources`, which can be empty, instead of `description.source`, and describe stored plugins again. `describePlugin` takes `sourceIconUrls` for where you serve the icons.

`definePlugin` returns an `AssetPlugin` or a `FeaturePlugin`, which keep the exact types of what the plugin adds, instead of the type of the object you pass. Its `name` and `about` now have their general types.
