---
"@texivora/plugin-sdk": minor
---

Replace category errors with concrete classes extending the configured error factory. Error codes and categories are fixed definition metadata; instance context is validated separately. Replace new CapabilityError('invalid_input') with new InvalidInputError(), and catch concrete classes or SdkError. Remove category code-union exports.
