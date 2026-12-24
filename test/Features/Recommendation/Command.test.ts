import { env } from "cloudflare:workers";
import {
	ApplicationCommandOptionType,
	ApplicationCommandType,
	InteractionResponseType,
	InteractionType,
	MessageFlags,
	PermissionFlagsBits,
	SelectMenuDefaultValueType,
} from "discord-api-types/v10";
import { beforeEach, describe, expect, test } from "vite-plus/test";

import { setRecommendationChannel } from "#app/Features/Recommendation/Store.ts";

import { sendInteraction } from "../../helpers/interactions.ts";

const GUILD = "100000000000000001";
const CHANNEL = "200000000000000001";

function runSubcommand(name: string, context: object) {
	return sendInteraction({
		type: InteractionType.ApplicationCommand,
		data: {
			type: ApplicationCommandType.ChatInput,
			name: "recommendation",
			options: [{ type: ApplicationCommandOptionType.Subcommand, name, options: [] }],
		},
		...context,
	});
}

function inGuild(permissions: bigint) {
	return { guild_id: GUILD, member: { permissions: permissions.toString() } };
}

beforeEach(async () => {
	await env.DATABASE.exec("DELETE FROM guild_config");
});

describe("/recommendation config", () => {
	test("shows that no channel is set", async () => {
		const response = await runSubcommand("config", inGuild(PermissionFlagsBits.ManageGuild));
		const body = await response.json();

		expect(body).toMatchObject({
			type: InteractionResponseType.ChannelMessageWithSource,
			data: { flags: MessageFlags.Ephemeral | MessageFlags.IsComponentsV2 },
		});
		expect(JSON.stringify(body)).toContain("Post recommendation to: Not set");
	});

	test("shows the saved channel and preselects it", async () => {
		await setRecommendationChannel(env.DATABASE, GUILD, CHANNEL);

		const response = await runSubcommand("config", inGuild(PermissionFlagsBits.ManageGuild));
		const body = JSON.stringify(await response.json());

		expect(body).toContain(`Post recommendation to: <#${CHANNEL}>`);
		expect(body).toContain(
			`"default_values":${JSON.stringify([{ id: CHANNEL, type: SelectMenuDefaultValueType.Channel }])}`
		);
	});

	test("refuses a member without Manage Server", async () => {
		const response = await runSubcommand("config", inGuild(PermissionFlagsBits.ManageChannels));

		expect(await response.json()).toEqual({
			type: InteractionResponseType.ChannelMessageWithSource,
			data: { flags: MessageFlags.Ephemeral, content: expect.stringContaining("Manage Server") },
		});
	});

	test("refuses to run outside a server", async () => {
		const response = await runSubcommand("config", {});

		expect(await response.json()).toEqual({
			type: InteractionResponseType.ChannelMessageWithSource,
			data: { flags: MessageFlags.Ephemeral, content: expect.stringContaining("server channel") },
		});
	});
});

describe("/recommendation write", () => {
	test("opens the modal when a channel is set", async () => {
		await setRecommendationChannel(env.DATABASE, GUILD, CHANNEL);

		const response = await runSubcommand("write", inGuild(0n));

		expect(await response.json()).toMatchObject({
			type: InteractionResponseType.Modal,
			data: { custom_id: "recommendationModal" },
		});
	});

	test.each([
		["no channel is set", inGuild(0n), "/recommendation config"],
		["it is used outside a server", {}, "server channel"],
	])("doesn't open the modal when %s", async (_name, context, message) => {
		const response = await runSubcommand("write", context);

		expect(await response.json()).toEqual({
			type: InteractionResponseType.ChannelMessageWithSource,
			data: { flags: MessageFlags.Ephemeral, content: expect.stringContaining(message) },
		});
	});
});

test("answers a subcommand that no longer exists", async () => {
	const response = await runSubcommand("removed", inGuild(0n));

	expect(await response.json()).toEqual({
		type: InteractionResponseType.ChannelMessageWithSource,
		data: { flags: MessageFlags.Ephemeral, content: "Unknown subcommand: removed" },
	});
});
