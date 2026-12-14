import { createFactory } from "discord-hono";

const factory = createFactory<{ Bindings: Env }>();

export default factory;
