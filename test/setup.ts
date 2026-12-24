import { applyD1Migrations } from "cloudflare:test";
import type { D1Migration } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { inject } from "vite-plus/test";

declare module "vitest" {
	interface ProvidedContext {
		migrations: Array<D1Migration>;
	}
}

await applyD1Migrations(env.DATABASE, inject("migrations"));
