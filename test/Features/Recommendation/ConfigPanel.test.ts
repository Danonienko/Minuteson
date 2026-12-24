import { env } from "cloudflare:workers";
import {
	ChannelType,
	ComponentType,
	InteractionResponseType,
	InteractionType,
	MessageFlags,
	PermissionFlagsBits,
} from "discord-api-types/v10";
import { afterEach, beforeEach, describe, expect, test, vi } from "vite-plus/test";

import { getRecommendationChannel, setRecommendationChannel } from "#app/Features/Recommendation/Store.ts";

import { mockDiscordApi } from "../../helpers/discordApi.ts";
import { sendInteraction } from "../../helpers/interactions.ts";

const GUILD = "100000000000000001";
const OLD_CHANNEL = "200000000000000001";
const NEW_CHANNEL = "200000000000000002";

const { ManageChannels, ManageGuild, SendMessages, ViewChannel } = PermissionFlagsBits;

interface SelectOptions {
	readonly member?: bigint;
	readonly app?: bigint;
	readonly inGuild?: boolean;
}

function selectNewChannel(options: SelectOptions = {}) {
	const { member = ManageGuild, app = ViewChannel | SendMessages, inGuild = true } = options;

	return sendInteraction({
		type: InteractionType.MessageComponent,
		...(inGuild && { guild_id: GUILD, member: { permissions: member.toString() } }),
		data: {
			component_type: ComponentType.ChannelSelect,
			custom_id: "recommendationChannel",
			values: [NEW_CHANNEL],
			resolved: {
				channels: {
					[NEW_CHANNEL]: { id: NEW_CHANNEL, type: ChannelType.GuildText, app_permissions: app.toString() },
				},
			},
		},
	});
}

describe("recommendation channel select", () => {
	beforeEach(async () => {
		await env.DATABASE.exec("DELETE FROM guild_config");
		await setRecommendationChannel(env.DATABASE, GUILD, OLD_CHANNEL);
	});

	afterEach(() => {
		vi.restoreAllMocks();
	});

	test("saves the channel and refreshes the panel", async () => {
		const discord = mockDiscordApi();

		const response = await selectNewChannel();

		expect(await response.json()).toEqual({ type: InteractionResponseType.DeferredMessageUpdate });
		expect(JSON.stringify(await discord.followup())).toContain(`Post recommendation to: <#${NEW_CHANNEL}>`);
		expect(await getRecommendationChannel(env.DATABASE, GUILD)).toBe(NEW_CHANNEL);
	});

	test.each([
		["the member lacks Manage Server", { member: ManageChannels }, "Manage Server"],
		["the bot can't view the channel", { app: SendMessages }, "View Channel"],
		["the bot can't send messages in the channel", { app: ViewChannel }, "Send Messages"],
		["it is used outside a server", { inGuild: false }, "in a server"],
	])("changes nothing when %s", async (_name, options, message) => {
		const discord = mockDiscordApi();

		const response = await selectNewChannel(options);

		expect(await response.json()).toEqual({
			type: InteractionResponseType.ChannelMessageWithSource,
			data: { flags: MessageFlags.Ephemeral, content: expect.stringContaining(message) },
		});
		expect(discord.requests).toEqual([]);
		expect(await getRecommendationChannel(env.DATABASE, GUILD)).toBe(OLD_CHANNEL);
	});

	test("says so when saving fails", async () => {
		const discord = mockDiscordApi();
		const log = vi.spyOn(console, "error").mockImplementation(() => {});
		await env.DATABASE.exec("ALTER TABLE guild_config RENAME TO guild_config_hidden");

		try {
			await selectNewChannel();

			expect(JSON.stringify(await discord.followup())).toContain("Could not save the channel");
			expect(log).toHaveBeenCalledOnce();
		} finally {
			await env.DATABASE.exec("ALTER TABLE guild_config_hidden RENAME TO guild_config");
		}
	});
});
