import { cloudflare } from "@cloudflare/vite-plugin";
import { defineConfig } from "vite-plus";

export default defineConfig({
	plugins: [cloudflare()],
	fmt: { useTabs: true, printWidth: 120, singleQuote: false, semi: true, trailingComma: "es5" },
	lint: {
		options: { typeAware: true, typeCheck: true },
		rules: {
			// One Discord API version everywhere: v10, which discord-hono targets. Subpaths
			// such as discord-api-types/rest/v10 are blocked too: v10 re-exports them, and the
			// worker tests' dependency optimizer (vitest.config.ts) only bundles /v10.
			"no-restricted-imports": [
				"error",
				{
					patterns: [
						{
							group: ["discord-api-types", "discord-api-types/**", "!discord-api-types/v10"],
							message: 'Import Discord API types from "discord-api-types/v10" only.',
						},
					],
				},
			],
		},
	},
	server: {
		allowedHosts: ["minuteson.danonienko.dev", "minuteson.danonienko.workers.dev"],
	},
});
