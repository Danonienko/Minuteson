import { bindings, defineConfig } from "cf/config";
import { DISCORD_APP_ID, DISCORD_APP_PUBLIC_KEY, DISCORD_APP_TEST_GUILD_ID } from "./discord.config.ts";
import * as entrypoint from "./src/index.ts" with { type: "cf-worker" };

export default defineConfig({
	worker: {
		name: "minuteson",
		compatibilityDate: "2026-12-08",
		entrypoint,
		env: {
			DISCORD_APP_TOKEN: bindings.secret(),
			DISCORD_APP_ID: bindings.text(DISCORD_APP_ID),
			DISCORD_APP_PUBLIC_KEY: bindings.text(DISCORD_APP_PUBLIC_KEY),
			DISCORD_APP_TEST_GUILD_ID: bindings.text(DISCORD_APP_TEST_GUILD_ID),
			DATABASE: bindings.d1({ name: "minuteson", id: "a27716ad-388e-47d1-b341-3d7661fe9c4e" }),
		},
	},
});
