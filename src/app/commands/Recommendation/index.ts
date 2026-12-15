import { makeSlashCommand } from "discord-hono";
import Config from "./Config.ts";
import Write from "./Write.ts";
import factory from "#app/init.ts";

const subs = [Config, Write];

const Recommendation = factory.command(
	makeSlashCommand("recommendation", "Manage the Recommendation system").options(factory.getSubCommands(subs)),
	factory.subLoader(subs, (c) => c.res(`Unknown ${c.sub.string}`))
);

export default Recommendation;
