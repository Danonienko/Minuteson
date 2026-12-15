import Commands from "#commands";
import Components from "#components";
import Modals from "#modals";
import factory from "#app/init.ts";

const Discord = factory
	.discord({
		discordEnv: (env) => ({
			TOKEN: env?.DISCORD_APP_TOKEN,
			PUBLIC_KEY: env?.DISCORD_APP_PUBLIC_KEY,
			APPLICATION_ID: env?.DISCORD_APP_ID,
		}),
	})
	.loader([...Object.values(Commands), ...Object.values(Modals), ...Object.values(Components)]);

export default Discord;
