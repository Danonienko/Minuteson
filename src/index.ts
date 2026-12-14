import Discord from "./app/index.ts";

const Worker: ExportedHandler<Env> = { fetch: Discord.fetch };

export default Worker;
