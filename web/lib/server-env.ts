import { AsyncLocalStorage } from "node:async_hooks";

export type ModelEnv = {
  MODEL_API_KEY?: string;
  MODEL_BASE_URL?: string;
  MODEL_NAME?: string;
  MODEL_ENABLE_THINKING?: string;
};
export const requestEnv = new AsyncLocalStorage<ModelEnv>();
export function modelConfig() {
  const env = requestEnv.getStore() ?? process.env;
  return {
    key: env.MODEL_API_KEY?.trim() ?? "",
    base: (env.MODEL_BASE_URL?.trim() || "https://api.deepseek.com").replace(
      /\/$/,
      "",
    ),
    model: env.MODEL_NAME?.trim() || "deepseek-chat",
    thinking: env.MODEL_ENABLE_THINKING === "true" ? true : env.MODEL_ENABLE_THINKING === "false" ? false : undefined,
  };
}
