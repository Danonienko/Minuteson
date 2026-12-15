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

- **Discover commands with `npx cf cli search "<task description>"`, never with `--help`.** One search usually returns every related command (e.g. create, apply and list for D1 migrations), and its summaries often answer the question on their own.
- Run `npx cf <command> --help` only when all of these hold:
  - it's on a full command that search returned;
  - you need details the summary lacks, such as positional arguments or flags;
  - it's one call at a time, not several `--help` calls chained in one shell command.

  Never run `--help` on `cf` itself or on a command group (`cf d1 --help`, `cf d1 migrations --help`) to browse. `cf` prints its "STOP: AGENT COMMAND DISCOVERY" banner on every `--help` call. Treat it as a reminder of these rules.

- Look up Cloudflare docs with `npx cf docs search "<question>"`.
- Keep search queries anonymous: describe the action and resource type only, with no account IDs, app IDs, domains, tokens or names.

## Commands

| Task                              | Command                                                   |
| --------------------------------- | --------------------------------------------------------- |
| Local dev server (Vite + workerd) | `npm run dev` (`cf dev`)                                  |
| Build                             | `npm run build` (`cf build`)                              |
| Deploy                            | `npm run deploy` (`cf deploy`)                            |
| Format + lint + typecheck         | `npm run check` (`cf workers types && vp check`)          |
| Typecheck only                    | `npm run typecheck`                                       |
| Format                            | `npm run format` (`vp fmt`)                               |
| Tests                             | `npm test` (`vp test`)                                    |
| Tests with coverage (Istanbul)    | `npm run test:coverage` (report in `coverage/`)           |
| Single test file / name           | `npx vp test tests/foo.test.ts` / `npx vp test -t "name"` |
| Register commands to test guild   | `npm run register`                                        |
| Register commands globally        | `npm run register -- --global`                            |
| New D1 migration                  | `npx cf d1 migrations create "<message>"`                 |
| Apply migrations to local dev DB  | `npx cf d1 migrations apply <database-id> --local`        |
| Apply migrations to deployed DB   | `npx cf d1 migrations apply <database-id>`                |

`vp` is **Vite+** (`vite-plus`), which bundles Vite, Vitest, the oxlint linter and the formatter. `vite` and `vitest` are pinned through `overrides` to the Vite+ builds; don't upgrade them independently. The same goes for `@vitest/coverage-istanbul`: it must be pinned to exactly the Vitest version Vite+ bundles, or `vp test --coverage` fails. Coverage uses Istanbul because workerd doesn't support V8 coverage. The formatter uses tabs. Lint is type-aware, so lint errors can come from type errors. Lint suppressions use `// oxlint-disable-next-line <rule>`.

`vitest.config.ts` defines two test projects:

- **`worker`**: `tests/worker/**/*.test.ts`, run inside workerd through `@cloudflare/vitest-plugin` (`cloudflareTest({ config: true })`, which reads `cloudflare.config.ts`).
- **`node`**: `tests/node/**/*.test.ts`, run in plain Node. Tests for Node scripts in `scripts/` go here.

Worker tests:

- `tests/worker/index.test.ts` covers the entrypoint: health check, signature verification and interaction routing.
- **Each command has its own test file in `tests/worker/commands/`**, named after the command module (`Ping.ts` → `Ping.test.ts`). Add one with every new command. A command with subcommands mirrors its folder: `Recommendation/index.ts` → `Recommendation/index.test.ts` (the command and its subcommand routing), and each subcommand module gets its own (`Recommendation/Config.ts` → `Recommendation/Config.test.ts`). Components and modals get the same in `tests/worker/components/` and `tests/worker/modals/`.
- The test D1 database has every migration in `migrations/` applied: `vitest.config.ts` reads them with `readD1Migrations` and `tests/worker/apply-migrations.ts` (a setup file) applies them. Storage persists across tests in a file, so give each test its own guild ID.
- Send interactions through `tests/worker/interactions.ts`. Tests can't sign with Discord's key, so it signs requests with a generated Ed25519 key pair and passes the Worker an env whose `DISCORD_APP_PUBLIC_KEY` is the test public key. Build command payloads with discord-hono's `testCommandRequestBodyJson(Command.command, options)`. Its `testCommandRequestInit` uses a fake signature, which this app's real verification rejects. The helper supports neither subcommands nor guild fields (`guild_id`, `member.permissions`), so payloads that need them, and component and modal submit payloads, are built by hand (see `tests/worker/commands/Recommendation/Config.test.ts`).
- Worker tests can import `discord-api-types` enums (`InteractionType`, `InteractionResponseType`, ...) from `discord-api-types/v10`. The package is CommonJS, which workerd can't load directly, so the `worker` project pre-bundles it with `deps.optimizer.ssr.include`. Importing another entry point (e.g. `discord-api-types/v9`) means adding it to that list.

