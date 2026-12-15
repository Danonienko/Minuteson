import { TEST_PRIVATE_JWK } from "../fixtures/signing-key.ts";

const WORKER_URL = "https://minuteson.test/";

const signingKey = crypto.subtle.importKey("jwk", TEST_PRIVATE_JWK, { name: "Ed25519" }, false, ["sign"]);

function toHex(bytes: ArrayBuffer): string {
	return Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** Builds a POST request the way Discord sends it, signed with the test key the worker is configured with. */
export async function signedInteraction(interaction: unknown): Promise<Request> {
	const body = JSON.stringify(interaction);
	const timestamp = String(Math.floor(Date.now() / 1000));
	const signature = await crypto.subtle.sign(
		{ name: "Ed25519" },
		await signingKey,
		new TextEncoder().encode(timestamp + body)
	);

	return new Request(WORKER_URL, {
		method: "POST",
		headers: {
			"content-type": "application/json",
			"x-signature-ed25519": toHex(signature),
			"x-signature-timestamp": timestamp,
		},
		body,
	});
}

export function plainRequest(method: string, init?: RequestInit): Request {
	return new Request(WORKER_URL, { ...init, method });
}
