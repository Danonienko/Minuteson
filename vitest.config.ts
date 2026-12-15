import { join } from "node:path";
import { cloudflareTest, readD1Migrations } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vite-plus";

export default defineConfig({
	test: {
		coverage: {
			// Istanbul, not V8: workerd doesn't support native V8 coverage.
			// Keep this package's version equal to the vitest version Vite+ bundles.
			provider: "istanbul",
			include: ["src/**/*.ts", "scripts/**/*.ts"],
			reporter: ["text", "html", "lcov"],
			reportsDirectory: "coverage",
		},
		projects: [
			{
				// Worker code: runs inside workerd.
				plugins: [
					cloudflareTest(async () => ({
						config: true,
						// Migrations are read here, in Node, and applied inside workerd by the setup file.
						miniflare: {
							bindings: { TEST_MIGRATIONS: await readD1Migrations(join(import.meta.dirname, "migrations")) },
						},
					})),
				],
				test: {
					name: "worker",
					include: ["tests/worker/**/*.test.ts"],
					setupFiles: ["./tests/worker/apply-migrations.ts"],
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
				// Node scripts in scripts/: runs in plain Node.
				test: {
					name: "node",
					include: ["tests/node/**/*.test.ts"],
					environment: "node",
				},
			},
		],
	},
});
