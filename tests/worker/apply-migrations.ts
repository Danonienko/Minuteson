/**
 * Applies the D1 migrations in migrations/ to the test database before each
 * test file. vitest.config.ts reads them in Node and passes them in as the
 * TEST_MIGRATIONS binding. Already-applied migrations are skipped.
 */
import { applyD1Migrations, type D1Migration } from "cloudflare:test";
import { env } from "cloudflare:workers";

// TEST_MIGRATIONS exists only in tests, so it isn't part of the Worker's Env type.
const { TEST_MIGRATIONS } = env as unknown as { TEST_MIGRATIONS: D1Migration[] };

await applyD1Migrations(env.DATABASE, TEST_MIGRATIONS);
