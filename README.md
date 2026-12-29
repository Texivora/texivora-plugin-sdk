# Texivora Plugin SDK

Experimental headless plugin capability and onboarding proof with six independently versioned packages: core (`@texivora/plugin-sdk`), Drizzle storage (`@texivora/plugin-sdk-drizzle`), React (`@texivora/plugin-sdk-react`), devtools (`@texivora/plugin-sdk-devtools`), React devtools (`@texivora/plugin-sdk-devtools-react`) and versions (`@texivora/plugin-sdk-release`). Core defines behavior; framework bindings render it. This is not yet a registry, authorization service or application builder.

## Run the Notes fixture

```sh
pnpm install --frozen-lockfile
pnpm build
pnpm --filter notes-onboarding-example dev
```

The example offers single-form and multistep modes, conditional placement, simulated resource failures and an inspector. It modifies no real application and provides no production authorization. See package READMEs for controller ownership and supported APIs.

## Verification

```sh
pnpm format:check
pnpm typecheck
pnpm test
pnpm test:consumer
pnpm changeset:check
```

The consumer check packs all six libraries, installs their tarballs outside the workspace with local dependency overrides, compiles valid/invalid TypeScript usage, and server-renders the React bindings. It retains its temporary directory for diagnosis. CI checks the whole workspace and packed consumer, and runs each library’s tests in a discovered package matrix.

## Releases and limits

Add a Changeset for every public package change, but none for changes outside the packages, such as workflows and this README: with only an empty Changeset on `main`, versions that wait to be published are not. A change to a package's own tooling still needs an empty one. Packages version independently; `pnpm version:packages` prepares versions and changelogs. Initial versions remain 0.0.0 until the pending minor Changesets are applied. Before 1.0, breaking API changes require a minor entry and compatible fixes a patch.

On pushes to `main`, `.github/workflows/release.yml` runs CI, builds the packages and uses Changesets to create or update a version PR. Once that PR passes the workspace checks and every package test job, CI automatically squash-merges the exact tested commit. Its push to `main` triggers npm publication and GitHub releases. Only same-repository PRs from `changeset-release/main` into `main` qualify; feature PRs are never merged by this automation. Updated, closed or draft release PRs are skipped. GitHub merge restrictions still apply.

The release workflow also supports manual retries. Add a `RELEASE_TOKEN` repository secret with Contents and Pull requests write permissions; it authenticates release-branch pushes, version PR creation and the automated merge so those actions trigger subsequent workflows. Merge automation loads its script from the PR's base commit, not the release branch.

The workflow publishes through each package's Trusted Publisher and uses no npm token. Set one up for every package that is already on npm. This needs npm 11.15 or later and an npm account with write access to the package and two-factor authentication turned on:

```bash
npm trust github @texivora/plugin-sdk --file release.yml --repo Texivora/texivora-plugin-sdk --allow-publish
```

The names are case-sensitive. A publisher expires unless a package version is published through it within two days, so set it up just before a release. To change its repository or workflow, find its ID with `npm trust list @texivora/plugin-sdk`, remove it with `npm trust revoke @texivora/plugin-sdk --id=<trust-id>` and add it again.

Publishing retries up to three times; Changesets skips versions already published on each retry. Changesets is pinned to 2.31.0 because 3.1.0 invokes the wrong Biome executable during version generation. The version script explicitly formats generated files with the workspace's Biome/ESLint configuration.

The proof supports string-valued text, single-choice and resource prompts. General schema validation, action prompts, multiple selection, persistent sessions and detailed execution traces are follow-up work. Setup hosts must revalidate schemas, resources, scope, authorization and idempotency on the server. Devtools are explicitly attached, and sensitive prompt values are redacted before history retention.
