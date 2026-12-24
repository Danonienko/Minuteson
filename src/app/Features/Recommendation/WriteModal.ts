import { MessageFlags, TextInputStyle } from "discord-api-types/v10";
import { $channels$_$messages, makeLabel, makeModal, makeTextDisplay, makeTextInput } from "discord-hono";

import factory from "#app/init.ts";

import { getRecommendationChannel } from "./Store.ts";

export default factory.modal(
	makeModal("recommendationModal", "Write a Recommendation", [
		makeLabel(
			"Recommendation",
			makeTextInput("recommendationDescription", undefined, TextInputStyle.Paragraph).required(true)
		),
	]),

	async (c) => {
		const guildId = c.interaction.guild_id;
		if (!guildId) {
			return c.flags("EPHEMERAL").res("Run this command in a server channel");
		}

		return c.flags("EPHEMERAL").resDefer(async (c) => {
			try {
				const channelId = await getRecommendationChannel(c.env.DATABASE, guildId);
				if (!channelId) {
					return await c.followup("Recommendation channel was not set up. The recommendation was not sent.");
				}

				const response = await c.rest("POST", $channels$_$messages, [channelId], {
					components: [makeTextDisplay(c.var.recommendationDescription)],
					flags: MessageFlags.IsComponentsV2,
					allowed_mentions: { parse: [] },
				});
				// The bot lost access to the channel, or the channel was deleted. Trying again won't help.
				if (response.status === 403 || response.status === 404) {
					console.error(`Can't post in the recommendation channel: ${response.status}`, await response.text());

					return await c.followup(
						`I can't post in <#${channelId}>. Ask a server admin to check my permissions there or pick another channel with \`/recommendation config\`.`
					);
				}

				if (!response.ok) {
					throw new Error(`Discord returned
						${response.status}: ${await response.text()}`);
				}

				return await c.followup("Recommendation was sent successfully");
			} catch (error) {
				console.error("Failed to send the recommendation", error);

				return await c.followup("Could not send the recommendation. Please try again.");
			}
		});
	}
);
