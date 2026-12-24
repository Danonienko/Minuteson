import { cloudflareTest, readD1Migrations } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vite-plus";

import { TEST_PUBLIC_KEY } from "./test/fixtures/signingKey.ts";

export default defineConfig({
	plugins: [
		cloudflareTest({
			config: true,
			miniflare: {
				// Fixed values, so tests can sign requests and never use the real bot token.
				bindings: { DISCORD_APP_PUBLIC_KEY: TEST_PUBLIC_KEY, DISCORD_BOT_TOKEN: "test-token" },
			},
		}),
	],
	test: {
		// test/setup.ts applies these to the test database. They are read here because workerd has no access to the files.
		provide: { migrations: await readD1Migrations("migrations") },
		setupFiles: ["./test/setup.ts"],
		deps: {
			optimizer: {
				// discord-api-types is CommonJS, which workerd can't load unless it's pre-bundled.
				ssr: { enabled: true, include: ["discord-api-types/v10"] },
			},
		},
	},
});
