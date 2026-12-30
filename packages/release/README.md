# @texivora/plugin-sdk-release

Works out the next version of a plugin from what changed in its definition. Use it where plugins are built or published: a plugin does not need it to run.

## Work out the next version

`nextRelease` takes a plugin and its last release, and returns the next one. Keep each release as JSON, because the next version is worked out from it:

```ts
import { definePlugin } from '@texivora/plugin-sdk';
import { nextRelease, releaseSchema } from '@texivora/plugin-sdk-release';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { z } from 'zod';

const notes = definePlugin({
  type: 'feature',
  name: 'Notes',
  queries: {
    count: { label: 'Count notes', output: z.number() },
  },
});

const file = 'release.json';
const last = existsSync(file)
  ? releaseSchema.parse(JSON.parse(readFileSync(file, 'utf8')))
  : undefined;
const { release, changes } = nextRelease(notes, last);

for (const { level, what, path } of changes) {
  console.log(`${level}: ${path} was ${what}`);
}

writeFileSync(file, JSON.stringify(release, null, 2));
```

The first release has the `version` of the plugin, or `1.0.0` without one. After that, the largest change decides:

| Version            | What changed                                                       |
| ------------------ | ------------------------------------------------------------------ |
| Major, `2.0.0`     | Something that others use can stop working                         |
| Minor, `1.3.0`     | There is more to use, and everything that others use still works   |
| Patch, `1.2.1`     | Only what people read or where they see it changed                 |
| The same as before | Nothing of this changed. `release` is then the last release itself |

What counts as each of them:

- **Major:** a query, action, component, part of a component, placeholder, setting, option of a setting or contribution is gone, or a query, action or component became `internal`. One takes less than before, needs something new, or gives something else or possibly nothing. The `type` of the plugin is another one.
- **Minor:** there is a new one of these, or a new plugin in `uses`. One takes more than before, or gives something else that still fits its old schema, such as an object with more fields.
- **Patch:** a label, the `name`, the `author`, the `about`, the `icons` or the `onboarding` changed. A contribution has the same key and another value or `needs`. The contributions, the options of a setting or the fields of a schema are in another order. A plugin is no longer in `uses`.

Something `internal` does not count, because no other plugin can use it. An application can still use it, so say so with `atLeast` when you change one that yours does. A change of `edits` does not count either.

`changes` has everything that changed, with the `level`, `what` happened (`added`, `removed` or `changed`) and the `path`, such as `queries.count.output`. When the `type` of the plugin changed, it only has that. It is empty for a first release. It can also be empty for a later one, when only `atLeast` or the plugin's own `version` made it higher.

## Choose a higher version

Some changes are not in the definition, such as a fix in the code. Say so with `atLeast`:

```ts
import { definePlugin } from '@texivora/plugin-sdk';
import { nextRelease } from '@texivora/plugin-sdk-release';

const notes = definePlugin({ type: 'feature', name: 'Notes' });
const { release: first } = nextRelease(notes);
const { release } = nextRelease(notes, first, { atLeast: 'patch' });

console.log(release.version); // 1.0.1
```

The larger of `atLeast` and the changes decides the next version. To go to a certain one, set the `version` of the plugin. It is used when it is higher than that next version. Neither can make a version lower.

## What it cannot tell

Schemas are compared as JSON Schema of draft 7. Any library with [Standard JSON Schema](https://standardschema.dev/json-schema) that supports this draft can give that, such as Zod 4.2 and later. `unknown` lists where a schema could not, such as `actions.upload.input` for one with `z.instanceof(Blob)`. A change there is not noticed, so use `atLeast`. When only one of the two releases could say what it is, that is a major change.

It also does not see checks that JSON Schema has no words for, such as a `refine` in Zod. When it cannot tell whether a changed schema still takes everything that it took, such as after a change of a regular expression, it counts that as a major change.

## Compare without a version

`contractOf` returns what others can see of a plugin, as plain data, and `compareContracts` returns the changes between two of them. `nextRelease` uses both. The types are `PluginRelease`, `NextRelease`, `Change`, `ChangeLevel`, `Contract` and `ContractType`.
