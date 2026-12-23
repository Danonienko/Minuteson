import { cloudflareTest } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vite-plus";

export default defineConfig({
	plugins: [cloudflareTest({ config: true })],
	test: {
		deps: {
			optimizer: {
				// discord-api-types is CommonJS, which workerd can't load unless it's pre-bundled.
				ssr: { enabled: true, include: ["discord-api-types/v10"] },
			},
		},
	},
});
