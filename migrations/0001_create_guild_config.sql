-- Migration number: 0001 	 2026-12-15T01:54:39.093Z
CREATE TABLE guild_config (
    guild_id TEXT PRIMARY KEY,
    recommendation_channel_id TEXT
);