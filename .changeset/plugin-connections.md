---
"@texivora/plugin-sdk": minor
---

Let plugins build on each other. A feature says what it `offers`, which plugins it `uses` and what it `contributes` to their placeholders. `setting` and `placeholder` make what it offers, and `contributionsTo` and `changesSetting` read contributions in a host.

This replaces `elementActions`, and the types `ElementAction` and `ElementActionOption`. An application now offers a placeholder for them, and a setting for each value that they change. The placeholder's schema decides how long a label or description can be. Nothing limits a plugin to 20 actions or refuses two with the same label any more, so an application that needs that checks it itself.
