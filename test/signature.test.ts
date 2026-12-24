import { InteractionResponseType, InteractionType } from "discord-api-types/v10";
import { describe, expect, test } from "vite-plus/test";

import { post, sign } from "./helpers/interactions.ts";

const PING = JSON.stringify({ type: InteractionType.Ping });

describe("signature check", () => {
	test("rejects a request without signature headers", async () => {
		const response = await post(PING);

		expect(response.status).toBe(401);
	});

	test("rejects a body that differs from the signed one", async () => {
		const response = await post(PING, await sign(`${PING} `));

		expect(response.status).toBe(401);
	});

	test("answers Discord's PING with PONG", async () => {
		const response = await post(PING, await sign(PING));

		expect(response.status).toBe(200);
		expect(await response.json()).toEqual({ type: InteractionResponseType.Pong });
	});
});
