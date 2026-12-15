import { PermissionFlagsBits } from "discord-api-types/v10";

/**
 * Whether an interaction member's `permissions` include Manage Channels.
 *
 * `permissions` is `interaction.member?.permissions`: the member's permissions
 * in the channel the interaction came from, overwrites included, as a decimal
 * bitfield string. It's undefined outside a guild, which counts as no.
 */
export function canManageChannels(permissions: string | undefined): boolean {
	if (!permissions) return false;
	const bits = BigInt(permissions);
	return (bits & (PermissionFlagsBits.Administrator | PermissionFlagsBits.ManageChannels)) !== 0n;
}
