# AGENTS.md

This file gives coding agents the facts they need to work in this
repository.

## Project

`go-version-action` is a GitHub Action. It reads the `go.mod` file of a Go
project and gets the list of Go releases from `https://go.dev/dl/`. It then
writes the outputs `module`, `go-mod-version`, `minimal`, `latest` and
`matrix`.

The runner starts `src/main.js` directly (`runs.using: node24` in
`action.yml`). There is no build step, no `dist/` directory and no
`npm install` on the runner.

## Layout

- `action.yml`: the inputs, the outputs and the entry point of the action.
- `src/main.js`: reads the inputs, calls the version logic and writes the
  outputs and the job summary.
- `src/go-versions.js`: parses `go.mod`, gets the Go releases and builds
  the version matrix. It also holds the local version compare.
- `src/actions.js`: a small replacement for `@actions/core`. It reads
  `INPUT_*` variables and writes to `GITHUB_OUTPUT` and
  `GITHUB_STEP_SUMMARY`.
- `__tests__/`: Jest tests. `__tests__/testdata/dl.json` is a saved copy of
  the Go release list, and `__tests__/testdata/go.mod` is a test module.
- `.github/workflows/`: CI, lint and release workflows.

## Commands

Use Node 24 or later. Install the development tools first:

```bash
npm install
```

Run the formatter, the linter, the type check and the tests before you
commit:

```bash
npm run all
```

The separate scripts are `format`, `format-check`, `lint`, `lint-fix`,
`typecheck` and `test`.

## Rules

- Do not add runtime dependencies. The runner has no `node_modules`. When
  the action runs, an import of a package fails. Use Node built-ins and
  the global `fetch`.
- Put development tools in `devDependencies` only.
- Keep the source as JavaScript with JSDoc types. `tsc` checks the types
  with `checkJs` (see `tsconfig.json`). Do not add TypeScript files.
- Add JSDoc types to new functions, so that `npm run typecheck` passes
  with `strict`.
- Do not commit a build output or a `dist/` directory.
- If you change `src/actions.js`, keep the output formats that GitHub
  expects. The tests in `__tests__/actions.test.js` cover these formats.
- If you add or change an input or an output, update `action.yml`,
  `README.md` and the tests together.
- Tests must not use the network. Use `__tests__/testdata/dl.json` for
  Go release data.

## CI

- The `build` job in `.github/workflows/test.yml` runs `npm run all`.
- The Node major version must be the same in `runs.using` in `action.yml`,
  in the `build` job, and in `engines` and `@types/node` in
  `package.json`. Dependabot ignores new major versions of `@types/node`.
  If you change the Node version, change all of these together.
- The `test` job runs the action with `uses: ./` and no `npm install`.
  This job proves that the action runs from source without
  `node_modules`.
- The `test` job gets live data from `go.dev`. If Go publishes a new
  release, update the expected values in that job.
- The lint workflows check YAML (`yamllint`, strict), Markdown
  (`markdownlint`) and workflow files (`actionlint`).

## Releases

The release workflow runs after a green build on `main`. If `src/` or
`action.yml` changed since the last `vX.Y.Z` tag, it makes a new tag. It
also moves the major tag (for example `v2`). Do not make or move tags by
hand.

## Contributions

Contributions follow the Developer Certificate of Origin in
`CONTRIBUTING.md`.
