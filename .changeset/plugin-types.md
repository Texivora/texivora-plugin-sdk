---
"@texivora/plugin-sdk": minor
---

Give every plugin a required `type`, a general category that decides its fields. `definePlugin` takes `assets`, which holds content for the builder such as icons, or a `feature`, with permissions, queries, actions and onboarding. A field the type does not have is a TypeScript error, and `definePlugin` checks the whole plugin again when it runs.

To upgrade, add `type: 'feature'` to plugins with capabilities or onboarding. For icons, use `type: 'assets'`, move `contributions.iconPack` to `icons`, and rename its `icons` to `file`. Split a plugin that has both into one of each type.

`InvalidPluginError` replaces `InvalidPropertyError`, `InvalidSchemaError` and `InvalidContributionError`, and names the field when one is wrong. `IconAssets` replaces `IconPack`, and `Contributions` is gone. `pluginSchema` replaces `iconPackSchema` and checks the whole plugin instead of only the pack: `pluginSchema.safeParse({ type: 'assets', name, icons })`.
