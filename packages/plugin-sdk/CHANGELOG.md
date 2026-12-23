# @texivora/plugin-sdk

## 0.3.0

### Minor Changes

- 29142e0: Let a plugin declare what it adds to the builder with `contributions`, starting with `iconPack`: an Iconify JSON set, its license and whether its icons are brand logos. A contribution is plain data. `definePlugin` throws `InvalidContributionError` for one that is unknown or malformed.

## 0.2.0

### Minor Changes

- f439328: Restrict capability permissions to the fixed read/write Zod enum. Infer Permission from that schema, remove plugin-derived permission generics, and throw InvalidPropertyError for invalid permission values. Permission metadata now uses PermissionDefinition.

## 0.1.0

### Minor Changes

- 5dcd56b: Use @jfdevelops/create-error to define a shared SDK error family, preserving capability error codes and introducing typed definition/onboarding errors with safe serialization.
- 42616f8: Replace category errors with concrete classes extending the configured error factory. Error codes and categories are fixed definition metadata; instance context is validated separately. Replace new CapabilityError('invalid_input') with new InvalidInputError(), and catch concrete classes or SdkError. Remove category code-union exports.
- 5ecd7b0: Add a headless onboarding proof with conditional steps, ordered choices, dynamic sources and form-core answer storage. This initial proof supports string-valued text, choice and resource prompts.
- 17b4cff: Add Standard Schema capability contracts, inferred server handlers and a transport-independent typed client. Validate inputs and outputs at execution, check host authorization per call, and return redacted boundary errors.
- 7ddb23e: Establish independently versioned SDK package boundaries.

### Patch Changes

- 3cc83db: Update create-error to 0.2.3 so inferred error blueprints support declaration generation without explicit type annotations. Add repository metadata to published packages for provenance.
- ec98dff: Organize custom errors into dedicated class, blueprint, schema and message modules while preserving package exports and safe error behavior.
- ca31f5e: Prevent setup application if its controller is disposed while submission is resolving resource choices.
- 09ecf2d: Use Zod as a runtime dependency for SDK-owned error schemas while preserving Standard Schema support for plugin contracts.
