# Texivora Plugin SDK

Experimental headless plugin capability and onboarding proof with four independently versioned packages: core (`@texivora/plugin-sdk`), React (`@texivora/plugin-sdk-react`), devtools (`@texivora/plugin-sdk-devtools`) and React devtools (`@texivora/plugin-sdk-devtools-react`). Core defines behavior; framework bindings render it. This is not yet a registry, authorization service or application builder.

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

The consumer check packs all four libraries, installs their tarballs outside the workspace with local dependency overrides, compiles valid/invalid TypeScript usage, and server-renders the React bindings. It retains its temporary directory for diagnosis. CI checks the whole workspace and packed consumer, and runs each library’s tests in a discovered package matrix.

## Releases and limits

Add a Changeset for every public package change, or an empty Changeset for tooling/examples. Packages version independently; `pnpm version:packages` prepares versions and changelogs. Initial versions remain 0.0.0 until the pending minor Changesets are applied. Before 1.0, breaking API changes require a minor entry and compatible fixes a patch.

On pushes to `main`, `.github/workflows/release.yml` runs CI, builds the packages and uses Changesets to create or update a version PR. Merging that PR triggers automatic npm publication and GitHub releases. The workflow also supports manual retries. Add a `RELEASE_TOKEN` repository secret with Contents and Pull requests write permissions; it authenticates checkout, release-branch pushes and version PR creation so those pushes trigger CI. Version PRs still require merging; the workflow does not merge them automatically.

Configure npm Trusted Publishers for all four packages with repository `Texivora/texivora-plugin-sdk` and workflow filename `release.yml` to use GitHub OIDC. An optional `NPM_TOKEN` repository secret supports token-based publishing, matching the react-layout workflow. Publishing retries up to three times; Changesets skips versions already published on each retry. Changesets is pinned to 2.31.0 because 3.1.0 invokes the wrong Biome executable during version generation. The version script explicitly formats generated files with the workspace's Biome/ESLint configuration.

The proof supports string-valued text, single-choice and resource prompts. General schema validation, action prompts, multiple selection, persistent sessions and detailed execution traces are follow-up work. Setup hosts must revalidate schemas, resources, scope, authorization and idempotency on the server. Devtools are explicitly attached, and sensitive prompt values are redacted before history retention.
