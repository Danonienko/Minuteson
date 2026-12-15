export interface DiscordApp {
	readonly id: string;
	readonly publicKey: string;
}

export const DISCORD_APPS = {
	development: {
		id: "1582497574072361072",
		publicKey: "d64e03b56d2fa080e37cb9fb4897b5307eb9cebf42109e8f58332b6173cdd45f",
	},

	production: {
		id: "1582018452569333792",
		publicKey: "9ef65650dd4b8e829719744a2b9ee1398d59af49a28e38a35056de84e3c9ac8d",
	},
} as const satisfies Record<string, DiscordApp>;

export type DiscordAppMode = keyof typeof DISCORD_APPS;

export const DISCORD_APP_TEST_SERVER = "514399873710161921";

export function discordAppFor(mode: string | undefined): DiscordApp {
	switch (mode) {
		case "production":
			return DISCORD_APPS.production;
		case "development":
			return DISCORD_APPS.development;
		// Vitest evaluates cloudflare.config.ts with mode "test".
		case "test":
			return DISCORD_APPS.development;
		case undefined:
			return DISCORD_APPS.development;

		default:
			throw new Error(`No Discord App for mode ${mode}. Use "development" or "production".`);
	}
}
