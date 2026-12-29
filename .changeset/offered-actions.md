---
"@texivora/plugin-sdk": minor
---

A plugin says what it can do with `query()` and `action()`, and can offer them to other plugins.

- Each query and action has a `label` and is a permission of its own. Write `list: query({ label: 'See notes', output })` instead of `list: { permission: 'read', output }`, and put what was in its `description` in the `label`.
- `permissions`, the `permission` of a query or action, `permissionSchema`, `Permission`, `PermissionDefinition`, `CapabilityContract`, `UndeclaredPermissionError` and its code `undeclared_permission` are removed.
- `authorize` gets the `kind` and `name` of a query or action, and no longer a `permission`.
- The name of a query or action has 1 to 40 letters and digits and starts with a letter, like the other names in a plugin. Rename one such as `list-notes`, also where it is called and handled. A name is used once in `offers`, `components`, `queries` and `actions` together.
- An action without an `output` gives nothing back.
- A contribution can say which query or action it is for with `needs`, and `resolveCapability` finds the plugin that has it. A placeholder can no longer take a field of its own named `needs`.
- `describe()` lists the labels of the queries and actions under `What it can do`, where it had the descriptions of `permissions`.
- An `Offer` can also be a `Query` or an `Action`, so code that handles every kind has two more.
