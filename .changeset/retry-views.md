---
"@texivora/plugin-sdk": minor
"@texivora/plugin-sdk-react": minor
---

`PluginView` tries a view that fails three more times before it shows `failed`. `PluginHost` takes an `onFailure`, which hears which plugin put the view there, why it failed and how often, and `failed` can be a function that gets the same with a `retry`. `lazyView` loads what draws a plugin when it is first drawn, and calls the loader again on the next try if that failed, which React's `lazy` never does. It fails with the new `ViewNotLoadedError`.
