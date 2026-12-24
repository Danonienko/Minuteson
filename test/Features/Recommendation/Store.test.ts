import { env } from "cloudflare:workers";
import { beforeEach, describe, expect, test } from "vite-plus/test";

import { getRecommendationChannel, setRecommendationChannel } from "#app/Features/Recommendation/Store.ts";

const GUILD = "100000000000000001";
const OTHER_GUILD = "100000000000000002";
const CHANNEL = "200000000000000001";
const OTHER_CHANNEL = "200000000000000002";

describe("recommendation channel store", () => {
	beforeEach(async () => {
		await env.DATABASE.exec("DELETE FROM guild_config");
	});

	test("returns null for a guild with no config", async () => {
		expect(await getRecommendationChannel(env.DATABASE, GUILD)).toBeNull();
	});

	test("reads back a saved channel", async () => {
		await setRecommendationChannel(env.DATABASE, GUILD, CHANNEL);

		expect(await getRecommendationChannel(env.DATABASE, GUILD)).toBe(CHANNEL);
	});

	test("replaces the channel when saved again", async () => {
		await setRecommendationChannel(env.DATABASE, GUILD, CHANNEL);
		await setRecommendationChannel(env.DATABASE, GUILD, OTHER_CHANNEL);

		expect(await getRecommendationChannel(env.DATABASE, GUILD)).toBe(OTHER_CHANNEL);
	});

	test("keeps guilds separate", async () => {
		await setRecommendationChannel(env.DATABASE, GUILD, CHANNEL);
		await setRecommendationChannel(env.DATABASE, OTHER_GUILD, OTHER_CHANNEL);

		expect(await getRecommendationChannel(env.DATABASE, GUILD)).toBe(CHANNEL);
		expect(await getRecommendationChannel(env.DATABASE, OTHER_GUILD)).toBe(OTHER_CHANNEL);
	});
});
