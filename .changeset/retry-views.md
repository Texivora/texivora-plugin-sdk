---
"@texivora/plugin-sdk-react": minor
---

`PluginView` tries a view that fails three more times before it shows `failed`. `PluginHost` takes an `onFailure`, which hears which plugin put the view there, why it failed and how often, and `failed` can be a function that gets the same with a `retry`.
