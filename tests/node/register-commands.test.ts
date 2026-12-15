import { execFile } from "node:child_process";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { DISCORD_APP_ID, DISCORD_APP_TEST_GUILD_ID } from "../../discord.config.ts";
import {
	formatCommand,
	formatOptions,
	formatReport,
	getCommands,
	main,
	type RegisterFn,
	registerCommands,
	resolveOptions,
} from "../../scripts/register-commands.ts";

const env = { DISCORD_APP_TOKEN: "test-token" };

const okRegister = () => vi.fn<RegisterFn>(async () => new Response("[]", { status: 200 }));

/** Everything the script printed with `console.info`, joined into one string. */
const infoOutput = () => vi.mocked(console.info).mock.calls.flat().join("\n");

beforeEach(() => {
	vi.spyOn(console, "info").mockImplementation(() => {});
	vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
	vi.unstubAllGlobals();
	vi.unstubAllEnvs();
	vi.restoreAllMocks();
});

describe("resolveOptions", () => {
	it("targets the test guild by default", () => {
		expect(resolveOptions([], env)).toEqual({
			global: false,
			token: "test-token",
			applicationId: DISCORD_APP_ID,
			guildId: DISCORD_APP_TEST_GUILD_ID,
		});
	});

	it("drops the guild with --global", () => {
		expect(resolveOptions(["--global"], env)).toMatchObject({ global: true, guildId: undefined });
	});

	it("lets environment variables override the app and guild IDs", () => {
		const options = resolveOptions([], {
			...env,
			DISCORD_APP_ID: "app-override",
			DISCORD_APP_TEST_GUILD_ID: "guild-override",
		});
		expect(options).toMatchObject({ applicationId: "app-override", guildId: "guild-override" });
	});

	it("throws without a token", () => {
		expect(() => resolveOptions([], {})).toThrow(/DISCORD_APP_TOKEN/);
	});

	it("rejects unknown flags", () => {
		expect(() => resolveOptions(["--nope"], env)).toThrow();
	});

	describe("without a test guild in discord.config.ts", () => {
		afterEach(() => {
			vi.doUnmock("../../discord.config.ts");
			vi.resetModules();
		});

		const importWithoutGuild = async () => {
			vi.resetModules();
			vi.doMock("../../discord.config.ts", async (importOriginal) => ({
				...(await importOriginal<typeof import("../../discord.config.ts")>()),
				DISCORD_APP_TEST_GUILD_ID: "",
			}));
			return import("../../scripts/register-commands.ts");
		};

		it("throws unless the environment sets one", async () => {
			const script = await importWithoutGuild();
			expect(() => script.resolveOptions([], env)).toThrow(/No test guild ID/);
			expect(script.resolveOptions([], { ...env, DISCORD_APP_TEST_GUILD_ID: "env-guild" })).toMatchObject({
				guildId: "env-guild",
			});
		});

		it("still allows --global", async () => {
			const script = await importWithoutGuild();
			expect(script.resolveOptions(["--global"], env)).toMatchObject({ global: true, guildId: undefined });
		});
	});
});

describe("getCommands", () => {
	it("includes every command in the registry", () => {
		const json = JSON.parse(JSON.stringify(getCommands())) as { name: string }[];
		expect(json.map((command) => command.name)).toContain("ping");
	});
});

