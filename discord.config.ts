/**
 * Public (non-secret) Discord App settings.
 *
 * Kept in a plain module so both `cloudflare.config.ts` (Worker bindings) and
 * Node scripts in `scripts/` can import them. Node cannot import
 * `cloudflare.config.ts` itself, because of its `cf-worker` import attribute.
 */
export const DISCORD_APP_ID = "1582018452569333792";
export const DISCORD_APP_PUBLIC_KEY = "9ef65650dd4b8e829719744a2b9ee1398d59af49a28e38a35056de84e3c9ac8d";
export const DISCORD_APP_TEST_GUILD_ID = "514399873710161921";
