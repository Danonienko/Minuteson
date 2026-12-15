import factory from "#app/init.ts";
import { makeSlashCommand } from "discord-hono";

const Ping = factory.command(makeSlashCommand("ping", "Replies with pong!"), (c) => {
	return c.res("Pong! 🏓");
});

export default Ping;
