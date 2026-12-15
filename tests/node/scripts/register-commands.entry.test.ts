import { afterEach, expect, it, vi } from "vite-plus/test";

const lib = vi.hoisted(() => ({
	deps: { marker: "default deps" },
	run: vi.fn(async (_argv: readonly string[], _deps: unknown) => 7),
}));

vi.mock("../../../scripts/lib/register-commands.ts", () => ({
	createDefaultDeps: () => lib.deps,
	run: lib.run,
}));

const originalArgv = process.argv;

afterEach(() => {
	process.argv = originalArgv;
	process.exitCode = undefined;
});

it("runs the CLI with the process arguments and sets the exit code", async () => {
	process.argv = ["node", "scripts/register-commands.ts", "--mode", "prod"];

	await import("../../../scripts/register-commands.ts");

	expect(lib.run).toHaveBeenCalledWith(["--mode", "prod"], lib.deps);
	expect(process.exitCode).toBe(7);
});
