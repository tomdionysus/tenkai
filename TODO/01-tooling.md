# Phase 1: Tooling

Goal: the project builds, tests, lints and publishes the way a 2026 TypeScript
library does. Library behaviour should not change in this phase.

## Runtime and package

- [x] `engines.node: ">=24"`. (`.nvmrc` / `.node-version` still to add.)
- [x] ES modules throughout, `"type": "module"`.
- [x] `exports` map to the built package (`.`, `./server`, `./lib/*` in `dist/`, declarations beside the
      JavaScript), `"files": ["dist"]`, `"sideEffects": false`; `npm run build` (and `prepack`) compiles it.
- [x] `package-lock.json` regenerated with the current dependencies.

## Types

- [x] TypeScript throughout, `strict`: the library, its specs and tools, and every game.
      `tsconfig.base.json` holds the shared options (imports name `.ts` files, erasable syntax only,
      `verbatimModuleSyntax`); the root `tsconfig.json` and one in each game extend it;
      `tsconfig.build.json` emits the package. `npm run typecheck` checks them all.
- [x] The shared types in `lib/types.ts`; each class exports its options and records beside it.
- [ ] Run Node code without tsx once this Node's build strips types itself.

## Tests

- [x] Vitest with v8 coverage: `npm test` runs the library's, the Amiga tools' and every game's specs
      (`vitest.config.ts` at the root and in each game's folder); `npm run coverage` the library's with
      coverage.
- [ ] Use Vitest browser mode (Playwright provider) for anything touching the
      canvas or DOM events. Mocked contexts are why the Phase 0 boot bug was
      invisible to 191 passing tests.
- [ ] Keep `spec/mocks/ContextMock2D.js` only for pure draw-order assertions.

## Lint and format

- [ ] A linter: ESLint 9 flat config using `neostandard` (the
      maintained successor to `standard`, matching the existing JS Standard
      style). Alternatively Biome for lint + format in one tool.
- [ ] Normalise indentation: JSDoc blocks currently use tabs inside
      2-space-indented code.

## CI

- [x] No Travis or Coveralls files.
- [ ] GitHub Actions workflow: install, lint, typecheck, test (Node 24 for
      tooling; browser tests in Chromium, Firefox, WebKit via Playwright).
- [ ] Coverage: either upload to Codecov from Actions or just publish the
      summary in the job output.
- [ ] Dependabot or Renovate for the dev dependencies.

## Docs build

- [x] No generated docs in git: `docs/` is hand-written Markdown only.
- [ ] Build the API docs in CI and deploy to GitHub Pages via
      `actions/deploy-pages`.
- [x] Keep hand-written docs as Markdown in the repo (`docs/`).
- [ ] Generated API pages, if wanted beside `docs/api/`: TypeDoc reads the
      TypeScript and its doc comments.

## Done when

- `npm run lint`, `npm run typecheck`, `npm test` all pass locally and in
  Actions on a clean clone.
- Docs site deploys from `master` without any generated files in git.
