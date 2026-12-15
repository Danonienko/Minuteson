import {
	ApplicationCommandOptionType,
	ApplicationCommandType,
	InteractionResponseType,
	InteractionType,
} from "discord-api-types/v10";
import { describe, expect, it } from "vite-plus/test";
import Commands from "#commands";
import Recommendation from "#commands/Recommendation/index.ts";
import { sendInteraction } from "../../interactions.ts";

describe("/recommendation", () => {
	it("is a slash command with the config and write subcommands", () => {
		const json = Recommendation.command.toJSON();

		expect(json).toMatchObject({ name: "recommendation", description: "Manage the Recommendation system" });
		expect(json.options?.map((option) => [option.type, option.name])).toEqual([
			[ApplicationCommandOptionType.Subcommand, "config"],
			[ApplicationCommandOptionType.Subcommand, "write"],
		]);
	});

	it("is in the command registry", () => {
		expect(Commands.Recommendation).toBe(Recommendation);
	});

	it("names a subcommand it doesn't know", async () => {
		// A subcommand Discord still has registered after it was removed from the code.
		const response = await sendInteraction({
			type: InteractionType.ApplicationCommand,
			data: {
				name: "recommendation",
				type: ApplicationCommandType.ChatInput,
				options: [{ type: ApplicationCommandOptionType.Subcommand, name: "removed" }],
			},
		});

		expect(response.status).toBe(200);
		expect(await response.json()).toEqual({
			type: InteractionResponseType.ChannelMessageWithSource,
			data: { content: "Unknown removed" },
		});
	});
});
