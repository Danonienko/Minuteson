# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

Minuteson is a **Discord App** (HTTP interactions endpoint) running as a **Cloudflare Worker**. It was scaffolded with `cf`, the Cloudflare CLI, and uses [discord-hono](https://discord-hono.luis.fun/) for interaction handling, with `discord-api-types` for Discord payload types.

**Use `discord-hono` whenever possible.** Before writing Discord code by hand (REST calls, command registration, payload or component builders, signature verification, webhooks, rate-limit retries), check whether discord-hono already provides it: its exports include `register`, `createRest`, `webhook`, `retry429`, `inspectResponse` and the `make*` builders. Read its docs at https://discord-hono.luis.fun/ or its types in `node_modules/discord-hono/dist/index.d.mts`. Fall back to `discord-api-types` plus your own code only when discord-hono doesn't cover the case.

Import Discord API types only from `discord-api-types/v10`, the API version discord-hono targets. Lint (`no-restricted-imports` in `vite.config.ts`) rejects any other `discord-api-types` path: the bare package, other versions (`/v9`), and subpaths (`/rest/v10`), which `/v10` already re-exports.

## Editing files

Edit files with the editor tools (Read, Edit, Write), not with Python, sed or other scripts run through the shell. Python isn't installed on this machine, and the editor tools keep the tab indentation and line endings intact.

## Committing

Commit changes in logical chunks: one commit per self-contained change (e.g. a new command with its test, a config change, a docs update), not one commit for everything in the working tree. Stage files (or hunks) selectively so each commit has a focused message describing that change alone.

## Using `cf` for Cloudflare work

Use the `cf` CLI (installed locally as a dev dependency: `npx cf ...`) for anything Cloudflare-related: dev server, builds, deploys, generating types, managing secrets and resources, and looking up docs. Do not reach for `wrangler` or hand-edit a `wrangler.toml`/`wrangler.jsonc`; this project has none, and its Worker config lives in `cloudflare.config.ts`.

- Discover commands with `npx cf cli search "<task description>"`, then `npx cf <command> --help`. Don't explore by chaining nested `--help` calls.
- Look up Cloudflare docs with `npx cf docs search "<question>"`.
- Keep search queries anonymous: describe the action and resource type only, with no account IDs, app IDs, domains, tokens or names.

## Commands

| Task                              | Command                                                  |
| --------------------------------- | -------------------------------------------------------- |
| Local dev server (Vite + workerd) | `npm run dev` (`cf dev`)                                 |
| Build                             | `npm run build` (`cf build`)                             |
| Deploy                            | `npm run deploy` (`cf deploy`)                           |
| Format + lint + typecheck         | `npm run check` (`cf workers types && vp check`)         |
| Typecheck only                    | `npm run typecheck`                                      |
| Format                            | `npm run format` (`vp fmt`)                              |
| Tests                             | `npm test` (`vp test`)                                   |
| Tests with coverage (Istanbul)    | `npm run test:coverage` (report in `coverage/`)          |
| Single test file / name           | `npx vp test test/foo.test.ts` / `npx vp test -t "name"` |
| Register commands to test guild   | `npm run register`                                       |
| Register commands globally        | `npm run register -- --global`                           |

`vp` is **Vite+** (`vite-plus`), which bundles Vite, Vitest, the oxlint linter and the formatter. `vite` and `vitest` are pinned through `overrides` to the Vite+ builds; don't upgrade them independently. The same goes for `@vitest/coverage-istanbul`: it must be pinned to exactly the Vitest version Vite+ bundles, or `vp test --coverage` fails. Coverage uses Istanbul because workerd doesn't support V8 coverage. The formatter uses tabs. Lint is type-aware, so lint errors can come from type errors. Lint suppressions use `// oxlint-disable-next-line <rule>`.

`vitest.config.ts` defines two test projects:

- **`worker`**: `test/worker/**/*.test.ts`, run inside workerd through `@cloudflare/vitest-plugin` (`cloudflareTest({ config: true })`, which reads `cloudflare.config.ts`).
- **`node`**: `test/node/**/*.test.ts`, run in plain Node. Tests for Node scripts in `script/` go here.

Worker tests:

- `test/worker/index.test.ts` covers the entrypoint: health check, signature verification and interaction routing.
- **Each command has its own test file in `test/worker/commands/`**, named after the command module (`Ping.ts` → `Ping.test.ts`). Add one with every new command.
- Send interactions through `test/worker/interactions.ts`. Tests can't sign with Discord's key, so it signs requests with a generated Ed25519 key pair and passes the Worker an env whose `DISCORD_APP_PUBLIC_KEY` is the test public key. Build command payloads with discord-hono's `testCommandRequestBodyJson(Command.command, options)`. Its `testCommandRequestInit` uses a fake signature, which this app's real verification rejects.
- Worker tests can import `discord-api-types` enums (`InteractionType`, `InteractionResponseType`, ...) from `discord-api-types/v10`. The package is CommonJS, which workerd can't load directly, so the `worker` project pre-bundles it with `deps.optimizer.ssr.include`. Importing another entry point (e.g. `discord-api-types/v9`) means adding it to that list.

## Node scripts (`script/`)

Node scripts (such as `script/register-commands.ts`) run directly with Node's built-in TypeScript type stripping (`node script/foo.ts`), with no build step. They are typechecked by `script/tsconfig.json` (Node types), which also covers `test/node/`. The root `tsconfig.json` (Workers types) excludes them, so the two sets of globals don't mix.

**Every Node script must be unit-testable, and must have a test in `test/node/`:**

- Put the logic in exported functions. Importing the module must have no side effects: run the CLI only under `if (import.meta.main) { ... }`.
- Take `argv`, environment variables and external calls (e.g. discord-hono's `register`, `fetch`) as parameters with real defaults, so tests can inject values and mocks instead of touching `process` or the network.
- Have `main()` return an exit code (assigned to `process.exitCode`) instead of calling `process.exit()`, and report errors with `console.error` rather than letting them escape.
- Relative imports need explicit `.ts` extensions, because Node doesn't resolve extensionless paths. This applies to every `src/` module a script imports, so `src/` uses `.ts` extensions throughout.
- Node can't import `cloudflare.config.ts` (its `cf-worker` import attribute). Plain-text config that scripts need lives in `discord.config.ts`, which `cloudflare.config.ts` imports.

## Configuration and bindings

- `cloudflare.config.ts` (`cf/config` `defineConfig`) is the single source of truth for the Worker: name, compatibility date, entrypoint, and `env` bindings (`bindings.text(...)` for plain vars, `bindings.secret()` for secrets). The plain-text Discord values (app ID, public key, test guild ID) are defined in `discord.config.ts` and imported from there, so Node scripts can share them.
- `.cloudflare/types/index.d.ts` is **generated** by `cf workers types`, which defines the global `Env` interface from those bindings. After adding or changing a binding, run `npx cf workers types` (or `npm run check`/`typecheck`, which do it first). `.cloudflare/` also holds local Miniflare state and is gitignored.
- Local secret values come from `.env` / `.env.local` / `.env.<mode>` (read by the Cloudflare Vite plugin during `cf dev`). `DISCORD_APP_TOKEN` is a secret; the app ID, public key and test guild ID are plain-text bindings whose values come from `discord.config.ts`. `npm run register` loads `.env` / `.env.local` through Node's `--env-file-if-exists`.

## Architecture

Request flow: `src/index.ts` → `src/app/index.ts` → command handlers.

- `src/app/init.ts` creates the shared discord-hono factory, `createFactory<{ Bindings: Env }>()`, so handlers see typed Worker bindings on `c.env`. Commands and components should be created from this factory.
- `src/app/commands/index.ts` is a registry object of commands. `src/app/index.ts` builds the `DiscordHono` app with `Factory.discord(...).loader(Object.values(Commands))`, so a new command is wired in by adding it to that object.
- `src/index.ts` exports `{ fetch: Discord.fetch }` as the Worker's default export, **explicitly typed `ExportedHandler<Env>`**. Keep that annotation. `Env` is inferred from `cloudflare.config.ts`, which includes `typeof` the entrypoint module, so an inferred entrypoint type that reads `Env` (e.g. `env?.DISCORD_APP_TOKEN` in `discordEnv`) creates a circular type. TypeScript then reports bogus errors like "Property 'DISCORD_APP_TOKEN' does not exist on type 'Env'". Don't spread the whole `DiscordHono` instance either: its `scheduled` signature doesn't match `ExportedHandler`. Export `scheduled` only if cron triggers are added, and fix its type then.
- **Env naming:** discord-hono reads `DISCORD_APPLICATION_ID`, `DISCORD_TOKEN` and `DISCORD_PUBLIC_KEY` by default, but this project's bindings are named `DISCORD_APP_ID`, `DISCORD_APP_TOKEN` and `DISCORD_APP_PUBLIC_KEY`. The `discordEnv` option in `src/app/index.ts` must map them (`{ APPLICATION_ID, TOKEN, PUBLIC_KEY }`), or signature verification fails because `PUBLIC_KEY` is missing.
- **Command registration:** `script/register-commands.ts` collects every command in the `Commands` registry with `factory.getCommands(...)` and sends them with discord-hono's `register`. By default it registers to `DISCORD_APP_TEST_GUILD_ID`, where updates show up instantly. `--global` registers to every guild, which can take up to an hour to show. Rerun it after adding a command or changing a command's name, description or options.
