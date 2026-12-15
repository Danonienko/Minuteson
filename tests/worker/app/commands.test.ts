import { describe, expect, it } from "vite-plus/test";

import Commands from "#app/commands/index.ts";
import factory from "#app/init.ts";

describe("command registry", () => {
	const commands = factory.getCommands(Object.values(Commands)).map((command) => JSON.parse(JSON.stringify(command)));

	it("exposes the /ping command", () => {
		expect(commands).toContainEqual({ name: "ping", description: "Replies with Pong!" });
	});

	it("has no duplicate command names", () => {
		const names = commands.map((command) => command.name);

		expect(new Set(names).size).toBe(names.length);
	});
});