describe("registerCommands", () => {
	it("passes the guild ID for guild registration", async () => {
		const registerFn = okRegister();
		const commands = getCommands();
		const ok = await registerCommands(resolveOptions([], env), commands, registerFn);

		expect(ok).toBe(true);
		expect(registerFn).toHaveBeenCalledWith(commands, DISCORD_APP_ID, "test-token", DISCORD_APP_TEST_GUILD_ID, {
			silent: true,
		});
	});

	it("omits the guild ID for global registration", async () => {
		const registerFn = okRegister();
		const commands = getCommands();
		await registerCommands(resolveOptions(["--global"], env), commands, registerFn);

		expect(registerFn).toHaveBeenCalledWith(commands, DISCORD_APP_ID, "test-token", undefined, {
			silent: true,
		});
	});

	it("reports the target guild and the commands Discord stored, with their IDs", async () => {
		const registerFn = vi.fn<RegisterFn>(async () =>
			Response.json([
				{ id: "111", type: 1, name: "ping", description: "Replies with pong!" },
				{ id: "222", type: 3, name: "Quote", description: "" },
			])
		);
		const ok = await registerCommands(resolveOptions([], env), getCommands(), registerFn);

		expect(ok).toBe(true);
		const output = infoOutput();
		expect(output).toContain(`Registering 2 commands to guild ${DISCORD_APP_TEST_GUILD_ID}`);
		expect(output).toContain(
			`✅ Registered 2 commands to guild ${DISCORD_APP_TEST_GUILD_ID} for app ${DISCORD_APP_ID}:`
		);
		expect(output).toContain("/ping (slash command, id 111)");
		expect(output).toContain('"Quote" (message context menu, id 222)');
		expect(output).toContain("Guild commands show up in Discord right away.");
	});

	it("reports global registration and its propagation delay", async () => {
		await registerCommands(resolveOptions(["--global"], env), getCommands(), okRegister());

		const output = infoOutput();
		expect(output).toContain("✅ Registered 0 commands globally (every guild and DM)");
		expect(output).toContain("replaced the app's global commands");
		expect(output).toContain("up to an hour");
	});

	it("falls back to the sent commands when Discord's answer is not a list", async () => {
		const registerFn = vi.fn<RegisterFn>(async () => new Response(null, { status: 204 }));
		await registerCommands(resolveOptions([], env), getCommands(), registerFn);

		expect(infoOutput()).toContain("/ping (slash command)");
	});

	it("reports the status and Discord's error body when it rejects the commands", async () => {
		const registerFn = vi.fn<RegisterFn>(async () =>
			Response.json({ message: "401: Unauthorized", code: 0 }, { status: 401 })
		);
		const ok = await registerCommands(resolveOptions([], env), getCommands(), registerFn);

		expect(ok).toBe(false);
		const [message] = vi.mocked(console.error).mock.calls[0]!;
		expect(message).toContain(`❌ Discord rejected the registration to guild ${DISCORD_APP_TEST_GUILD_ID}`);
		expect(message).toContain("401");
		expect(message).toContain("Unauthorized");
	});

	it("includes the request URL in the rejection when the response has one", async () => {
		const url = `https://discord.com/api/v10/applications/${DISCORD_APP_ID}/guilds/${DISCORD_APP_TEST_GUILD_ID}/commands`;
		const registerFn = vi.fn<RegisterFn>(async () => {
			const res = new Response("{}", { status: 403, statusText: "Forbidden" });
			// Responses from fetch carry their URL; constructed ones don't.
			Object.defineProperty(res, "url", { value: url });
			return res;
		});
		await registerCommands(resolveOptions([], env), getCommands(), registerFn);

		expect(console.error).toHaveBeenCalledWith(expect.stringContaining(`(403 Forbidden, ${url})`));
	});

	it("sends the commands to Discord's guild commands endpoint", async () => {
		// discord-hono calls fetch(url: string, init: RequestInit) with a JSON string body.
		const fetchMock = vi.fn(
			async (_url: string, _init: RequestInit & { body: string }) => new Response("[]", { status: 200 })
		);
		vi.stubGlobal("fetch", fetchMock);

		const ok = await registerCommands(resolveOptions([], env));

		expect(ok).toBe(true);
		expect(fetchMock).toHaveBeenCalledOnce();
		const [url, init] = fetchMock.mock.calls[0]!;
		expect(url).toBe(
			`https://discord.com/api/v10/applications/${DISCORD_APP_ID}/guilds/${DISCORD_APP_TEST_GUILD_ID}/commands`
		);
		expect(init.method).toBe("PUT");
		expect(new Headers(init.headers).get("Authorization")).toBe("Bot test-token");
		expect(JSON.parse(init.body)).toEqual([
			expect.objectContaining({ name: "ping", description: "Replies with pong!" }),
			expect.objectContaining({ name: "recommendation", description: "Manage the Recommendation system" }),
		]);
	});
});

