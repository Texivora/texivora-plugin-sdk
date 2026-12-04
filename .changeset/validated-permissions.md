---
"@texivora/plugin-sdk": minor
---

Restrict capability permissions to the fixed read/write Zod enum. Infer Permission from that schema, remove plugin-derived permission generics, and throw InvalidPropertyError for invalid permission values. Permission metadata now uses PermissionDefinition.
