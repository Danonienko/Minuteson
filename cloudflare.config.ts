import { bindings, defineConfig } from "cf/config";

import { discordAppFor } from "./discord.config.ts";
import * as entrypoint from "./src/index.ts" with { type: "cf-worker" };

export default defineConfig((ctx) => {
	const discordApp = discordAppFor(ctx.mode);

	return {
		worker: {
			name: "minuteson",
			compatibilityDate: "2026-12-08",
			entrypoint,
			env: {
				DISCORD_APP_ID: bindings.text(discordApp.id),
				DISCORD_APP_PUBLIC_KEY: bindings.text(discordApp.publicKey),
				DISCORD_APP_TOKEN: bindings.secret(),
				DATABASE: bindings.d1({ name: "minuteson", id: "a27716ad-388e-47d1-b341-3d7661fe9c4e" }),
			},
			observability: {
				logs: { enabled: true },
				issues: { enabled: true },
				traces: { enabled: true },
			},
		},
	};
});
