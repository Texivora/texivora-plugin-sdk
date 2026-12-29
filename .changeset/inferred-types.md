---
"@texivora/plugin-sdk": minor
---

Infer the type of everything that is checked from its schema:

- An optional field of a plugin also takes `undefined`, which the checks already allowed. Describing a plugin with an `undefined` permission no longer throws.
- The `permissions`, `queries`, `actions` and `onboarding` of a defined plugin are frozen.
- `edits` that name something no plugin has, or that are not `true` or `false`, are refused when they run too.
