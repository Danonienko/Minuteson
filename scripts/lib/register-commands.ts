import { readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { parseArgs, parseEnv } from "node:util";

import {
	ApplicationCommandType,
	Routes,
	type APIApplicationCommand,
	type RESTPostAPIApplicationCommandsJSONBody,
	type RESTPutAPIApplicationCommandsResult,
} from "discord-api-types/v10";
import { register } from "discord-hono";

import Commands from "#app/commands/index.ts";
import factory from "#app/init.ts";

import { DISCORD_APP_TEST_SERVER, discordAppFor, type DiscordAppMode } from "../../discord.config.ts";

/** Where the bot token for each mode is read from, relative to the project root. */
export const ENV_FILES = {
	development: ".env.local",
	production: ".env.production",
} as const satisfies Record<DiscordAppMode, string>;

export const TOKEN_VARIABLE = "DISCORD_APP_TOKEN";

const MODE_ALIASES: Record<string, DiscordAppMode> = {
	development: "development",
	dev: "development",
	production: "production",
	prod: "production",
};

const COMMAND_TYPE_LABELS: Record<ApplicationCommandType, string> = {
	[ApplicationCommandType.ChatInput]: "slash",
	[ApplicationCommandType.User]: "user",
	[ApplicationCommandType.Message]: "message",
	[ApplicationCommandType.PrimaryEntryPoint]: "entry point",
};

const SNOWFLAKE = /^\d{17,20}$/;

export const USAGE = `Usage: npm run register -- [options]

Registers the app's commands with Discord (overwrites the existing set).

Options:
  -m, --mode <mode>   development | dev | production | prod   (default: development)
  -g, --guild <id>    register to this guild                  (default: test server ${DISCORD_APP_TEST_SERVER})
      --global        register globally instead of to a guild
      --dry-run       print what would be sent without calling Discord
  -h, --help          show this help

The bot token is read from ${TOKEN_VARIABLE} in ${ENV_FILES.development} (development) or ${ENV_FILES.production} (production).`;

export type RegisterScope = { readonly kind: "guild"; readonly guildId: string } | { readonly kind: "global" };

export interface RegisterOptions {
	readonly mode: DiscordAppMode;
	readonly scope: RegisterScope;
	readonly dryRun: boolean;
}

export type ParsedArgs = { readonly help: true } | { readonly help: false; readonly options: RegisterOptions };

export interface RegisterDeps {
	/** Project root; env files are resolved against it. */
	readonly cwd: string;
	readonly readFile: (path: string) => Promise<string>;
	readonly register: typeof register;
	readonly commands: readonly RESTPostAPIApplicationCommandsJSONBody[];
	readonly log: (message: string) => void;
	readonly error: (message: string) => void;
	/** Milliseconds, used to time the request. */
	readonly now: () => number;
}

/** Parses CLI arguments. Throws on unknown or invalid options. */
export function parseCliArgs(argv: readonly string[]): ParsedArgs {
	const { values } = parseArgs({
		args: [...argv],
		strict: true,
		allowPositionals: false,
		options: {
			mode: { type: "string", short: "m", default: "development" },
			guild: { type: "string", short: "g" },
			global: { type: "boolean", default: false },
			"dry-run": { type: "boolean", default: false },
			help: { type: "boolean", short: "h", default: false },
		},
	});

	if (values.help) return { help: true };

	const mode = MODE_ALIASES[values.mode];
	if (!mode) throw new Error(`Unknown mode "${values.mode}". Use development (dev) or production (prod).`);

	if (values.global && values.guild !== undefined) throw new Error("Use either --global or --guild, not both.");

	const guildId = values.guild ?? DISCORD_APP_TEST_SERVER;
	if (!SNOWFLAKE.test(guildId)) throw new Error(`"${guildId}" is not a valid guild ID.`);

	const scope: RegisterScope = values.global ? { kind: "global" } : { kind: "guild", guildId };

	return { help: false, options: { mode, scope, dryRun: values["dry-run"] } };
}

/** Reads the bot token for `mode` from its env file. */
export async function readToken(mode: DiscordAppMode, deps: Pick<RegisterDeps, "cwd" | "readFile">): Promise<string> {
	const file = ENV_FILES[mode];
	let content: string;
	try {
		content = await deps.readFile(join(deps.cwd, file));
	} catch (cause) {
		throw new Error(`Could not read ${file}. Create it from .env.example.`, { cause });
	}

	const token = parseEnv(content)[TOKEN_VARIABLE];
	if (!token) throw new Error(`${TOKEN_VARIABLE} is missing or empty in ${file}.`);
	return token;
}

export function describeCommand(command: RESTPostAPIApplicationCommandsJSONBody | APIApplicationCommand): string {
	const type = COMMAND_TYPE_LABELS[command.type ?? ApplicationCommandType.ChatInput];
	const description = "description" in command && command.description ? ` — ${command.description}` : "";
	return `[${type}] ${command.name}${description}`;
}

/** Runs the CLI. Resolves to the process exit code. */
export async function run(argv: readonly string[], deps: RegisterDeps): Promise<number> {
	const { log, error } = deps;

	try {
		const parsed = parseCliArgs(argv);
		if (parsed.help) {
			log(USAGE);
			return 0;
		}

		const { mode, scope, dryRun } = parsed.options;
		const app = discordAppFor(mode);
		const guildId = scope.kind === "guild" ? scope.guildId : undefined;
		const route = guildId ? Routes.applicationGuildCommands(app.id, guildId) : Routes.applicationCommands(app.id);

		log("Registering Discord application commands");
		log(`  Mode:        ${mode}`);
		log(`  Application: ${app.id}`);
		log(`  Scope:       ${guildId ? `guild ${guildId}` : "global"}`);
		log(`  Request:     PUT ${route}`);
		log(`  Commands:    ${deps.commands.length}`);
		for (const command of deps.commands) log(`    ${describeCommand(command)}`);

		if (dryRun) {
			log("Dry run: Discord was not called. Payload:");
			log(JSON.stringify(deps.commands, null, 2));
			return 0;
		}

		const token = await readToken(mode, deps);
		log(`  Token:       ${TOKEN_VARIABLE} from ${ENV_FILES[mode]}`);

		log("Sending request to Discord...");
		const started = deps.now();
		const response = await deps.register([...deps.commands], app.id, token, guildId, { silent: true });
		const elapsed = Math.round(deps.now() - started);
		const body = await response.text();

		if (!response.ok) {
			error(`✖ Discord responded ${response.status} ${response.statusText} after ${elapsed} ms:`);
			error(body);
			return 1;
		}

		const registered = JSON.parse(body) as RESTPutAPIApplicationCommandsResult;
		log(`✔ Discord responded ${response.status} ${response.statusText} after ${elapsed} ms`);
		log(`  Registered ${registered.length} command(s):`);
		for (const command of registered) {
			log(`    ${describeCommand(command)} (id ${command.id}, version ${command.version})`);
		}
		return 0;
	} catch (err) {
		error(`✖ ${String(err)}`);
		error("Run with --help for usage.");
		return 1;
	}
}

export function createDefaultDeps(): RegisterDeps {
	return {
		cwd: resolve(import.meta.dirname, "../.."),
		readFile: (path) => readFile(path, "utf8"),
		register,
		// Round-trip through JSON to turn discord-hono builders into plain command bodies.
		commands: JSON.parse(JSON.stringify(factory.getCommands(Object.values(Commands)))),
		log: (message) => console.log(message),
		error: (message) => console.error(message),
		now: () => performance.now(),
	};
}
