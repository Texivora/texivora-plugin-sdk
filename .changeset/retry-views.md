---
"@texivora/plugin-sdk-react": minor
---

`PluginView` tries a view that fails three more times before it shows `failed`. `PluginHost` takes an `onFailure`, which hears which plugin failed and why, and `failed` can be a function that gets the same with a `retry`. The components of plugins ignore `data-*` attributes, which developer tools such as TanStack Devtools add to every element. Before, those broke each component that was used in code.
