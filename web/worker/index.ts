import handler from "vinext/server/fetch-handler";
import { requestEnv } from "../lib/server-env";

export default {
  fetch(request: Request, env: Cloudflare.Env, ctx: ExecutionContext) {
    return requestEnv.run(env, () => handler.fetch(request, env, ctx));
  },
};
