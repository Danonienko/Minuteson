import {
	ComponentType,
	InteractionResponseType,
	InteractionType,
	MessageFlags,
	TextInputStyle,
} from "discord-api-types/v10";
import { describe, expect, it } from "vite-plus/test";
import Modals from "#modals";
import RecommendationModal from "#modals/RecommendationModal.ts";
import { sendInteraction } from "../interactions.ts";

describe("recommendation modal", () => {
	it("is in the modal registry", () => {
		expect(Modals.RecommendationModal).toBe(RecommendationModal);
	});

	it("asks for the recommendation in a required paragraph input", () => {
		expect(RecommendationModal.modal.toJSON()).toMatchObject({
			custom_id: "recommendation",
			title: "Write a Recommendation",
			components: [
				{
					type: ComponentType.Label,
					label: "Recommendation",
					description: "Write your recommendation",
					component: {
						type: ComponentType.TextInput,
						custom_id: "recommendation",
						style: TextInputStyle.Paragraph,
						required: true,
					},
				},
			],
		});
	});

	it("replies privately to a submission", async () => {
		const response = await sendInteraction({
			type: InteractionType.ModalSubmit,
			data: {
				custom_id: "recommendation",
				components: [
					{
						type: ComponentType.Label,
						component: { type: ComponentType.TextInput, custom_id: "recommendation", value: "Try the pie" },
					},
				],
			},
		});

		expect(response.status).toBe(200);
		expect(await response.json()).toEqual({
			type: InteractionResponseType.ChannelMessageWithSource,
			data: { flags: MessageFlags.Ephemeral, content: "Not implemented" },
		});
	});
});
