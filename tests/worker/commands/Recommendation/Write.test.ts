import {
	ApplicationCommandOptionType,
	ApplicationCommandType,
	InteractionResponseType,
	InteractionType,
} from "discord-api-types/v10";
import { describe, expect, it } from "vite-plus/test";
import Write from "#commands/Recommendation/Write.ts";
import Modals from "#modals";
import { sendInteraction } from "../../interactions.ts";

/** `/recommendation write`, built by hand: discord-hono's test helper doesn't support subcommands. */
const writeInteraction = {
	type: InteractionType.ApplicationCommand,
	data: {
		name: "recommendation",
		type: ApplicationCommandType.ChatInput,
		options: [{ type: ApplicationCommandOptionType.Subcommand, name: "write" }],
	},
};

describe("/recommendation write", () => {
	it("is a subcommand named write", () => {
		expect(Write.subCommand.toJSON()).toMatchObject({
			type: ApplicationCommandOptionType.Subcommand,
			name: "write",
			description: "Write a recommendation",
		});
	});

	it("opens the recommendation modal", async () => {
		const response = await sendInteraction(writeInteraction);

		expect(response.status).toBe(200);
		expect(await response.json()).toEqual({
			type: InteractionResponseType.Modal,
			data: JSON.parse(JSON.stringify(Modals.RecommendationModal.modal)),
		});
	});
});
