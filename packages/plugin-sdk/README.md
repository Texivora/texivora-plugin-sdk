# @texivora/plugin-sdk

Experimental headless onboarding proof. Define a plugin with `definePlugin({ name, onboarding })`, then create an isolated controller with `createOnboarding(plugin, host)`. Definitions contain no registry identity. Form mode supplies `prompts`; steps mode supplies keyed `steps`, each containing prompts.

The initial API supports string-valued text, single-choice and resource prompts. Prompt keys must be globally unique and non-numeric. Conditions use `{ answer, equals }`, `{ all: [...] }` or `{ any: [...] }`. Ordering uses explicit order or declaration index, with stable ties; the first available option marked default wins. Required validation is built in. General schema validation, multiple selection, action prompts and persistent setup sessions remain future work.

Call `refresh()` to load visible resource sources. Sources declare answer dependencies; changing an answer triggers refreshed dependent lookups. The host receives only declared dependency answers and an AbortSignal. Use `retry(promptId)` after failure. Resource options follow the same shape as static options. The host must return safe labels and must not include credentials in values.

Subscribe with `subscribe(listener)` and read the cached `getSnapshot()`. `setAnswer`, `next`, `back` and `submit` update the headless flow. Submission refreshes resource sources and sends only visible answers to the host. The host must enforce schemas, current resource authorization and idempotency before applying setup. This SDK proof is not a server authorization boundary. Dispose controllers when their installation attempt ends; submissions already dispatched cannot be canceled by disposal.

Field answers are held by public APIs from `@jfdevelops/multi-step-form-core`, one stable instance per prompt. SDK steps are resolved separately so conditional visibility never changes field identity. This first adapter does not claim to delegate full step validation or navigation to the form library.
