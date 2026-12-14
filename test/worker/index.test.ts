import { exports } from "cloudflare:workers";
import { InteractionResponseType, InteractionType } from "discord-api-types/v10";
import { describe, expect, it } from "vite-plus/test";
import {
	callWorker,
	getTestEnv,
	sendInteraction,
	signatureHeaders,
	signedInteractionRequest,
	WORKER_URL,
} from "./interactions.ts";

describe("Worker (deployed config)", () => {
	// Goes through the Worker as configured in cloudflare.config.ts, real bindings included.
	it("answers a GET health check", async () => {
		const response = await exports.default.fetch(WORKER_URL);

		expect(response.status).toBe(200);
		expect(await response.text()).toBe("Operational🔥");
	});

	it("reads the public key from DISCORD_APP_PUBLIC_KEY and rejects unsigned interactions", async () => {
		// Without the discordEnv mapping, discord-hono finds no public key and throws instead of answering 401.
		const response = await exports.default.fetch(WORKER_URL, {
			method: "POST",
			body: JSON.stringify({ type: InteractionType.Ping }),
		});

		expect(response.status).toBe(401);
	});
});

describe("Worker interactions", () => {
	it("answers Discord's PING with a PONG", async () => {
		const response = await sendInteraction({ type: InteractionType.Ping });

		expect(response.status).toBe(200);
		expect(await response.json()).toEqual({ type: InteractionResponseType.Pong });
	});

	it("rejects an interaction whose body was changed after signing", async () => {
		const signed = await signedInteractionRequest({ type: InteractionType.Ping });
		const tampered = new Request(WORKER_URL, {
			method: "POST",
			headers: signed.headers,
			body: JSON.stringify({ type: InteractionType.Ping, extra: true }),
		});

		expect((await callWorker(tampered)).status).toBe(401);
	});

	it("rejects an interaction signed with a different key", async () => {
		const otherKey = (await crypto.subtle.generateKey({ name: "Ed25519" }, false, ["sign", "verify"])) as CryptoKeyPair;
		const body = JSON.stringify({ type: InteractionType.Ping });
		const request = new Request(WORKER_URL, {
			method: "POST",
			headers: await signatureHeaders(body, otherKey.privateKey),
			body,
		});

		expect((await callWorker(request)).status).toBe(401);
	});

	it("rejects an unknown interaction type", async () => {
		const response = await sendInteraction({ type: 99 });

		expect(response.status).toBe(400);
		expect(await response.json()).toEqual({ error: "Unknown Type" });
	});

	it("throws for a command it has no handler for", async () => {
		await expect(
			sendInteraction({ type: InteractionType.ApplicationCommand, data: { name: "no-such-command", type: 1 } }),
		).rejects.toThrow();
	});

	it("answers 404 to methods other than GET and POST", async () => {
		const response = await callWorker(new Request(WORKER_URL, { method: "PUT" }));

		expect(response.status).toBe(404);
	});

	it("throws when DISCORD_APP_PUBLIC_KEY is missing", async () => {
		const workerEnv = { ...(await getTestEnv()), DISCORD_APP_PUBLIC_KEY: "" };
		const request = await signedInteractionRequest({ type: InteractionType.Ping });

		await expect(callWorker(request, workerEnv)).rejects.toThrow(/DISCORD_PUBLIC_KEY/);
	});
});
