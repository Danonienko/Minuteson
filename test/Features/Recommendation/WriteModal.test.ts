import { env } from "cloudflare:workers";
import { ComponentType, InteractionResponseType, InteractionType, MessageFlags } from "discord-api-types/v10";
import { afterEach, beforeEach, describe, expect, test, vi } from "vite-plus/test";

import { setRecommendationChannel } from "#app/Features/Recommendation/Store.ts";

import { channelMessagesUrl, mockDiscordApi } from "../../helpers/discordApi.ts";
import { sendInteraction } from "../../helpers/interactions.ts";

const GUILD = "100000000000000001";
const CHANNEL = "200000000000000001";
const TEXT = "Try the soup @everyone";

function submitModal(context: object = { guild_id: GUILD }) {
	return sendInteraction({
		type: InteractionType.ModalSubmit,
		data: {
			custom_id: "recommendationModal",
			components: [
				{
					type: ComponentType.Label,
					component: { type: ComponentType.TextInput, custom_id: "recommendationDescription", value: TEXT },
				},
			],
		},
		...context,
	});
}

describe("recommendation modal", () => {
	beforeEach(async () => {
		await env.DATABASE.exec("DELETE FROM guild_config");
	});

	afterEach(() => {
		vi.restoreAllMocks();
	});

	test("posts the text to the saved channel without pinging anyone", async () => {
		await setRecommendationChannel(env.DATABASE, GUILD, CHANNEL);
		const discord = mockDiscordApi();

		const response = await submitModal();

		expect(await response.json()).toEqual({
			type: InteractionResponseType.DeferredChannelMessageWithSource,
			data: { flags: MessageFlags.Ephemeral },
		});
		expect(await discord.followup()).toMatchObject({ content: "Recommendation was sent successfully" });
		expect(discord.requests[0]).toEqual({
			method: "POST",
			url: channelMessagesUrl(CHANNEL),
			body: {
				components: [{ type: ComponentType.TextDisplay, content: TEXT }],
				flags: MessageFlags.IsComponentsV2,
				allowed_mentions: { parse: [] },
			},
		});
	});

	test("posts nothing when no channel is set", async () => {
		const discord = mockDiscordApi();

		await submitModal();

		expect(await discord.followup()).toMatchObject({ content: expect.stringContaining("not set up") });
		expect(discord.requests).toHaveLength(1);
	});

	test("asks to try again when Discord has a server error", async () => {
		await setRecommendationChannel(env.DATABASE, GUILD, CHANNEL);
		const discord = mockDiscordApi(() => new Response("unavailable", { status: 503 }));
		const log = vi.spyOn(console, "error").mockImplementation(() => {});

		await submitModal();

		expect(await discord.followup()).toMatchObject({ content: expect.stringContaining("try again") });
		expect(log).toHaveBeenCalledOnce();
	});

	test.each([403, 404])("points to the config instead of retrying when Discord answers %i", async (status) => {
		await setRecommendationChannel(env.DATABASE, GUILD, CHANNEL);
		const discord = mockDiscordApi(() => new Response("refused", { status }));
		const log = vi.spyOn(console, "error").mockImplementation(() => {});

		await submitModal();

		const followup = await discord.followup();
		expect(followup).toMatchObject({ content: expect.stringContaining(`I can't post in <#${CHANNEL}>`) });
		expect(followup).not.toMatchObject({ content: expect.stringContaining("try again") });
		expect(log).toHaveBeenCalledOnce();
	});

	test("refuses to run outside a server", async () => {
		const discord = mockDiscordApi();

		const response = await submitModal({});

		expect(await response.json()).toEqual({
			type: InteractionResponseType.ChannelMessageWithSource,
			data: { flags: MessageFlags.Ephemeral, content: expect.stringContaining("server channel") },
		});
		expect(discord.requests).toEqual([]);
	});
});