describe("main", () => {
	it("returns 0 when Discord accepts the commands", async () => {
		expect(await main([], env, okRegister())).toBe(0);
	});

	it("returns 1 when Discord rejects the commands", async () => {
		const registerFn = vi.fn<RegisterFn>(async () => new Response("{}", { status: 401 }));
		expect(await main([], env, registerFn)).toBe(1);
	});

	it("returns 1 and reports the error when the token is missing", async () => {
		const registerFn = okRegister();

		expect(await main([], {}, registerFn)).toBe(1);
		expect(registerFn).not.toHaveBeenCalled();
		expect(console.error).toHaveBeenCalledWith(expect.stringContaining("DISCORD_APP_TOKEN"));
	});

	it("returns 1 and reports errors that aren't Error objects", async () => {
		// oxlint-disable-next-line prefer-promise-reject-errors
		const registerFn = vi.fn<RegisterFn>(() => Promise.reject("network down"));

		expect(await main([], env, registerFn)).toBe(1);
		expect(console.error).toHaveBeenCalledWith("❌ network down");
	});

	it("reads arguments, environment and fetch from the process by default", async () => {
		const fetchMock = vi.fn(
			async (_url: string, _init: RequestInit & { body: string }) => new Response("[]", { status: 200 })
		);
		vi.stubGlobal("fetch", fetchMock);
		vi.stubEnv("DISCORD_APP_TOKEN", "process-token");
		const argv = process.argv;
		process.argv = [argv[0]!, "register-commands.ts", "--global"];
		try {
			expect(await main()).toBe(0);
		} finally {
			process.argv = argv;
		}

		const [url, init] = fetchMock.mock.calls[0]!;
		expect(url).toBe(`https://discord.com/api/v10/applications/${DISCORD_APP_ID}/commands`);
		expect(new Headers(init.headers).get("Authorization")).toBe("Bot process-token");
	});
});

describe("CLI", () => {
	// Runs the script the way `npm run register` does, but without a token, so it
	// stops before contacting Discord.
	const script = fileURLToPath(new URL("../../scripts/register-commands.ts", import.meta.url));

	it("sets a failing exit code and reports the error", async () => {
		const result = await promisify(execFile)(process.execPath, [script], {
			env: { ...process.env, DISCORD_APP_TOKEN: "" },
		}).then(
			() => ({ code: 0, stderr: "" }),
			(error: { code: number; stderr: string }) => error
		);

		expect(result.code).toBe(1);
		expect(result.stderr).toContain("DISCORD_APP_TOKEN is not set");
	});
});

describe("formatOptions", () => {
	it("marks required and optional options with their types", () => {
		expect(
			formatOptions([
				{ type: 6, name: "member", description: "Who", required: true },
				{ type: 3, name: "reason", description: "Why" },
			])
		).toEqual(["      <member> (User, required) — Who", "      [reason] (String) — Why"]);
	});

	it("shows the number of an option type it doesn't know", () => {
		expect(formatOptions([{ type: 99, name: "future" }])).toEqual(["      [future] (type 99)"]);
	});

	it("nests subcommands and their options", () => {
		expect(
			formatOptions([
				{
					type: 2,
					name: "config",
					description: "Settings",
					options: [
						{
							type: 1,
							name: "set",
							description: "Change one",
							options: [{ type: 4, name: "value", required: true }],
						},
					],
				},
			])
		).toEqual([
			"      config (subcommand group) — Settings",
			"        set (subcommand) — Change one",
			"          <value> (Integer, required)",
		]);
	});
});

describe("formatCommand", () => {
	it("treats a command without a type as a slash command", () => {
		expect(formatCommand({ name: "ping", description: "Replies with pong!" })).toEqual([
			"  • /ping (slash command)",
			"      Replies with pong!",
		]);
	});

	it("labels context menu commands", () => {
		expect(formatCommand({ id: "9", type: 2, name: "Profile" })).toEqual(['  • "Profile" (user context menu, id 9)']);
	});

	it("shows the number of a command type it doesn't know", () => {
		expect(formatCommand({ type: 99, name: "Future" })).toEqual(['  • "Future" (command type 99)']);
	});
});

describe("formatReport", () => {
	it("says when nothing is registered", () => {
		const report = formatReport(resolveOptions([], env), []);
		expect(report).toContain("(none)");
		expect(report).toContain(`replaced the app's commands in guild ${DISCORD_APP_TEST_GUILD_ID}`);
	});

	it("counts a single command in the singular", () => {
		const report = formatReport(resolveOptions([], env), [{ name: "ping" }]);
		expect(report).toMatch(/^✅ Registered 1 command to guild /);
	});
});
