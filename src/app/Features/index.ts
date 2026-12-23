import Ping from "./Ping.ts";
import Recommendation from "./Recommendation/index.ts";

const Features = [Ping, ...Recommendation] as const;

export default Features;
