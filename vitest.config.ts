import { cloudflareTest } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vite-plus";

export default defineConfig({
	test: {
		coverage: {
			// Istanbul, not V8: workerd doesn't support native V8 coverage.
			// Keep this package's version equal to the vitest version Vite+ bundles.
			provider: "istanbul",
			include: ["src/**/*.ts", "script/**/*.ts"],
			reporter: ["text", "html", "lcov"],
			reportsDirectory: "coverage",
		},
		projects: [
			{
				// Worker code: runs inside workerd.
				plugins: [cloudflareTest({ config: true })],
				test: {
					name: "worker",
					include: ["test/worker/**/*.test.ts"],
					deps: {
						optimizer: {
							// discord-api-types is CommonJS with extensionless require()s that workerd
							// can't resolve; pre-bundling lets tests import its runtime enums. List each
							// entry point imported: the package has no root (".") export.
							ssr: { enabled: true, include: ["discord-api-types/v10"] },
						},
					},
				},
			},
			{
				// Node scripts in script/: runs in plain Node.
				test: {
					name: "node",
					include: ["test/node/**/*.test.ts"],
					environment: "node",
				},
			},
		],
	},
});
