---
"@texivora/plugin-sdk": minor
---

Let a plugin declare what it adds to the builder with `contributions`, starting with `iconPack`: an Iconify JSON set, its license and whether its icons are brand logos. A contribution is plain data. `definePlugin` throws `InvalidContributionError` for one that is unknown or malformed.
