# @texivora/plugin-sdk-release

Works out the next version of a plugin from what changed in its definition. Use it where plugins are built or published: a plugin does not need it to run.

## Work out the next version

`nextRelease` takes a plugin and its last release, and returns the next one. Keep each release as JSON, because the next version is worked out from it:

```ts
import { definePlugin, query } from '@texivora/plugin-sdk';
import { nextRelease, releaseSchema } from '@texivora/plugin-sdk-release';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { z } from 'zod';

const notes = definePlugin({
  type: 'feature',
  name: 'Notes',
  offers: {
    count: query({ label: 'Count notes', output: z.number() }),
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

| Version            | What changed                                                                                                                                                    |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Major, `2.0.0`     | Something it offers or contributes is gone. Something it offers needs more than before, takes less, or gives something else                                     |
| Minor, `1.3.0`     | It offers, contributes or uses something new. Something it offers takes more than before, or gives more fields                                                  |
| Patch, `1.2.1`     | Only what people read changed, such as a label or its description, or what it puts in a placeholder under the same key. It no longer uses a plugin that it used |
| The same as before | Nothing of this changed. `release` is then the last release itself                                                                                              |

`queries`, `actions` and `components` that a plugin keeps to itself do not count, because nobody else can use them.

`changes` says why, with the `level`, `what` happened (`added`, `removed` or `changed`) and the `path`, such as `offers.count.output`.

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

To go to a certain version, set the `version` of the plugin. It is used when it is higher than the one that follows from the changes. Neither of these can make a version lower.

## What it cannot tell

Schemas are compared as JSON Schema. Any library with [Standard JSON Schema](https://standardschema.dev/json-schema) can give that, such as Zod 4.2 and later. `unknown` lists where a schema could not, such as `offers.upload.input` for one that takes a file. A change there is not noticed, so use `atLeast`.

It also does not see checks that JSON Schema has no words for, such as a `refine` in Zod. When it cannot tell whether a changed schema still takes everything that it took, such as after a change of a regular expression, it counts that as a major change.

## Compare without a version

`contractOf` returns what others can see of a plugin, as plain data, and `compareContracts` returns the changes between two of them. `nextRelease` uses both. The types are `PluginRelease`, `NextRelease`, `Change`, `ChangeLevel`, `Contract`, `ContractOffer` and `ContractType`.
