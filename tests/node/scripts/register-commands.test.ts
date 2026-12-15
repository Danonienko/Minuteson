import { readFile } from "node:fs/promises";
import { join, resolve } from "node:path";

import { ApplicationCommandType, type RESTPutAPIApplicationCommandsResult } from "discord-api-types/v10";
import { register } from "discord-hono";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";

import { DISCORD_APP_TEST_SERVER, DISCORD_APPS } from "../../../discord.config.ts";
import {
	createDefaultDeps,
	describeCommand,
	parseCliArgs,
	readToken,
	run,
	USAGE,
	type RegisterDeps,
} from "../../../scripts/lib/register-commands.ts";

const PROJECT_ROOT = resolve(import.meta.dirname, "../../..");
const OTHER_GUILD = "123456789012345678";

const REGISTERED = [
	{
		id: "1000000000000000001",
		application_id: DISCORD_APPS.development.id,
		version: "1000000000000000002",
		type: ApplicationCommandType.ChatInput,
		name: "ping",
		description: "Replies with Pong!",
		default_member_permissions: null,
	},
] satisfies RESTPutAPIApplicationCommandsResult;

function jsonResponse(body: unknown, status = 200, statusText = "OK"): Response {
	return new Response(JSON.stringify(body), { status, statusText, headers: { "content-type": "application/json" } });
}

function setup(overrides: Partial<RegisterDeps> = {}) {
	const logs: string[] = [];
	const errors: string[] = [];
	const readFileMock = vi.fn(async (_path: string) => "DISCORD_APP_TOKEN=secret-token\n");
	const registerMock = vi.fn(async (..._args: unknown[]) => jsonResponse(REGISTERED));
	const deps: RegisterDeps = {
		cwd: PROJECT_ROOT,
		readFile: readFileMock,
		register: registerMock as unknown as RegisterDeps["register"],
		commands: [{ name: "ping", description: "Replies with Pong!" }],
		log: (message) => logs.push(message),
		error: (message) => errors.push(message),
		now: vi.fn().mockReturnValueOnce(100).mockReturnValueOnce(142.4),
		...overrides,
	};
	return { deps, logs, errors, readFileMock, registerMock };
}

describe("parseCliArgs", () => {
	it("defaults to the development app and the test guild", () => {
		expect(parseCliArgs([])).toEqual({
			help: false,
			options: { mode: "development", scope: { kind: "guild", guildId: DISCORD_APP_TEST_SERVER }, dryRun: false },
		});
	});

	it.each([
		["dev", "development"],
		["development", "development"],
		["prod", "production"],
		["production", "production"],
	])("accepts mode %s", (input, mode) => {
		expect(parseCliArgs(["--mode", input])).toMatchObject({ options: { mode } });
		expect(parseCliArgs(["-m", input])).toMatchObject({ options: { mode } });
	});

	it("accepts a guild ID", () => {
		expect(parseCliArgs(["--guild", OTHER_GUILD])).toMatchObject({
			options: { scope: { kind: "guild", guildId: OTHER_GUILD } },
		});
		expect(parseCliArgs(["-g", OTHER_GUILD])).toMatchObject({
			options: { scope: { kind: "guild", guildId: OTHER_GUILD } },
		});
	});

	it("accepts --global and --dry-run", () => {
		expect(parseCliArgs(["--global", "--dry-run"])).toMatchObject({
			options: { scope: { kind: "global" }, dryRun: true },
		});
	});

	it.each([["--help"], ["-h"]])("recognises %s", (flag) => {
		expect(parseCliArgs([flag])).toEqual({ help: true });
	});

	it("rejects an unknown mode", () => {
		expect(() => parseCliArgs(["--mode", "staging"])).toThrow('Unknown mode "staging"');
	});

	it("rejects --global together with --guild", () => {
		expect(() => parseCliArgs(["--global", "--guild", OTHER_GUILD])).toThrow("either --global or --guild");
	});

	it("rejects a malformed guild ID", () => {
		expect(() => parseCliArgs(["--guild", "not-a-guild"])).toThrow('"not-a-guild" is not a valid guild ID.');
	});

	it("rejects unknown options and positionals", () => {
		expect(() => parseCliArgs(["--bogus"])).toThrow(/Unknown option '--bogus'/);
		expect(() => parseCliArgs(["extra"])).toThrow(/Unexpected argument 'extra'/);
	});
});

describe("readToken", () => {
	it.each([
		["development", ".env.local"],
		["production", ".env.production"],
	] as const)("reads the %s token from %s", async (mode, file) => {
		const { deps, readFileMock } = setup();

		await expect(readToken(mode, deps)).resolves.toBe("secret-token");
		expect(readFileMock).toHaveBeenCalledWith(join(PROJECT_ROOT, file));
	});

	it("explains a missing env file", async () => {
		const missing = new Error("ENOENT");
		const { deps } = setup({ readFile: vi.fn().mockRejectedValue(missing) });

		const result = readToken("development", deps);

		await expect(result).rejects.toThrow("Could not read .env.local. Create it from .env.example.");
		await expect(result).rejects.toHaveProperty("cause", missing);
	});

	it.each([["OTHER=1\n"], ["DISCORD_APP_TOKEN=\n"]])("rejects an env file without a token: %j", async (content) => {
		const { deps } = setup({ readFile: vi.fn().mockResolvedValue(content) });

		await expect(readToken("production", deps)).rejects.toThrow(
			"DISCORD_APP_TOKEN is missing or empty in .env.production."
		);
	});
});

