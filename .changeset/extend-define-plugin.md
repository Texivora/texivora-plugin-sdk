---
"@texivora/plugin-sdk": minor
"@texivora/plugin-sdk-react": minor
---

`extendDefinePlugin` makes a `definePlugin` from one that `createDefinePlugin` returned, with more defaults, such as one for each type of plugin that you make. A plugin with `dataAttributes: true` takes `data-*` attributes from the code that draws its components, such as those of tests and developer tools. Without it, they are still refused. `ResolvedView` has a new field for them, `dataAttributes`, which `resolveView` and `resolveComponent` fill in.
