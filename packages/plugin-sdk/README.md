# @texivora/plugin-sdk

## Headless capabilities

Declare permissions, queries and actions in `definePlugin`. Every capability requires an output Standard Schema v1 validator and a read or write permission; an input validator is optional. Core validates permission properties with its exported Zod permissionSchema enum. This example uses Zod as an author dependency.

```ts
import { createClient, definePlugin, defineServer } from '@texivora/plugin-sdk';
import { z } from 'zod';

const notes = definePlugin({
  name: 'Notes',
  permissions: { write: { description: 'Write notes' } },
  actions: {
    create: {
      permission: 'write',
      input: z.object({ title: z.string().min(1) }),
      output: z.object({ id: z.string(), title: z.string() }),
    },
  },
});

const server = defineServer(notes, {
  queries: {},
  actions: {
    create: (context, input) => ({
      id: `${context.executionId}-note`,
      title: input.title,
    }),
  },
});
```

Handlers infer validated input types and the output schema's input type. Both query and action handler maps must be supplied, including empty maps. Missing or extra handlers are rejected at binding time; undeclared permissions and invalid validators are rejected when defining/binding a plugin. Output validation produces the final result type. Input and output schema validation may be asynchronous; keep schema transformations free of side effects.

The server's `execute(request, host)` accepts an unknown wire request. A trusted host provides execution ID, actor and application/installation scope, plus an authorization callback that must return exactly true. Every invocation calls it before validating input or running the handler. That callback must enforce authenticated identity, enabled installation state, current scope, revocation and the requested permission. Context is never taken from request properties. This library supplies a boundary, not the platform's authorization policy or persistence implementation.

`createClient(notes, transport)` offers `action('create', { title: 'Hello' })` and typed `query` calls. A capability without an input schema accepts no input argument. The transport must route the request to `execute` with trusted server context and return its validated output. The client does not reapply schemas or validate arbitrary transport responses: this preserves transformed outputs. Encoding, HTTP endpoints, authentication transport, installation routing, retries and wire serialization remain host responsibilities. Do not expose arbitrary execution hosts to clients.

Boundary failures use concrete classes such as `InvalidInputError` and `PermissionDeniedError`, with codes: invalid_request, unknown_capability, permission_denied, invalid_input, invalid_output or execution_failed. They retain no schema issues, input values, original errors or causes. The SDK emits no logs and does not provide transactions, audit, idempotency, query-purity enforcement or public/AI exposure. An output failure does not roll back a handler's effects. Keep implementation modules on the server and pass only contracts to client code.

## Contributions

`contributions` declares what a plugin adds to the builder. It is plain data: the SDK checks its shape and never loads or runs anything from it.

### Icon packs

An `iconPack` adds a set of icons:

```ts
import { definePlugin } from '@texivora/plugin-sdk';

const shapes = definePlugin({
  name: 'Shapes',
  contributions: {
    iconPack: {
      icons: './icons.json',
      license: { name: 'MIT', url: 'https://example.com/shapes/license' },
    },
  },
});
```

- `icons` is the import specifier of an Iconify JSON file, which holds the set's `prefix` and an `icons` object keyed by icon name. Use `./icons.json`, or a nested path such as `./sets/icons.json`, for a file in your plugin. Use `package/icons.json` or `@scope/package/icons.json` for one in a dependency. It must end in `.json` and have at most 200 characters. A bare `icons.json`, `..` segments, absolute paths and web addresses are refused.
- `license` is required. `name` is the license's name or SPDX identifier, with 1 to 100 characters after trimming. `url` is an https address of at most 500 characters.
- `brands: true` marks a pack of logos, whose owners may restrict how they are used. Leave it out for other icons.

`definePlugin` throws `InvalidContributionError` for a kind of contribution it doesn't know, or one that doesn't match its schema. Unknown fields on the pack or its `license` are refused too. To check a pack from elsewhere, pass the pack itself to `iconPackSchema.safeParse(pack)`. The SDK does not read the icon file, so a host must check the icons themselves before drawing them.

## Custom errors

SDK-owned error definition/context schemas use Zod. Plugin capability schemas still accept any Standard Schema v1 implementation; authors do not need to use Zod.

Core uses `@jfdevelops/create-error` to define its shared blueprint. Each failure is a named class extending the configured factory directly, such as `InvalidInputError`, `InvalidOrderError` or `SetupFailedError`. Code and category are class-level definition metadata. Catch a concrete class for a specific failure, or catch `SdkError` to recognize any SDK failure.

Definition failures identify invalid contracts or prompts; onboarding failures identify failed setup attempts. These errors take no instance context: use `new InvalidInputError()` instead of the former `new CapabilityError('invalid_input')`. The category classes and their code-union exports have been removed. The blueprint owns properties and JSON serialization, which exposes only name, code and message. Constructors inherit optional native ErrorOptions; caller-supplied causes are excluded from JSON. SDK boundaries never retain caught provider or schema errors.

## Onboarding proof

Experimental headless onboarding proof. Define a plugin with `definePlugin({ name, onboarding })`, then create an isolated controller with `createOnboarding(plugin, host)`. Definitions contain no registry identity. Form mode supplies `prompts`; steps mode supplies keyed `steps`, each containing prompts.

The initial API supports string-valued text, single-choice and resource prompts. Prompt keys must be globally unique and non-numeric. Conditions use `{ answer, equals }`, `{ all: [...] }` or `{ any: [...] }`. Ordering uses explicit order or declaration index, with stable ties; the first available option marked default wins. Required validation is built in. General schema validation, multiple selection, action prompts and persistent setup sessions remain future work.

Call `refresh()` to load visible resource sources. Sources declare answer dependencies; changing an answer triggers refreshed dependent lookups. The host receives only declared dependency answers and an AbortSignal. Use `retry(promptId)` after failure. Resource options follow the same shape as static options. The host must return safe labels and must not include credentials in values.

Subscribe with `subscribe(listener)` and read the cached `getSnapshot()`. `setAnswer`, `next`, `back` and `submit` update the headless flow. Submission refreshes resource sources and sends only visible answers to the host. The host must enforce schemas, current resource authorization and idempotency before applying setup. This SDK proof is not a server authorization boundary. Dispose controllers when their installation attempt ends; submissions already dispatched cannot be canceled by disposal.

Field answers are held by public APIs from `@jfdevelops/multi-step-form-core`, one stable instance per prompt. SDK steps are resolved separately so conditional visibility never changes field identity. This first adapter does not claim to delegate full step validation or navigation to the form library.
