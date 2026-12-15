import { cloudflareTest } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vite-plus";

import { TEST_PUBLIC_KEY } from "./tests/worker/fixtures/signing-key.ts";

// Kept separate from vite.config.ts so the tests do not load the @cloudflare/vite-plugin used by dev/build.
export default defineConfig({
	test: {
		coverage: {
			provider: "istanbul", // The Workers runtime does not support V8 coverage.
			include: ["src/**/*.ts", "scripts/**/*.ts", "discord.config.ts"],
			reporter: ["text", "html", "lcov"],
			thresholds: { 100: true },
		},
		projects: [
			{
				test: {
					name: "node",
					include: ["tests/node/**/*.test.ts"],
					environment: "node",
				},
			},
			{
				plugins: [
					cloudflareTest({
						config: true,
						miniflare: {
							// Fixed values so tests never use the real public key or bot token from .env files.
							bindings: {
								DISCORD_APP_PUBLIC_KEY: TEST_PUBLIC_KEY,
								DISCORD_APP_TOKEN: "test-token",
							},
						},
					}),
				],
				test: {
					name: "worker",
					include: ["tests/worker/**/*.test.ts"],
					deps: {
						// discord-api-types ships CommonJS with relative requires the Workers runtime cannot
						// resolve; pre-bundle it with Vite. See the vitest-integration known issues docs.
						optimizer: { ssr: { enabled: true, include: ["discord-api-types/v10"] } },
					},
				},
			},
		],
	},
});
