import { ChannelType, SelectMenuDefaultValueType } from "discord-api-types/v10";
import { makeActionRow, makeChannelSelect, makeContainer, makeTextDisplay } from "discord-hono";

import factory from "#app/init.ts";
import { canManageGuild, canSendMessages } from "#app/lib/permissions.ts";

import { setRecommendationChannel } from "./Store.ts";

export interface RecommendationConfig {
	readonly RecommendationChannel?: string;
}

const channelSelect = makeChannelSelect("recommendationChannel").channel_types([ChannelType.GuildText]);

export function renderRecommendationConfig(config: RecommendationConfig) {
	return makeContainer([
		makeTextDisplay("# Recommendation System Config"),
		makeTextDisplay("### Recommendation Channel"),
		makeTextDisplay(
			`Post recommendation to: ${config.RecommendationChannel ? `<#${config.RecommendationChannel}>` : "Not set"}`
		),
		makeActionRow([
			channelSelect
				.clone()
				.default_values(
					config.RecommendationChannel
						? [{ id: config.RecommendationChannel, type: SelectMenuDefaultValueType.Channel }]
						: []
				),
		]),
	]);
}

export default [
	factory.component(channelSelect, (c) => {
		if (!canManageGuild(c.interaction.member?.permissions)) {
			return c
				.flags("EPHEMERAL")
				.res("You need the Manage Server permission to change configuration of Recommendation System");
		}

		const guildId = c.interaction.guild_id;
		const [channelId] = c.interaction.data.values;
		if (!guildId || !channelId) {
			return c.flags("EPHEMERAL").res("Pick a channel in a server.");
		}

		const appPermissions = c.interaction.data.resolved.channels[channelId].app_permissions;
		if (!canSendMessages(appPermissions)) {
			return c
				.flags("EPHEMERAL")
				.res(`I need a View Channel and Send Messages permissions in <#${channelId}> to send recommendations there`);
		}

		return c
			.flags("EPHEMERAL", "IS_COMPONENTS_V2")
			.update()
			.resDefer(async (c) => {
				try {
					await setRecommendationChannel(c.env.DATABASE, guildId, channelId);
				} catch (error) {
					console.error("Failed to save the recommendation channel", error);
					return await c.followup({ components: [makeTextDisplay("Could not save the channel. Please try again.")] });
				}

				await c.followup({ components: [renderRecommendationConfig({ RecommendationChannel: channelId })] });
			});
	}),
];
