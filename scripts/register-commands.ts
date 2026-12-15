import { createDefaultDeps, run } from "./lib/register-commands.ts";

process.exitCode = await run(process.argv.slice(2), createDefaultDeps());
