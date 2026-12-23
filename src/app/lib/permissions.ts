import { PermissionFlagsBits } from "discord-api-types/v10";

export function canManageChannels(permissions?: string): boolean {
	if (!permissions) {
		return false;
	}

	const required = PermissionFlagsBits.ManageChannels | PermissionFlagsBits.Administrator;
	return (BigInt(permissions) & required) !== 0n;
}

export function canManageGuild(permissions?: string): boolean {
	if (!permissions) {
		return false;
	}

	const required = PermissionFlagsBits.ManageGuild | PermissionFlagsBits.Administrator;
	return (BigInt(permissions) & required) !== 0n;
}

export function canSendMessages(permissions?: string): boolean {
	if (!permissions) {
		return false;
	}

	const bits = BigInt(permissions);
	const required = PermissionFlagsBits.ViewChannel | PermissionFlagsBits.SendMessages;
	return (bits & PermissionFlagsBits.Administrator) !== 0n || (bits & required) === required;
}
