import { ApplicationCommandType, InteractionResponseType, InteractionType } from "discord-api-types/v10";
import { expect, test } from "vite-plus/test";

import { sendInteraction } from "../helpers/interactions.ts";

test("/ping replies with Pong", async () => {
	const response = await sendInteraction({
		type: InteractionType.ApplicationCommand,
		data: { type: ApplicationCommandType.ChatInput, name: "ping" },
	});

	expect(response.status).toBe(200);
	expect(await response.json()).toEqual({
		type: InteractionResponseType.ChannelMessageWithSource,
		data: { content: "Pong! 🏓" },
	});
});
