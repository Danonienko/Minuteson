export function getRecommendationChannel(db: D1Database, guildId: string) {
	return db
		.prepare("SELECT recommendation_channel_id FROM guild_config WHERE guild_id = ?")
		.bind(guildId)
		.first<string>("recommendation_channel_id");
}

export function setRecommendationChannel(db: D1Database, guildId: string, channelId: string) {
	return db
		.prepare(`
        INSERT INTO guild_config (guild_id, recommendation_channel_id)
        VALUES (?, ?)
        ON CONFLICT (guild_id) DO
        UPDATE SET recommendation_channel_id = excluded.recommendation_channel_id`)
		.bind(guildId, channelId)
		.run();
}
