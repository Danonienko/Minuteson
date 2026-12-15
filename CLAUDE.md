# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

Minuteson is a **Discord App** (HTTP interactions, no gateway) running as a **Cloudflare Worker**. It was scaffolded with `cf`, the Cloudflare CLI, and is configured through `cloudflare.config.ts` (not `wrangler.jsonc`). Much of it is still unfinished.

Toolchain: TypeScript 7, Vite+ (`vp`, which wraps Vite, Vitest, the formatter and the linter), `@cloudflare/vite-plugin`, `@cloudflare/vitest-plugin`.

## Commands

```sh
npm run dev          # cf dev: local Worker (development app by default)
npm run build        # cf build
npm run deploy       # cf deploy; add `-- --mode production` to target the production app
npm run check        # regenerate Worker types, then format + lint + typecheck (vp check)
npm run typecheck    # regenerate Worker types, then typecheck only
npm run format       # vp fmt
npm test             # vp test: both Vitest projects, once
npm run coverage     # tests + Istanbul coverage; fails below 100% statements/branches/functions/lines
npm run register     # register commands with Discord (see below)

npx vp test tests/worker/index.test.ts  # one test file (positional args are file filters)
npx vp test --project node              # one Vitest project: node | worker
npx vp test -t "routes the /ping"       # tests whose name matches a pattern
npx vp test watch                       # watch mode
```

`npm run register -- [--mode dev|prod] [--guild <id> | --global] [--dry-run] [--help]` runs `scripts/register-commands.ts` with plain `node` (native type stripping). By default it uses the development app and registers to the test guild (`DISCORD_APP_TEST_SERVER`). It reads `DISCORD_APP_TOKEN` from `.env.local` (development) or `.env.production` (production) only, and overwrites the whole command set for that scope. Prefer `--dry-run` to check the payload; a real run changes the live Discord app.

`cf workers types` writes `.cloudflare/types/index.d.ts`, which declares the global `Env` type from the bindings in `cloudflare.config.ts`. Rerun it (or `npm run check`) after changing bindings.

To discover `cf` commands, use `cf cli search "<task>"` rather than walking nested `--help` output; for Cloudflare documentation use `cf docs search "<question>"`. Keep those queries free of IDs, names and domains.

## Architecture

**Request path.** `src/index.ts` is the Worker entrypoint and only forwards `fetch` to the discord-hono app built in `src/app/index.ts`. That file calls `factory.discord({ discordEnv })` to map Worker bindings onto discord-hono's `TOKEN` / `APPLICATION_ID` / `PUBLIC_KEY`, then `.loader(...)` registers every handler.

**Shared factory.** `src/app/init.ts` exports the single `createFactory<{ Bindings: Env }>()`. Every command, component and modal is created from this factory (`factory.command(...)`, etc.) so handlers get a typed `c.env`. Import it as `#app/init.ts`.

**Handler registries.** Each handler kind has its own folder under `src/app/` (`commands/`, `components/`, `modals/`) with an `index.ts` that exports a `const` object of all handlers in that folder. `src/app/index.ts` passes `Object.values(...)` of those objects to the loader. A new handler must be added to its folder's `index.ts` or it will not be served. The register script builds its payload from the same commands registry via `factory.getCommands(...)`, so a command added there is both served and registered.

**Two Discord apps, chosen by mode.** `discord.config.ts` holds the public IDs and public keys of a `development` and a `production` Discord app, plus the test guild ID (`DISCORD_APP_TEST_SERVER`). `cloudflare.config.ts` calls `discordAppFor(ctx.mode)`: `production` selects the production app; `development`, `test` (the mode Vitest uses) or no mode selects the development app; any other mode throws. Pass `--mode` explicitly to `cf dev` / `cf build` / `cf deploy` when targeting production.

**Bindings** (declared in `cloudflare.config.ts`):

- `DISCORD_APP_ID`, `DISCORD_APP_PUBLIC_KEY`: plain text, from `discord.config.ts` per mode.
- `DISCORD_APP_TOKEN`: secret.
- `DATABASE`: D1 database `minuteson`. No schema or migrations exist yet.

