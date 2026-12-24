import { exports } from "cloudflare:workers";

import { TEST_PRIVATE_JWK } from "../fixtures/signingKey.ts";

const WORKER_URL = "https://minuteson.test/";

const signingKey = await crypto.subtle.importKey("jwk", TEST_PRIVATE_JWK, { name: "Ed25519" }, false, ["sign"]);

export async function sign(body: string): Promise<Record<string, string>> {
	const timestamp = String(Math.floor(Date.now() / 1000));
	const signature = await crypto.subtle.sign("Ed25519", signingKey, new TextEncoder().encode(timestamp + body));

	return {
		"x-signature-ed25519": Buffer.from(signature).toString("hex"),
		"x-signature-timestamp": timestamp,
	};
}

export function post(body: string, headers: Record<string, string> = {}): Promise<Response> {
	return exports.default.fetch(WORKER_URL, {
		method: "POST",
		headers: { "content-type": "application/json", ...headers },
		body,
	});
}

/** Sends an interaction to the Worker the way Discord does, signed with the test key. */
export async function sendInteraction(interaction: object): Promise<Response> {
	const body = JSON.stringify({ id: "300000000000000001", token: "interaction-token", ...interaction });

	return post(body, await sign(body));
}
