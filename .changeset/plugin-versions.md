---
"@texivora/plugin-sdk": minor
"@texivora/plugin-sdk-release": minor
---

The next version of a plugin follows from what changed in it.

- `version` in `definePlugin` says where a plugin starts, which is `1.0.0` without it.
- `nextRelease` in the new `@texivora/plugin-sdk-release` compares a plugin with its last release. It returns a major, minor or patch version by semver, with every change that led to it.