describe("describeCommand", () => {
	it("labels slash commands, which may omit their type", () => {
		expect(describeCommand({ name: "ping", description: "Replies with Pong!" })).toBe(
			"[slash] ping — Replies with Pong!"
		);
	});

	it("omits a missing description", () => {
		expect(describeCommand({ name: "Inspect", type: ApplicationCommandType.User })).toBe("[user] Inspect");
	});

	it("omits an empty description", () => {
		expect(
			describeCommand({ ...REGISTERED[0], name: "Quote", type: ApplicationCommandType.Message, description: "" })
		).toBe("[message] Quote");
	});
});

describe("run", () => {
	it("prints usage for --help without calling Discord", async () => {
		const { deps, logs, registerMock } = setup();

		await expect(run(["--help"], deps)).resolves.toBe(0);
		expect(logs).toEqual([USAGE]);
		expect(registerMock).not.toHaveBeenCalled();
	});

	it("prints the plan and payload on --dry-run without reading the token or calling Discord", async () => {
		const { deps, logs, readFileMock, registerMock } = setup();

		await expect(run(["--dry-run"], deps)).resolves.toBe(0);
		expect(readFileMock).not.toHaveBeenCalled();
		expect(registerMock).not.toHaveBeenCalled();
		expect(logs).toEqual([
			"Registering Discord application commands",
			"  Mode:        development",
			`  Application: ${DISCORD_APPS.development.id}`,
			`  Scope:       guild ${DISCORD_APP_TEST_SERVER}`,
			`  Request:     PUT /applications/${DISCORD_APPS.development.id}/guilds/${DISCORD_APP_TEST_SERVER}/commands`,
			"  Commands:    1",
			"    [slash] ping — Replies with Pong!",
			"Dry run: Discord was not called. Payload:",
			JSON.stringify(deps.commands, null, 2),
		]);
	});

	it("registers to the test guild by default and reports the result", async () => {
		const { deps, logs, errors, registerMock } = setup();

		await expect(run([], deps)).resolves.toBe(0);
		expect(registerMock).toHaveBeenCalledWith(
			deps.commands,
			DISCORD_APPS.development.id,
			"secret-token",
			DISCORD_APP_TEST_SERVER,
			{ silent: true }
		);
		expect(errors).toEqual([]);
		expect(logs.slice(7)).toEqual([
			"  Token:       DISCORD_APP_TOKEN from .env.local",
			"Sending request to Discord...",
			"✔ Discord responded 200 OK after 42 ms",
			"  Registered 1 command(s):",
			"    [slash] ping — Replies with Pong! (id 1000000000000000001, version 1000000000000000002)",
		]);
	});

	it("registers globally for the production app", async () => {
		const { deps, logs, readFileMock, registerMock } = setup();

		await expect(run(["--mode", "prod", "--global"], deps)).resolves.toBe(0);
		expect(readFileMock).toHaveBeenCalledWith(join(PROJECT_ROOT, ".env.production"));
		expect(registerMock).toHaveBeenCalledWith(deps.commands, DISCORD_APPS.production.id, "secret-token", undefined, {
			silent: true,
		});
		expect(logs).toContain("  Scope:       global");
		expect(logs).toContain(`  Request:     PUT /applications/${DISCORD_APPS.production.id}/commands`);
	});

	it("reports Discord's error response and exits with 1", async () => {
		const failure = { message: "401: Unauthorized", code: 0 };
		const { deps, errors } = setup({
			register: vi.fn(async () => jsonResponse(failure, 401, "Unauthorized")) as unknown as RegisterDeps["register"],
		});

		await expect(run([], deps)).resolves.toBe(1);
		expect(errors).toEqual(["✖ Discord responded 401 Unauthorized after 42 ms:", JSON.stringify(failure)]);
	});

	it.each([
		["a usage error", ["--bogus"], {}, /Unknown option '--bogus'/],
		["a missing token", [], { readFile: vi.fn().mockResolvedValue("") }, /DISCORD_APP_TOKEN is missing/],
		[
			"a network failure",
			[],
			{ register: vi.fn().mockRejectedValue(new Error("fetch failed")) },
			/Error: fetch failed/,
		],
	])("reports %s and exits with 1", async (_case, argv, overrides, message) => {
		const { deps, errors } = setup(overrides as Partial<RegisterDeps>);

		await expect(run(argv, deps)).resolves.toBe(1);
		expect(errors[0]).toMatch(message);
		expect(errors[1]).toBe("Run with --help for usage.");
	});
});

describe("createDefaultDeps", () => {
	afterEach(() => {
		vi.restoreAllMocks();
	});

	it("wires the real implementations", async () => {
		const deps = createDefaultDeps();

		expect(deps.cwd).toBe(PROJECT_ROOT);
		expect(deps.register).toBe(register);
		expect(deps.commands).toEqual([{ name: "ping", description: "Replies with Pong!" }]);
		expect(typeof deps.now()).toBe("number");
		await expect(deps.readFile(join(PROJECT_ROOT, "package.json"))).resolves.toBe(
			await readFile(join(PROJECT_ROOT, "package.json"), "utf8")
		);
	});

	it("logs to the console", () => {
		const log = vi.spyOn(console, "log").mockImplementation(() => {});
		const error = vi.spyOn(console, "error").mockImplementation(() => {});
		const deps = createDefaultDeps();

		deps.log("hello");
		deps.error("oops");

		expect(log).toHaveBeenCalledWith("hello");
		expect(error).toHaveBeenCalledWith("oops");
	});
});
