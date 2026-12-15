import { makeLabel, makeModal, makeTextInput } from "discord-hono";
import { TextInputStyle } from "discord-api-types/v10";
import factory from "#app/init.ts";

const RecommendationModal = factory.modal(
	makeModal("recommendation", "Write a Recommendation", [
		makeLabel(
			"Recommendation",
			makeTextInput("recommendation", undefined, TextInputStyle.Paragraph)
				.placeholder("Free key lime pie on Wednesdays!")
				.required(true)
		).description("Write your recommendation"),
	]),
	(c) => c.flags("EPHEMERAL").res("Not implemented")
);

export default RecommendationModal;
