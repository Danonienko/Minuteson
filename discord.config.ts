export interface DiscordApp {
	readonly id: string;
	readonly publicKey: string;
}

export interface DiscordConfig {
	readonly apps: Record<string, DiscordApp>;
}

export default {
	apps: {
		development: {
			id: "1582497574072361072",
			publicKey: "d64e03b56d2fa080e37cb9fb4897b5307eb9cebf42109e8f58332b6173cdd45f",
		},

		production: {
			id: "1582018452569333792",
			publicKey: "9ef65650dd4b8e829719744a2b9ee1398d59af49a28e38a35056de84e3c9ac8d",
		},
	},
} as const satisfies DiscordConfig;
