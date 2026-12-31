---
"@texivora/plugin-sdk": minor
"@texivora/plugin-sdk-react": minor
---

What `createDefinePlugin` returns has an `extend`, which makes another `definePlugin` with more defaults, such as one for each type of plugin that you make. `createDefinePluginOf` makes a `createDefinePlugin` for a `definePlugin` of your own. A plugin with `dataAttributes: true` takes `data-*` attributes from the code that draws its components, such as those of tests and developer tools. Without it, they are still refused. `ResolvedView` has a new field for them, `dataAttributes`, which `resolveView` and `resolveComponent` fill in.
