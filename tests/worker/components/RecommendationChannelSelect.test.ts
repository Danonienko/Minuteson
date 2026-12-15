import { env } from "cloudflare:workers";
import {
	ComponentType,
	InteractionResponseType,
	InteractionType,
	MessageFlags,
	PermissionFlagsBits,
	SelectMenuDefaultValueType,
} from "discord-api-types/v10";
import { describe, expect, it } from "vite-plus/test";
import Components from "#components";
import { NO_PERMISSION_MESSAGE, RecommendationChannelSelect } from "#components/RecommendationConfig.ts";
import { sendInteraction } from "../interactions.ts";

/**
 * A pick from the recommendation channel select, as Discord sends it.
 * In a guild, the member has `permissions` (Manage Channels unless given).
 */
const pickInteraction = (
	guildId: string | undefined,
	channelId: string,
	permissions: bigint = PermissionFlagsBits.ManageChannels
) => ({
	type: InteractionType.MessageComponent,
	guild_id: guildId,
	member: guildId ? { permissions: String(permissions) } : undefined,
	data: {
		custom_id: "recommendation_channel",
		component_type: ComponentType.ChannelSelect,
		values: [channelId],
	},
});

const savedChannel = async (guildId: string) =>
	(
		await env.DATABASE.prepare("SELECT recommendation_channel_id FROM guild_config WHERE guild_id = ?")
			.bind(guildId)
			.first<{ recommendation_channel_id: string | null }>()
	)?.recommendation_channel_id;

describe("recommendation channel select", () => {
	it("is in the component registry", () => {
		expect(Components.RecommendationChannelSelect).toBe(RecommendationChannelSelect);
	});

	it("saves the picked channel and updates the message to show it", async () => {
		const response = await sendInteraction(pickInteraction("guild-first-pick", "222"));

		expect(response.status).toBe(200);
		expect(await response.json()).toMatchObject({
			type: InteractionResponseType.UpdateMessage,
			data: {
				flags: MessageFlags.IsComponentsV2,
				components: [
					{
						components: [
							{ content: "# Recommendation System Config" },
							{ content: "Send recommendations to: <#222>" },
							{
								components: [
									{
										custom_id: "recommendation_channel",
										default_values: [{ id: "222", type: SelectMenuDefaultValueType.Channel }],
									},
								],
							},
						],
					},
				],
			},
		});
		expect(await savedChannel("guild-first-pick")).toBe("222");
	});

	it("replaces a previously saved channel", async () => {
		await sendInteraction(pickInteraction("guild-repick", "333"));
		await sendInteraction(pickInteraction("guild-repick", "444"));

		expect(await savedChannel("guild-repick")).toBe("444");
	});

	it("saves nothing for a member without Manage Channels", async () => {
		const response = await sendInteraction(
			pickInteraction("guild-no-permission", "666", PermissionFlagsBits.SendMessages)
		);

		expect(await response.json()).toEqual({
			type: InteractionResponseType.ChannelMessageWithSource,
			data: { flags: MessageFlags.Ephemeral, content: NO_PERMISSION_MESSAGE },
		});
		expect(await savedChannel("guild-no-permission")).toBeUndefined();
	});

	it("saves nothing when the pick has no channel", async () => {
		const pick = pickInteraction("guild-empty-pick", "777");
		const response = await sendInteraction({ ...pick, data: { ...pick.data, values: [] } });

		expect(await response.json()).toEqual({
			type: InteractionResponseType.ChannelMessageWithSource,
			data: { flags: MessageFlags.Ephemeral, content: "Pick a text channel in a server." },
		});
		expect(await savedChannel("guild-empty-pick")).toBeUndefined();
	});

	it("saves nothing when member permissions come without a guild ID", async () => {
		const response = await sendInteraction({
			...pickInteraction(undefined, "888"),
			member: { permissions: String(PermissionFlagsBits.ManageChannels) },
		});

		expect(await response.json()).toEqual({
			type: InteractionResponseType.ChannelMessageWithSource,
			data: { flags: MessageFlags.Ephemeral, content: "Pick a text channel in a server." },
		});
	});

	it("saves nothing outside a guild", async () => {
		const response = await sendInteraction(pickInteraction(undefined, "555"));

		expect(await response.json()).toEqual({
			type: InteractionResponseType.ChannelMessageWithSource,
			data: { flags: MessageFlags.Ephemeral, content: NO_PERMISSION_MESSAGE },
		});
		const { count } = (await env.DATABASE.prepare(
			"SELECT COUNT(*) AS count FROM guild_config WHERE recommendation_channel_id = ?"
		)
			.bind("555")
			.first<{ count: number }>())!;
		expect(count).toBe(0);
	});
});
