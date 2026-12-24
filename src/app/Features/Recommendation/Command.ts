import { makeSlashCommand, makeSubCommand } from "discord-hono";

import factory from "#app/init.ts";
import { canManageGuild } from "#app/lib/permissions.ts";

import { renderRecommendationConfig } from "./ConfigPanel.ts";
import { getRecommendationChannel } from "./Store.ts";
import WriteModal from "./WriteModal.ts";

const subs = [
	factory.subCommand(makeSubCommand("write", "Write a recommendation"), async (c) => {
		const guildId = c.interaction.guild_id;
		if (!guildId) {
			return c.flags("EPHEMERAL").res("Run the command in a server channel");
		}

		// Checked before opening the modal, so nobody writes a recommendation that can't be sent.
		const channelId = await getRecommendationChannel(c.env.DATABASE, guildId);
		if (!channelId) {
			return c
				.flags("EPHEMERAL")
				.res("Recommendation channel is not set up. Ask a server admin to set it with `/recommendation config`.");
		}

		return c.resModal(WriteModal.modal.clone());
	}),

	factory.subCommand(makeSubCommand("config", "Configure the Recommendation System"), async (c) => {
		const guildId = c.interaction.guild_id;
		if (!guildId) {
			return c.flags("EPHEMERAL").res("Run the command in a server channel");
		}

		if (!canManageGuild(c.interaction.member?.permissions)) {
			return c.flags("EPHEMERAL").res("You need Manage Server permission to configure Recommendation System");
		}

		const channelId = await getRecommendationChannel(c.env.DATABASE, guildId);

		return c
			.flags("EPHEMERAL", "IS_COMPONENTS_V2")
			.res({ components: [renderRecommendationConfig({ RecommendationChannel: channelId ?? undefined })] });
	}),
];

export default factory.command(
	makeSlashCommand("recommendation", "Entry point for subcommands").options(factory.getSubCommands(subs)),
	factory.subLoader(subs, (c) => c.flags("EPHEMERAL").res(`Unknown subcommand: ${c.sub.string}`))
);
