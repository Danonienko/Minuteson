import { ChannelType, SelectMenuDefaultValueType } from "discord-api-types/v10";
import { makeActionRow, makeChannelSelect, makeContainer, makeTextDisplay } from "discord-hono";
import { canManageChannels } from "#app/permissions.ts";
import factory from "#app/init.ts";

/** The reply to a member without Manage Channels, from the command or the select. */
export const NO_PERMISSION_MESSAGE = "You need the Manage Channels permission to configure recommendations.";

const channelSelect = makeChannelSelect("recommendation_channel")
	.channel_types([ChannelType.GuildText])
	.placeholder("Pick a channel");

/**
 * The `/recommendation config` message, showing `channelId` as the channel
 * recommendations are sent to. Both the command and the select render it.
 */
export function configMessage(channelId: string | null) {
	// Builders change in place: clone the shared one before setting this message's default.
	const select = channelSelect.clone();
	if (channelId) select.default_values([{ id: channelId, type: SelectMenuDefaultValueType.Channel }]);

	return {
		components: [
			makeContainer([
				makeTextDisplay("# Recommendation System Config"),
				makeTextDisplay(`Send recommendations to: ${channelId ? `<#${channelId}>` : "Not set"}`),
				makeActionRow([select]),
			]),
		],
	};
}

/** Saves the picked channel as the guild's recommendation channel, then re-renders the config message. */
export const RecommendationChannelSelect = factory.component(channelSelect, async (c) => {
	// Checked here too, not just in the command: the select is what saves, and the
	// member may have lost the permission since the config message was sent.
	if (!canManageChannels(c.interaction.member?.permissions)) return c.flags("EPHEMERAL").res(NO_PERMISSION_MESSAGE);

	const guildId = c.interaction.guild_id;
	const channelId = c.ref.values?.[0];

	if (!guildId || !channelId) return c.flags("EPHEMERAL").res("Pick a text channel in a server.");

	await c.env.DATABASE.prepare(
		`INSERT INTO guild_config (guild_id, recommendation_channel_id) VALUES (?, ?)
		 ON CONFLICT(guild_id) DO UPDATE SET recommendation_channel_id = excluded.recommendation_channel_id`
	)
		.bind(guildId, channelId)
		.run();

	return c.update().flags("IS_COMPONENTS_V2").res(configMessage(channelId));
});
