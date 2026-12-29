---
"@texivora/plugin-sdk": minor
---

Let plugins build on each other. A feature says what it `offers`, which plugins it `uses` and what it `contributes` to their placeholders. `setting` and `placeholder` make what it offers, and `contributionsTo` and `changesSetting` read contributions in a host.

This replaces `elementActions`, and the types `ElementAction` and `ElementActionOption`. An application now offers a placeholder for them, and a setting for each value that they change.
