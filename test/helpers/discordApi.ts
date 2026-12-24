import { env } from "cloudflare:workers";
import { RouteBases, Routes } from "discord-api-types/v10";
import { vi } from "vite-plus/test";

interface DiscordRequest {
	readonly method: string;
	readonly url: string;
	readonly body: unknown;
}

const followupUrl = RouteBases.api + Routes.webhookMessage(env.DISCORD_APP_ID, "interaction-token");

export function channelMessagesUrl(channelId: string): string {
	return RouteBases.api + Routes.channelMessages(channelId);
}

/**
 * Replaces the global fetch, so nothing reaches Discord, and records the requests the Worker makes.
 * Follow-ups always succeed; `respond` answers everything else. Undo it with `vi.restoreAllMocks()`.
 */
export function mockDiscordApi(respond: () => Response = () => Response.json({})) {
	const requests: Array<DiscordRequest> = [];

	vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
		const request = new Request(input, init);
		requests.push({ method: request.method, url: request.url, body: await request.json() });

		return request.url === followupUrl ? Response.json({}) : respond();
	});

	return {
		requests,

		/** Waits for the edit that ends a deferred response, and returns its body. */
		followup: () =>
			vi.waitFor(() => {
				const request = requests.find(({ method, url }) => method === "PATCH" && url === followupUrl);
				if (!request) {
					throw new Error("The Worker has not sent a follow-up");
				}

				return request.body;
			}),
	};
}
