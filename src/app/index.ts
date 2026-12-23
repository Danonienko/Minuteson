import Features from "./Features/index.ts";
import factory from "./init.ts";

const Discord = factory
	.discord({
		discordEnv: (env) => ({
			APPLICATION_ID: env?.DISCORD_APP_ID,
			PUBLIC_KEY: env?.DISCORD_APP_PUBLIC_KEY,
			TOKEN: env?.DISCORD_BOT_TOKEN,
		}),
	})
	.loader([...Features]);

export default Discord;
