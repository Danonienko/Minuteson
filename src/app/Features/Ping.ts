import { makeSlashCommand } from "discord-hono";

import factory from "#app/init.ts";

export default factory.command(makeSlashCommand("ping", "Replies with Pong!"), (c) => c.res("Pong! 🏓"));
