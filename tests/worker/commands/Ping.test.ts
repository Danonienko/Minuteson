import { InteractionResponseType } from "discord-api-types/v10";
import { testCommandRequestBodyJson } from "discord-hono";
import { describe, expect, it } from "vite-plus/test";
import Commands from "../../../src/app/commands/index.ts";
import Ping from "../../../src/app/commands/Ping.ts";
import { sendInteraction } from "../interactions.ts";

describe("/ping", () => {
	it("is a slash command named ping", () => {
		expect(Ping.command.toJSON()).toMatchObject({ name: "ping", description: "Replies with pong!" });
	});

	it("is in the command registry", () => {
		expect(Commands.Ping).toBe(Ping);
	});

	it("replies with Pong!", async () => {
		const response = await sendInteraction(testCommandRequestBodyJson(Ping.command));

		expect(response.status).toBe(200);
		expect(await response.json()).toEqual({
			type: InteractionResponseType.ChannelMessageWithSource,
			data: { content: "Pong! 🏓" },
		});
	});
});
