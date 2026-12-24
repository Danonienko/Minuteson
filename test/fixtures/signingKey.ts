// Test-only Ed25519 key pair, not used by any real Discord app. vitest.config.ts binds the public key as
// DISCORD_APP_PUBLIC_KEY, so requests signed with the private key pass discord-hono's signature check.

export const TEST_PUBLIC_KEY = "0f3364be1e8a78a12dc0e989537343073e11712c559ffb5e68bd09dffc208a89";

export const TEST_PRIVATE_JWK: JsonWebKey = {
	kty: "OKP",
	crv: "Ed25519",
	x: "DzNkvh6KeKEtwOmJU3NDBz4RcSxVn_teaL0J3_wgiok",
	d: "KINYzvrj72N8pBsmz8xcwT7y9wbgMubfM9dzmb5LGhU",
};
