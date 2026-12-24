# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

Minuteson is a Discord app (HTTP interactions, no gateway) running as a Cloudflare Worker, built on [discord-hono](https://discord-hono.luis.fun/). `worker-v3` is a from-scratch rewrite with no shared history with `main` or `worker-v2`. Those branches hold earlier versions of the same app: useful as reference, but their paths, names and scripts differ.

## Commands

```sh
npm run dev         # cf dev: local Worker
npm run build       # cf build; targets the PRODUCTION Discord app unless given `-- --mode development`
npm run deploy      # cf deploy; builds first, so the same default applies
npm run check       # regenerate Worker types, then format check + lint + typecheck
npm run typecheck   # regenerate Worker types, then typecheck only
npm run format      # vp fmt (writes)
npm test            # vp test, runs once

npx vp check --fix              # auto-fix format and lint
npx vp test test/signature.test.ts   # one test file
npx vp test -t "name"           # tests matching a name

npm run register-commands:dev   # register slash commands for the development app
npm run register-commands:prod  # same for the production app

npx cf d1 migrations create "<message>"
npx cf d1 migrations apply <database-id> --local   # omit --local for the deployed database
```

- `vp` is Vite+, which bundles Vite, Vitest, oxlint and the formatter. `vite` and `vitest` are pinned to matching builds through `overrides`; don't upgrade them independently.
- Use `cf`, not `wrangler`. Find commands with `npx cf cli search "<task>"` instead of browsing nested `--help`, and docs with `npx cf docs search "<question>"`. Keep those queries free of IDs, names and domains.
- Registering commands changes the live Discord app and replaces its whole command set for the guild. It is needed after changing a command's name, description or options, not after changing a handler. The script refuses to run without `--guild`.

## Architecture

**Request path.** `src/index.ts` (Worker entrypoint) → `src/app/index.ts` (builds the discord-hono app and loads every handler) → a handler in `src/app/Features/`.

**Factory.** Create every handler from the shared factory in `src/app/init.ts` (`factory.command`, `.subCommand`, `.component`, `.modal`), which types `c.env` with the Worker bindings. Each call returns a `{ command | component | modal, handler }` object, so other modules can reuse the definition: a subcommand opens a modal with `c.resModal(WriteModal.modal.clone())`.

**Features.** Code is grouped by feature, not by handler kind. A feature is a single file that default-exports one handler (`Ping.ts`), or a folder whose `index.ts` default-exports a flat array of all its handlers: commands, modals and components together (`Recommendation/`). `Features/index.ts` joins them into one flat array, spreading the folder features. A handler missing from that chain is never served. Keep these as arrays, not objects merged by key, because a repeated key would silently drop a handler.

Both `src/app/index.ts` (`.loader()`) and `scripts/registerCommands.ts` (`factory.getCommands()`, which picks out the commands) use that array.

**Routing.** discord-hono routes commands by name, and components and modals by the part of `custom_id` before `;` (the rest is `custom_value`, available as `c.ref.custom_value`). A `custom_id` must therefore be unique across all features, separately for components and for modals; a duplicate replaces the earlier handler with only a console warning.

**Subcommands.** They are not listed in the feature's `index.ts`. The command file keeps a `subs` array that feeds both `factory.getSubCommands(subs)` and `factory.subLoader(subs, fallback)`. The fallback answers subcommands that Discord still has registered but the code no longer defines.

**Panels.** A panel file (`ConfigPanel.ts`) exports a render function that returns one container, and default-exports an array of the handlers for the panel's components. The command that opens the panel and the handlers that refresh it both call the render function, wrapping the result in an array: `components: [renderX(...)]`.

**Storage.** A feature's D1 queries live in its `Store.ts`, as functions that take the database as their first argument (`getRecommendationChannel(c.env.DATABASE, guildId)`). Handlers call these instead of writing SQL.

**Shared helpers.** Code that isn't tied to one feature goes in `src/app/lib/`. `permissions.ts` checks the permission strings Discord sends: `member.permissions` for the user, `app_permissions` for the bot. Its helpers count Administrator as having every permission, and return `false` when the string is missing.

**Two Discord apps.** `discord.config.ts` holds the public IDs and keys of the `development` and `production` apps. `cloudflare.config.ts` picks one from the `cf` mode, falling back to development for unknown modes (including Vitest's). The register script picks one from the `MODE` variable instead. It can't import `cloudflare.config.ts`, because plain Node rejects the `cf-worker` import attribute, so config shared with scripts belongs in `discord.config.ts`.

**Bindings.** `cloudflare.config.ts` is the source of truth, and `cf workers types` generates the global `Env` from it into `.cloudflare/types/` (gitignored). Rerun it after changing a binding. The D1 database is `c.env.DATABASE`, with its schema in `migrations/`.

**Secrets.** `.env.local` (development) and `.env.production` hold `DISCORD_BOT_TOKEN` and `MODE`. Don't read or print these files.

## Pitfalls

- Keep the explicit `ExportedHandler<Env>` annotation in `src/index.ts`. `Env` is derived from a config that imports the entrypoint, so an inferred type there becomes circular and causes misleading "Property does not exist on type 'Env'" errors.
- `scripts/` runs in plain Node with type stripping, and imports `src/app`. Imports therefore need explicit `.ts` extensions, aliases must be `package.json` `imports` (`#app/*`) rather than tsconfig `paths`, and Vite-only features such as `import.meta.glob` don't work in `src/app`.
- `discordEnv` in `src/app/index.ts` maps this project's binding names to the ones discord-hono expects. Update it if a `DISCORD_*` binding is renamed.
- discord-hono `make*` builders change in place. `.clone()` a module-level builder before customizing it per request.
- Each `c.flags(...)` call replaces the previous flags, so pass them all at once.
- `c.resDefer(handler)` picks its response type as soon as `handler` first awaits. Call `c.update()` before `resDefer`, not after an `await` inside it.

## Testing

Tests live in `test/`, mirroring the paths under `src/app/`; `test/signature.test.ts` covers the signature check, including Discord's own PING (not the `/ping` command). Import test APIs from `vite-plus/test`. `vitest.config.ts` runs the tests inside workerd with the bindings from `cloudflare.config.ts`, except for a fake `DISCORD_BOT_TOKEN` and a test-only `DISCORD_APP_PUBLIC_KEY`.

- `discord-api-types` is CommonJS, which workerd can't load directly, so `vitest.config.ts` pre-bundles it through `deps.optimizer.ssr.include`. Add any other dependency that fails with a similar `Module not found: ./gateway/v10` error there.
- `test/setup.ts` applies `migrations/` to the test database before each test file. Rows persist between tests in the same file, so clear the tables a test uses in `beforeEach`.
- discord-hono verifies real Ed25519 signatures, so its `testCommandRequestInit` helper (dummy signature) is rejected. Send interactions with `sendInteraction` from `test/helpers/interactions.ts`, which signs them with the test key pair and calls the Worker through `exports.default.fetch(...)`.
- Call `mockDiscordApi()` from `test/helpers/discordApi.ts` before any interaction that makes the Worker call Discord. It records the requests instead of sending them, and its `followup()` waits for the end of a deferred response. Undo it with `vi.restoreAllMocks()` in `afterEach`.

## Conventions

- Before writing Discord code by hand, check whether discord-hono provides it (builders, `register`, `createRest`, `webhook`, `retry429`). Its full API is in `node_modules/discord-hono/dist/index.d.mts`.
- Import Discord types, enums and constants only from `discord-api-types/v10`, in tests too. Don't write their values by hand.
- Make file changes with the editor tools (Edit/Write) so the user sees diffs.
- Commit only when asked, split into logical chunks.