**Secrets.** Local values live in `.env.local` (development) and `.env.production` (production); `.env.example` lists the variable names. The Vite plugin loads `.env`, `.env.local`, `.env.<mode>`, `.env.<mode>.local` in that order, later files winning. All `.env*` files except `.env.example` are gitignored. Never read or print the real `.env.*` files.

**Import map.** `package.json` maps `#app/*` to `./src/app/*`. Imports keep the `.ts` extension (`allowImportingTsExtensions`, `verbatimModuleSyntax`).

## Project layout rules

- Discord App code goes in `src/app/`.
- Node scripts go in `scripts/` and must be unit-testable: put the logic in `scripts/lib/` behind an injected `deps` object (file reads, network, console, clock), and keep `scripts/<name>.ts` as a branch-free entry that calls it. The entry itself is tested by mocking its lib module (see `tests/node/scripts/register-commands.entry.test.ts`).
- Tests go in `tests/`: Node tests in `tests/node/`, Worker tests in `tests/worker/`. Import test APIs from `vite-plus/test`.

## Testing setup

Test config lives in `vitest.config.ts` (not `vite.config.ts`, so the tests don't load `@cloudflare/vite-plugin`). It defines two projects:

- **node**: plain Node environment, `tests/node/**`.
- **worker**: runs inside workerd via `cloudflareTest({ config: true })`, `tests/worker/**`. It reads bindings from `cloudflare.config.ts` but overrides `DISCORD_APP_PUBLIC_KEY` and `DISCORD_APP_TOKEN` with fixed test values. Call the Worker with `exports.default.fetch(...)` from `cloudflare:workers`.

Things that are easy to get wrong:

- **Signed interactions.** discord-hono checks the real Ed25519 signature on every POST, and its `testCommandRequestInit` helper uses a dummy signature that fails. The worker project instead binds the public half of a test-only key pair (`tests/worker/fixtures/signing-key.ts`). Build requests with `signedInteraction(...)` from `tests/worker/helpers/interactions.ts`, using `testCommandRequestBodyJson(Handler.command)` from discord-hono for command payloads.
- **CommonJS dependencies in workerd.** `discord-api-types` fails with `Module not found: ./gateway/v10` unless it is pre-bundled. It is listed in the worker project's `deps.optimizer.ssr.include`; add any other dependency that fails the same way there.
- **Coverage** uses Istanbul (`@vitest/coverage-istanbul`), because workerd does not support V8 coverage. Keep it at the same exact version as `vitest`. Coverage includes `src/`, `scripts/` and `discord.config.ts`, with a 100% threshold.
- **Types.** `tsconfig.json` loads both the Workers runtime types and `@types/node`. Where their globals clash (for example `URL` passed to `node:url`), use Node-only APIs such as `import.meta.dirname` in scripts.

## Conventions

- Use `discord-hono` for Discord App code wherever it offers the feature (handlers, builders such as `makeSlashCommand`, REST calls).
- Use `discord-api-types` for Discord constants and enums, imported from `discord-api-types/v10` only. Lint enforces this with `no-restricted-imports` in `vite.config.ts`. Oxlint's regex option has no look-ahead, so the rule uses a gitignore-style group (`discord-api-types/**`, `!discord-api-types/v10`).
- Look things up in the docs instead of guessing:
  - Discord Developer docs: https://discord.com/developers/docs
  - discord-hono: https://discord-hono.luis.fun/
  - Cloudflare Workers: https://developers.cloudflare.com/workers/
  - Workers Vitest integration: https://developers.cloudflare.com/workers/testing/vitest-integration/
  - Cloudflare CLI (`cf`): https://developers.cloudflare.com/cf/
  - Cloudflare D1: https://developers.cloudflare.com/d1/
  - Cloudflare (general): https://developers.cloudflare.com/
- Formatting (enforced by `vp fmt`, configured in `vite.config.ts`): tabs, double quotes, semicolons, 120-column lines, ES5 trailing commas, sorted imports. Linting is type-aware.
- Make file changes with the editor tools (Edit/Write) so the user sees diffs.
- Commit only when asked, and split commits into logical chunks.
