import { makeSlashCommand } from "discord-hono";
import factory from "../init.ts";

const Ping = factory.command(makeSlashCommand("ping", "Replies with pong!"), (c) => {
	return c.res("Pong! 🏓");
});

export default Ping;
