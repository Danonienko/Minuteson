import { exports } from "cloudflare:workers";
import { InteractionResponseType, InteractionType } from "discord-api-types/v10";
import { testCommandRequestBodyJson } from "discord-hono";
import { describe, expect, it } from "vite-plus/test";

import Ping from "#app/commands/ping.ts";

import { plainRequest, signedInteraction } from "./helpers/interactions.ts";

describe("worker fetch handler", () => {
	it("answers GET with a health message", async () => {
		const response = await exports.default.fetch(plainRequest("GET"));

		expect(response.status).toBe(200);
		expect(await response.text()).toBe("Operational🔥");
	});

	it("answers other methods with 404", async () => {
		const response = await exports.default.fetch(plainRequest("PUT"));

		expect(response.status).toBe(404);
	});

	it("rejects interactions with an invalid signature", async () => {
		const response = await exports.default.fetch(
			plainRequest("POST", {
				headers: { "x-signature-ed25519": "0".repeat(128), "x-signature-timestamp": "1" },
				body: JSON.stringify({ type: InteractionType.Ping }),
			})
		);

		expect(response.status).toBe(401);
	});

	it("rejects interactions without signature headers", async () => {
		const response = await exports.default.fetch(
			plainRequest("POST", { body: JSON.stringify({ type: InteractionType.Ping }) })
		);

		expect(response.status).toBe(401);
	});

	it("answers Discord's PING with PONG", async () => {
		const response = await exports.default.fetch(await signedInteraction({ type: InteractionType.Ping }));

		expect(response.status).toBe(200);
		expect(await response.json()).toEqual({ type: InteractionResponseType.Pong });
	});

	it("routes the /ping command to its handler", async () => {
		const response = await exports.default.fetch(await signedInteraction(testCommandRequestBodyJson(Ping.command)));

		expect(response.status).toBe(200);
		expect(await response.json()).toMatchObject({
			type: InteractionResponseType.ChannelMessageWithSource,
			data: { content: "Pong! 🏓" },
		});
	});
});
