import { PermissionFlagsBits } from "discord-api-types/v10";
import { describe, expect, test } from "vite-plus/test";

import { canManageChannels, canManageGuild, canSendMessages } from "#app/lib/permissions.ts";

const { Administrator, ManageChannels, ManageGuild, SendMessages, ViewChannel } = PermissionFlagsBits;
// Not a real permission. Above 2^53, so parsing it as a number instead of a BigInt would lose the low bits.
const HIGH_BIT = 1n << 60n;

describe("canManageGuild", () => {
	test.each([
		["Manage Server", ManageGuild, true],
		["Administrator", Administrator, true],
		["Manage Server among high bits", ManageGuild | HIGH_BIT, true],
		["Manage Channels only", ManageChannels, false],
		["no permissions", 0n, false],
	])("%s: %s -> %s", (_name, permissions, expected) => {
		expect(canManageGuild(permissions.toString())).toBe(expected);
	});

	test("refuses missing permissions", () => {
		expect(canManageGuild(undefined)).toBe(false);
	});
});

describe("canManageChannels", () => {
	test.each([
		["Manage Channels", ManageChannels, true],
		["Administrator", Administrator, true],
		["Manage Channels among high bits", ManageChannels | HIGH_BIT, true],
		["Manage Server only", ManageGuild, false],
		["no permissions", 0n, false],
	])("%s: %s -> %s", (_name, permissions, expected) => {
		expect(canManageChannels(permissions.toString())).toBe(expected);
	});

	test("refuses missing permissions", () => {
		expect(canManageChannels(undefined)).toBe(false);
	});
});

describe("canSendMessages", () => {
	test.each([
		["View Channel and Send Messages", ViewChannel | SendMessages, true],
		["Administrator only", Administrator, true],
		["both among high bits", ViewChannel | SendMessages | HIGH_BIT, true],
		["View Channel only", ViewChannel, false],
		["Send Messages only", SendMessages, false],
		["no permissions", 0n, false],
	])("%s: %s -> %s", (_name, permissions, expected) => {
		expect(canSendMessages(permissions.toString())).toBe(expected);
	});

	test("refuses missing permissions", () => {
		expect(canSendMessages(undefined)).toBe(false);
	});
});