## Node scripts (`scripts/`)

Node scripts (such as `scripts/register-commands.ts`) run directly with Node's built-in TypeScript type stripping (`node scripts/foo.ts`), with no build step. They are typechecked by `scripts/tsconfig.json` (Node types), which also covers `tests/node/`. The root `tsconfig.json` (Workers types) doesn't include `scripts/` and excludes `tests/node/`, so the two sets of globals don't mix.

**Every Node script must be unit-testable, and must have a test in `tests/node/`:**

- Put the logic in exported functions. Importing the module must have no side effects: run the CLI only under `if (import.meta.main) { ... }`. Mark that block `/* istanbul ignore if -- @preserve */`: its test runs the script in a child process, which coverage can't see.
- Take `argv`, environment variables and external calls (e.g. discord-hono's `register`, `fetch`) as parameters with real defaults, so tests can inject values and mocks instead of touching `process` or the network.
- Have `main()` return an exit code (assigned to `process.exitCode`) instead of calling `process.exit()`, and report errors with `console.error` rather than letting them escape.
- Relative imports need explicit `.ts` extensions, because Node doesn't resolve extensionless paths. This applies to every `src/` module a script imports, so `src/` uses `.ts` extensions throughout. Vite resolves extensionless imports, so `npm run dev` and the Worker tests won't catch a missing one; `npm run register` fails with `ERR_MODULE_NOT_FOUND`.
- Import aliases are Node subpath imports in `package.json` `"imports"`:
  - `#commands`, `#modals`, `#components`: a registry's `index.ts`.
  - `#commands/*`, `#modals/*`, `#components/*`: a module in that registry's folder, with its `.ts` extension (e.g. `#commands/Ping.ts`).
  - `#app/*`: any other module under `src/app/`, with its `.ts` extension. Import the shared factory as `#app/init.ts`.

  Use these aliases for any `src/app/` module outside the importing file's own folder, instead of `../` paths. A `./` import of a module in the same folder, such as a registry's `index.ts` importing its modules, is fine. Node, Vite, Vitest and TypeScript all resolve them natively. Don't switch to tsconfig `paths` (`@modals`): Node ignores tsconfig, so `npm run register` would break.

- Node can't import `cloudflare.config.ts` (its `cf-worker` import attribute). Plain-text config that scripts need lives in `discord.config.ts`, which `cloudflare.config.ts` imports.

## Configuration and bindings

- `cloudflare.config.ts` (`cf/config` `defineConfig`) is the single source of truth for the Worker: name, compatibility date, entrypoint, and `env` bindings (`bindings.text(...)` for plain vars, `bindings.secret()` for secrets). The plain-text Discord values (app ID, public key, test guild ID) are defined in `discord.config.ts` and imported from there, so Node scripts can share them.
- **D1 database:** the `DATABASE` binding (`bindings.d1(...)`, with the database's ID) is the app's storage; handlers use it as `c.env.DATABASE`. Its schema lives in numbered SQL files in `migrations/`; change it only by adding a migration (`npx cf d1 migrations create`), never by editing an applied one. Worker tests apply migrations automatically, but `cf dev`'s local database and the deployed one need `npx cf d1 migrations apply` (with `--local` for dev), and the deployed one needs it before deploying code that uses the new schema.
- `.cloudflare/types/index.d.ts` is **generated** by `cf workers types`, which defines the global `Env` interface from those bindings. After adding or changing a binding, run `npx cf workers types` (or `npm run check`/`typecheck`, which do it first). `.cloudflare/` also holds local Miniflare state and is gitignored.
- Local secret values live in `.env` only; this project doesn't use `.env.local`. The Cloudflare Vite plugin reads `.env` during `cf dev`, and `npm run register` loads it through Node's `--env-file-if-exists=.env`. `DISCORD_APP_TOKEN` is a secret; the app ID, public key and test guild ID are plain-text bindings whose values come from `discord.config.ts`.

## Architecture

Request flow: `src/index.ts` → `src/app/index.ts` → command, component and modal handlers.

- `src/app/init.ts` creates the shared discord-hono factory, `createFactory<{ Bindings: Env }>()`, so handlers see typed Worker bindings on `c.env`. Create commands, subcommands, components and modals from this factory.
- **Registries:** `src/app/commands/index.ts`, `src/app/components/index.ts` and `src/app/modals/index.ts` are registry objects (`Commands`, `Components`, `Modals`). `src/app/index.ts` loads all three into the `DiscordHono` app with `.loader([...Object.values(Commands), ...Object.values(Modals), ...Object.values(Components)])`, so a new handler is wired in by adding it to its registry. discord-hono routes components and modals by `custom_id`.
- **Subcommands:** a command with subcommands is a folder (`src/app/commands/Recommendation/`). Each subcommand is a module made with `factory.subCommand(makeSubCommand(...), handler)`. The folder's `index.ts` builds the command with `.options(factory.getSubCommands(subs))` and routes with `factory.subLoader(subs, fallback)`. The fallback answers a subcommand Discord still has registered but the code no longer defines.
- **Permissions:** `src/app/permissions.ts` checks `interaction.member?.permissions` (e.g. `canManageChannels`, which also accepts Administrator). A component that saves something rechecks the permission itself, not just the command that showed it, because the member may have lost it since.
- **discord-hono quirks:** each `c.flags(...)` call replaces the previous flags, so pass them all in one call (`c.flags("EPHEMERAL", "IS_COMPONENTS_V2")`). `make*` builders change in place, so `.clone()` a shared builder before customizing it per message.
- `src/index.ts` exports `{ fetch: Discord.fetch }` as the Worker's default export, **explicitly typed `ExportedHandler<Env>`**. Keep that annotation. `Env` is inferred from `cloudflare.config.ts`, which includes `typeof` the entrypoint module, so an inferred entrypoint type that reads `Env` (e.g. `env?.DISCORD_APP_TOKEN` in `discordEnv`) creates a circular type. TypeScript then reports bogus errors like "Property 'DISCORD_APP_TOKEN' does not exist on type 'Env'". Don't spread the whole `DiscordHono` instance either: its `scheduled` signature doesn't match `ExportedHandler`. Export `scheduled` only if cron triggers are added, and fix its type then.
- **Env naming:** discord-hono reads `DISCORD_APPLICATION_ID`, `DISCORD_TOKEN` and `DISCORD_PUBLIC_KEY` by default, but this project's bindings are named `DISCORD_APP_ID`, `DISCORD_APP_TOKEN` and `DISCORD_APP_PUBLIC_KEY`. The `discordEnv` option in `src/app/index.ts` must map them (`{ APPLICATION_ID, TOKEN, PUBLIC_KEY }`), or signature verification fails because `PUBLIC_KEY` is missing.
- **Command registration:** `scripts/register-commands.ts` collects every command in the `Commands` registry with `factory.getCommands(...)` and sends them with discord-hono's `register`. By default it registers to `DISCORD_APP_TEST_GUILD_ID`, where updates show up instantly. `--global` registers to every guild, which can take up to an hour to show. Rerun it after adding a command or changing a command's name, description or options.
