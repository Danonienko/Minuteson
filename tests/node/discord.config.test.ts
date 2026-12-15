import { describe, expect, it } from "vite-plus/test";

import { DISCORD_APPS, discordAppFor } from "../../discord.config.ts";

describe("discordAppFor", () => {
	it.each([
		["production", DISCORD_APPS.production],
		["development", DISCORD_APPS.development],
		["test", DISCORD_APPS.development],
		[undefined, DISCORD_APPS.development],
	])("maps mode %s to its Discord app", (mode, app) => {
		expect(discordAppFor(mode)).toBe(app);
	});

	it("rejects unknown modes", () => {
		expect(() => discordAppFor("staging")).toThrow(
			'No Discord App for mode staging. Use "development" or "production".'
		);
	});
});
