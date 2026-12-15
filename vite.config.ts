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
	},
	server: {
		allowedHosts: ["minuteson.danonienko.dev", "minuteson.danonienko.workers.dev"],
	},
});
