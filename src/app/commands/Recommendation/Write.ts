import { makeSubCommand } from "discord-hono";
import factory from "#app/init.ts";
import Modals from "#modals";

const Write = factory.subCommand(makeSubCommand("write", "Write a recommendation"), (c) =>
	c.resModal(Modals.RecommendationModal.modal)
);

export default Write;
