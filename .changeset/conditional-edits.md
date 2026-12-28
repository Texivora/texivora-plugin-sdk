---
"@texivora/plugin-sdk": minor
---

`withEdits` is documented and typed for conditions, such as `.withEdits({ name: true, author: isOwn, icons: isOwn && { license: true } })`. In TypeScript, the values of `editForm()` that only a condition allows are now optional, because the form doesn't ask for them when the condition was `false`.
