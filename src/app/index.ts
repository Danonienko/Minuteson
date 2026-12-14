import Commands from "./commands/index.ts";
import factory from "./init.ts";

const Discord = factory
	.discord({
		discordEnv: (env) => ({
			TOKEN: env?.DISCORD_APP_TOKEN,
			PUBLIC_KEY: env?.DISCORD_APP_PUBLIC_KEY,
			APPLICATION_ID: env?.DISCORD_APP_ID,
		}),
	})
	.loader(Object.values(Commands));

export default Discord;
