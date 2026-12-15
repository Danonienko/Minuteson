/**
 * Helpers for sending Discord interactions to the Worker in tests.
 *
 * Discord signs every interaction with its private Ed25519 key, and the Worker
 * checks the signature against DISCORD_APP_PUBLIC_KEY. Tests can't sign with
 * Discord's key, so they generate their own key pair and hand the Worker an env
 * whose DISCORD_APP_PUBLIC_KEY is the test public key.
 */
import { createExecutionContext, waitOnExecutionContext } from "cloudflare:test";
import { env } from "cloudflare:workers";
import Worker from "../../src/index.ts";

/** Any URL works: Discord posts interactions to the Worker's root. */
export const WORKER_URL = "https://minuteson.test/";

const toHex = (bytes: ArrayBuffer) =>
	Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, "0")).join("");

interface TestKeys {
	privateKey: CryptoKey;
	/** Hex-encoded raw public key, the format of DISCORD_APP_PUBLIC_KEY. */
	publicKey: string;
}

let testKeys: Promise<TestKeys> | undefined;

/** A fresh Ed25519 key pair, generated once per test file. */
export function getTestKeys(): Promise<TestKeys> {
	testKeys ??= (async () => {
		const pair = (await crypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"])) as CryptoKeyPair;
		const raw = (await crypto.subtle.exportKey("raw", pair.publicKey)) as ArrayBuffer;
		return { privateKey: pair.privateKey, publicKey: toHex(raw) };
	})();
	return testKeys;
}

/**
 * The Worker's env with any DISCORD_APP_PUBLIC_KEY. `Env` types it as the literal
 * key from discord.config.ts, which tests replace.
 */
export type TestEnv = Omit<Env, "DISCORD_APP_PUBLIC_KEY"> & { DISCORD_APP_PUBLIC_KEY: string };

/** The Worker's env, with DISCORD_APP_PUBLIC_KEY replaced by the test public key. */
export async function getTestEnv(): Promise<TestEnv> {
	const { publicKey } = await getTestKeys();
	return { ...env, DISCORD_APP_PUBLIC_KEY: publicKey };
}

/** The headers Discord sends with an interaction: an Ed25519 signature of `timestamp + body`. */
export async function signatureHeaders(body: string, privateKey?: CryptoKey): Promise<Record<string, string>> {
	const key = privateKey ?? (await getTestKeys()).privateKey;
	const timestamp = String(Math.floor(Date.now() / 1000));
	const signature = await crypto.subtle.sign({ name: "Ed25519" }, key, new TextEncoder().encode(timestamp + body));
	return {
		"content-type": "application/json",
		"x-signature-ed25519": toHex(signature),
		"x-signature-timestamp": timestamp,
	};
}

/** A POST of `interaction` to the Worker, signed with the test key. */
export async function signedInteractionRequest(interaction: unknown): Promise<Request> {
	const body = JSON.stringify(interaction);
	return new Request(WORKER_URL, { method: "POST", headers: await signatureHeaders(body), body });
}

/** Calls the Worker's fetch handler directly and waits for any `waitUntil` work. */
export async function callWorker(request: Request, workerEnv?: TestEnv): Promise<Response> {
	const ctx = createExecutionContext();
	const response = await Worker.fetch!(
		request as Request<unknown, IncomingRequestCfProperties>,
		(workerEnv ?? (await getTestEnv())) as Env,
		ctx,
	);
	await waitOnExecutionContext(ctx);
	return response;
}

/** Signs `interaction` with the test key and sends it to the Worker, as Discord would. */
export async function sendInteraction(interaction: unknown): Promise<Response> {
	return callWorker(await signedInteractionRequest(interaction));
}
