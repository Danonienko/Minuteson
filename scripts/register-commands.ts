/**
 * Registers the app's slash commands with Discord, using discord-hono's
 * `register` helper.
 *
 *   npm run register            # test guild (updates show up instantly)
 *   npm run register -- --global # every guild (can take up to an hour)
 *
 * Needs DISCORD_APP_TOKEN in the environment; `npm run register` loads it from
 * `.env` / `.env.local`. The app ID and test guild ID come from
 * `discord.config.ts`, and can be overridden with DISCORD_APP_ID and
 * DISCORD_APP_TEST_GUILD_ID.
 */
import { parseArgs } from "node:util";
import { commandOptionType, commandType, inspectResponse, register, type TypedResponse } from "discord-hono";
import { DISCORD_APP_ID, DISCORD_APP_TEST_GUILD_ID } from "../discord.config.ts";
import Commands from "../src/app/commands/index.ts";
import factory from "../src/app/init.ts";

/** The subset of discord-hono's `register` this script uses, so tests can mock it. */
export type RegisterFn = (
	commands: ReturnType<typeof getCommands>,
	applicationId: string,
	token: string,
	guildId: string | undefined,
	options: { silent: boolean },
) => Promise<Response | TypedResponse<unknown>>;

export interface RegisterOptions {
	/** Register globally instead of to the test guild. */
	global: boolean;
	token: string;
	applicationId: string;
	/** Required unless `global` is set. */
	guildId: string | undefined;
}

type ProcessEnv = Record<string, string | undefined>;

/** Builds the registration options from CLI arguments and environment variables. */
export function resolveOptions(argv: string[], env: ProcessEnv): RegisterOptions {
	const { values } = parseArgs({
		args: argv,
		options: { global: { type: "boolean", default: false } },
		strict: true,
	});

	const token = env.DISCORD_APP_TOKEN;
	if (!token) {
		throw new Error("DISCORD_APP_TOKEN is not set. Add it to .env or the environment.");
	}

	const applicationId = env.DISCORD_APP_ID || DISCORD_APP_ID;
	const guildId = values.global ? undefined : env.DISCORD_APP_TEST_GUILD_ID || DISCORD_APP_TEST_GUILD_ID;
	if (!values.global && !guildId) {
		throw new Error("No test guild ID. Set DISCORD_APP_TEST_GUILD_ID or pass --global.");
	}

	return { global: values.global, token, applicationId, guildId };
}

/** The JSON bodies of every command in the `Commands` registry. */
export function getCommands() {
	return factory.getCommands(Object.values(Commands));
}

/** A command option, as sent to or returned by Discord. Only the fields the report shows. */
export interface CommandOption {
	type: number;
	name: string;
	description?: string;
	required?: boolean;
	options?: CommandOption[];
}

/** A command, as sent to or returned by Discord (which adds `id`). Only the fields the report shows. */
export interface CommandSummary {
	id?: string;
	type?: number;
	name: string;
	description?: string;
	options?: CommandOption[];
}

const optionTypeNames: Record<number, string> = Object.fromEntries(
	Object.entries(commandOptionType).map(([name, value]) => [value, name]),
);

const commandKinds: Record<number, string> = {
	[commandType.ChatInput]: "slash command",
	[commandType.User]: "user context menu",
	[commandType.Message]: "message context menu",
	[commandType.PrimaryEntryPoint]: "entry point command",
};

const plural = (count: number, noun: string) => `${count} ${noun}${count === 1 ? "" : "s"}`;

/** Where the commands go: "to guild <id>" or "globally (every guild and DM)". */
export function describeTarget(options: RegisterOptions): string {
	return options.global ? "globally (every guild and DM)" : `to guild ${options.guildId}`;
}

/** One line per option, indented by nesting depth; subcommands list their own options. */
export function formatOptions(options: CommandOption[] = [], indent = "      "): string[] {
	return options.flatMap((option) => {
		const description = option.description ? ` — ${option.description}` : "";
		if (option.type === commandOptionType.Subcommand || option.type === commandOptionType.SubcommandGroup) {
			const kind = option.type === commandOptionType.Subcommand ? "subcommand" : "subcommand group";
			return [`${indent}${option.name} (${kind})${description}`, ...formatOptions(option.options, `${indent}  `)];
		}
		const name = option.required ? `<${option.name}>` : `[${option.name}]`;
		const type = optionTypeNames[option.type] ?? `type ${option.type}`;
		const required = option.required ? ", required" : "";
		return [`${indent}${name} (${type}${required})${description}`];
	});
}

/** A command's lines in the report: name, kind and ID, then its description and options. */
export function formatCommand(command: CommandSummary): string[] {
	const type = command.type ?? commandType.ChatInput;
	const label = type === commandType.ChatInput ? `/${command.name}` : `"${command.name}"`;
	const kind = commandKinds[type] ?? `command type ${type}`;
	const id = command.id ? `, id ${command.id}` : "";
	return [
		`  • ${label} (${kind}${id})`,
		...(command.description ? [`      ${command.description}`] : []),
		...formatOptions(command.options),
	];
}

/** The success report: what is now registered, where, and what that means. */
export function formatReport(options: RegisterOptions, commands: CommandSummary[]): string {
	const scope = options.global ? "global commands" : `commands in guild ${options.guildId}`;
	return [
		`✅ Registered ${plural(commands.length, "command")} ${describeTarget(options)} for app ${options.applicationId}:`,
		...(commands.length ? commands.flatMap(formatCommand) : ["  (none)"]),
		`Discord replaced the app's ${scope} with exactly this list; any others were removed.`,
		options.global
			? "Global commands can take up to an hour to show up in Discord."
			: "Guild commands show up in Discord right away.",
	].join("\n");
}

/**
 * Registers `commands` with Discord and reports what was registered and where.
 * Returns true when Discord accepted them.
 */
export async function registerCommands(
	options: RegisterOptions,
	commands = getCommands(),
	registerFn: RegisterFn = register,
): Promise<boolean> {
	console.info(
		`Registering ${plural(commands.length, "command")} ${describeTarget(options)} for app ${options.applicationId}…`,
	);
	// silent: this script prints its own, more detailed report instead of discord-hono's.
	const res = await registerFn(commands, options.applicationId, options.token, options.guildId, {
		silent: true,
	});
	const { parsed, json, text } = await inspectResponse(res);

	if (!res.ok) {
		const status = [res.status, res.statusText].filter(Boolean).join(" ");
		const url = res.url ? `, ${res.url}` : "";
		console.error(`❌ Discord rejected the registration ${describeTarget(options)} (${status}${url}):\n${text}`);
		return false;
	}

	// Discord answers with the stored commands, IDs included; fall back to what was sent.
	const registered: CommandSummary[] = parsed && Array.isArray(json) ? json : JSON.parse(JSON.stringify(commands));
	console.info(formatReport(options, registered));
	return true;
}

/** CLI entry point. Returns the process exit code. */
export async function main(
	argv: string[] = process.argv.slice(2),
	env: ProcessEnv = process.env,
	registerFn: RegisterFn = register,
): Promise<number> {
	try {
		const options = resolveOptions(argv, env);
		return (await registerCommands(options, getCommands(), registerFn)) ? 0 : 1;
	} catch (error) {
		console.error(`❌ ${error instanceof Error ? error.message : String(error)}`);
		return 1;
	}
}

// Runs only when Node executes this file directly. The "CLI" test covers it in a
// child process, which coverage can't see.
/* istanbul ignore if -- @preserve */
if (import.meta.main) {
	process.exitCode = await main();
}
