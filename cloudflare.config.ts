import { bindings, defineConfig } from "cf/config";

import discordConfig from "./discord.config.ts";
import type { DiscordApp } from "./discord.config.ts";
import * as entrypoint from "./src/index.ts" with { type: "cf-worker" };

export default defineConfig((context) => {
	let app: DiscordApp;

	switch (context.mode) {
		case "development":
			app = discordConfig.apps.development;
			break;

		case "production":
			app = discordConfig.apps.production;
			break;

		default:
			app = discordConfig.apps.development;
			break;
	}

	return {
		worker: {
			name: "minuteson",
			compatibilityDate: "2026-12-17",
			entrypoint,
			observability: {
				enabled: true,
				logs: { enabled: true },
				traces: { enabled: true, headSamplingRate: 0.05 },
				issues: { enabled: true },
			},
			env: {
				DISCORD_BOT_TOKEN: bindings.secret(),
				DISCORD_APP_ID: bindings.text(app.id),
				DISCORD_APP_PUBLIC_KEY: bindings.text(app.publicKey),
				DATABASE: bindings.d1({ name: "minuteson", id: "52ea343e-2ffd-4a77-a1d9-9c9741eefa82" }),
			},
		},
	};
});
