import { configMessage, NO_PERMISSION_MESSAGE } from "#components/RecommendationConfig.ts";
import { makeSubCommand } from "discord-hono";
import { canManageChannels } from "#app/permissions.ts";
import factory from "#app/init.ts";

type GuildConfig = { recommendation_channel_id: string | null };

const Config = factory.subCommand(makeSubCommand("config", "Configure the Recommendation System"), async (c) => {
	if (!canManageChannels(c.interaction.member?.permissions)) return c.flags("EPHEMERAL").res(NO_PERMISSION_MESSAGE);

	const guildId = c.interaction.guild_id;

	const config = guildId
		? await c.env.DATABASE.prepare("SELECT recommendation_channel_id FROM guild_config WHERE guild_id = ?")
				.bind(guildId)
				.first<GuildConfig>()
		: null;

	// Pass every flag in one call: each flags() call replaces the previous one.
	return c.flags("EPHEMERAL", "IS_COMPONENTS_V2").res(configMessage(config?.recommendation_channel_id ?? null));
});

export default Config;
