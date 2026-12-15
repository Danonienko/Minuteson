import { env } from "cloudflare:workers";
import {
	ApplicationCommandOptionType,
	ApplicationCommandType,
	ChannelType,
	ComponentType,
	InteractionResponseType,
	InteractionType,
	MessageFlags,
	PermissionFlagsBits,
	SelectMenuDefaultValueType,
} from "discord-api-types/v10";
import { describe, expect, it } from "vite-plus/test";
import Config from "#commands/Recommendation/Config.ts";
import { NO_PERMISSION_MESSAGE } from "#components/RecommendationConfig.ts";
import { sendInteraction } from "../../interactions.ts";

/**
 * `/recommendation config`, built by hand: discord-hono's test helper doesn't support subcommands or guilds.
 * In a guild, the member has `permissions` (Manage Channels unless given).
 */
const configInteraction = (guildId?: string, permissions: bigint = PermissionFlagsBits.ManageChannels) => ({
	type: InteractionType.ApplicationCommand,
	guild_id: guildId,
	member: guildId ? { permissions: String(permissions) } : undefined,
	data: {
		name: "recommendation",
		type: ApplicationCommandType.ChatInput,
		options: [{ type: ApplicationCommandOptionType.Subcommand, name: "config" }],
	},
});

describe("/recommendation config", () => {
	it("is a subcommand named config", () => {
		expect(Config.subCommand.toJSON()).toMatchObject({
			type: ApplicationCommandOptionType.Subcommand,
			name: "config",
		});
	});

	it("shows Not set and no default when the guild has no config", async () => {
		const response = await sendInteraction(configInteraction("guild-without-config"));

		expect(response.status).toBe(200);
		expect(await response.json()).toMatchObject({
			type: InteractionResponseType.ChannelMessageWithSource,
			data: {
				flags: MessageFlags.Ephemeral | MessageFlags.IsComponentsV2,
				components: [
					{
						type: ComponentType.Container,
						components: [
							{ type: ComponentType.TextDisplay, content: "# Recommendation System Config" },
							{ type: ComponentType.TextDisplay, content: "Send recommendations to: Not set" },
							{
								type: ComponentType.ActionRow,
								components: [
									{
										type: ComponentType.ChannelSelect,
										custom_id: "recommendation_channel",
										channel_types: [ChannelType.GuildText],
									},
								],
							},
						],
					},
				],
			},
		});
	});

	it("shows the saved channel and preselects it", async () => {
		await env.DATABASE.prepare("INSERT INTO guild_config (guild_id, recommendation_channel_id) VALUES (?, ?)")
			.bind("guild-with-config", "111")
			.run();

		const response = await sendInteraction(configInteraction("guild-with-config"));
		const body = (await response.json()) as {
			data: { components: [{ components: [unknown, { content: string }, { components: [object] }] }] };
		};
		const [, target, row] = body.data.components[0].components;

		expect(target.content).toBe("Send recommendations to: <#111>");
		expect(row.components[0]).toMatchObject({
			default_values: [{ id: "111", type: SelectMenuDefaultValueType.Channel }],
		});
	});

	it("refuses a member without Manage Channels", async () => {
		const response = await sendInteraction(configInteraction("guild-no-permission", PermissionFlagsBits.SendMessages));

		expect(await response.json()).toEqual({
			type: InteractionResponseType.ChannelMessageWithSource,
			data: { flags: MessageFlags.Ephemeral, content: NO_PERMISSION_MESSAGE },
		});
	});

	it("lets an Administrator in without Manage Channels", async () => {
		const response = await sendInteraction(configInteraction("guild-admin", PermissionFlagsBits.Administrator));
		const body = (await response.json()) as { data: { flags: number } };

		expect(body.data.flags).toBe(MessageFlags.Ephemeral | MessageFlags.IsComponentsV2);
	});

	it("shows Not set when member permissions come without a guild ID", async () => {
		const response = await sendInteraction({
			...configInteraction(),
			member: { permissions: String(PermissionFlagsBits.ManageChannels) },
		});
		const body = (await response.json()) as { data: { components: [{ components: [unknown, { content: string }] }] } };

		expect(body.data.components[0].components[1].content).toBe("Send recommendations to: Not set");
	});

	it("refuses outside a guild, where there are no member permissions", async () => {
		const response = await sendInteraction(configInteraction());

		expect(await response.json()).toEqual({
			type: InteractionResponseType.ChannelMessageWithSource,
			data: { flags: MessageFlags.Ephemeral, content: NO_PERMISSION_MESSAGE },
		});
	});
});
