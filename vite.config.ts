import { cloudflare } from "@cloudflare/vite-plugin";
import { defineConfig } from "vite-plus";

export default defineConfig({
	plugins: [cloudflare()],
	fmt: {
		useTabs: true,
		semi: true,
		singleQuote: false,
		printWidth: 120,
		trailingComma: "es5",
		sortImports: true,
	},
	lint: {
		options: { typeAware: true, typeCheck: true },
		ignorePatterns: ["coverage/**", ".cloudflare/**"],
		rules: {
			"no-restricted-imports": [
				"error",
				{
					paths: [
						{
							name: "discord-api-types",
							message: 'Import Discord API types from "discord-api-types/v10".',
						},
					],
					patterns: [
						{
							group: ["discord-api-types/**", "!discord-api-types/v10"],
							message: 'Import Discord API types from "discord-api-types/v10".',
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
