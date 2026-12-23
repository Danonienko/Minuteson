import assert from "node:assert";
import { parseArgs } from "node:util";

import { register } from "discord-hono";

import Features from "#app/Features/index.ts";
import factory from "#app/init.ts";

import discordConfig from "../discord.config.ts";
import type { DiscordApp } from "../discord.config.ts";

type AppName = keyof typeof discordConfig.apps;

interface ParsedEnv {
	readonly token: string;
	readonly mode: string;
}

const TOKEN_VARIABLE = "DISCORD_BOT_TOKEN";
const MODE_VARIABLE = "MODE";

function parseCliArgs() {
	const { values } = parseArgs({
		strict: true,
		options: {
			guild: { type: "string" },
		},
	});

	return values;
}

function parseEnv(): ParsedEnv {
	const token = process.env[TOKEN_VARIABLE];
	const mode = process.env[MODE_VARIABLE];

	assert(token, `Variable ${TOKEN_VARIABLE} is empty or missing in env`);
	assert(mode, `Variable ${MODE_VARIABLE} is empty or missing in env`);

	return {
		token,
		mode,
	};
}

function isAppName(mode: string): mode is AppName {
	return Object.hasOwn(discordConfig.apps, mode);
}

function getApp(mode: string): DiscordApp {
	assert(isAppName(mode), `Unknown ${MODE_VARIABLE} "${mode}". Expected ${Object.keys(discordConfig.apps).join(", ")}`);

	const app = discordConfig.apps[mode];
	assert(app.id, `App ID for ${mode} is empty in discord.config.ts`);

	return app;
}

export default async function registerCommands(): Promise<number> {
	const args = parseCliArgs();
	const env = parseEnv();
	const app = getApp(env.mode);

	if (!args.guild) {
		console.error("--guild is not supplied. Registering commands globally is not allowed");
		return 1;
	}

	const response = await register(factory.getCommands([...Features]), app.id, env.token, args.guild, {
		silent: false,
	});
	const body = await response.text();

	if (!response.ok) {
		console.error(body);
		return 1;
	}

	console.log(JSON.parse(body));
	return 0;
}

if (import.meta.main) {
	process.exitCode = await registerCommands();
}
