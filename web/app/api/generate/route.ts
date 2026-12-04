import { generate, GenerationError, repairAppCompatibility } from "@/lib/generator";
import { requestOriginMatches } from "@/lib/request-origin";
import { modelConfig } from "@/lib/server-env";
import type { AgentEvent } from "@/lib/types";

export const maxDuration = 180;

export async function POST(request: Request) {
  if (!requestOriginMatches(request))
    return Response.json({ error: "请求来源无效。" }, { status: 403 });
  if (!request.headers.get("content-type")?.includes("application/json"))
    return Response.json({ error: "请发送 JSON 请求。" }, { status: 415 });
  if (Number(request.headers.get("content-length")) > 210_000)
    return Response.json({ error: "请求内容过大。" }, { status: 413 });
  let body;
  try {
    const raw = await request.text();
    if (raw.length > 210_000)
      return Response.json({ error: "请求内容过大。" }, { status: 413 });
    body = JSON.parse(raw);
  } catch {
    return Response.json({ error: "请求内容格式有误。" }, { status: 400 });
  }
  const repairingShare = body?.mode === "share-compatibility";
  if (
    !body ||
    typeof body.code !== "string" ||
    body.code.length > 180_000 ||
    (repairingShare
      ? !body.code.trim()
      : typeof body.prompt !== "string" || !body.prompt.trim() || body.prompt.length > 4000)
  ) {
    return Response.json(
      { error: "请输入 1–4000 字需求，并提供有效的当前代码。" },
      { status: 400 },
    );
  }
  if (!modelConfig().key)
    return Response.json(
      {
        error:
          "模型尚未配置。请在服务端设置 MODEL_API_KEY、MODEL_BASE_URL 和 MODEL_NAME。",
      },
      { status: 503 },
    );
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 180_000);
  const abort = () => controller.abort();
  request.signal.addEventListener("abort", abort, { once: true });
  let closed = false;
  const stream = new ReadableStream({
    async start(output) {
      const emit = (event: AgentEvent) => {
        if (!closed && !controller.signal.aborted)
          output.enqueue(
            new TextEncoder().encode(JSON.stringify(event) + "\n"),
          );
      };
      try {
        if (repairingShare) {
          const code = await repairAppCompatibility(body.code, controller.signal, () =>
            emit({ type: "stage", stage: "check", text: "正在适配分享页交互" }),
          );
          emit({ type: "result", code, plan: [] });
        } else {
          await generate(body.prompt.trim(), body.code, controller.signal, emit);
        }
      } catch (error) {
        if (!closed)
          output.enqueue(
            new TextEncoder().encode(
              JSON.stringify({
                type: "error",
                message: controller.signal.aborted
                  ? "生成已超时或中断，请重试。"
                  : error instanceof GenerationError
                    ? error.message
                    : "连接模型服务失败，请检查服务地址或网络后重试。",
              }) + "\n",
            ),
          );
      } finally {
        clearTimeout(timeout);
        request.signal.removeEventListener("abort", abort);
        if (!closed) {
          closed = true;
          output.close();
        }
      }
    },
    cancel() {
      closed = true;
      controller.abort();
      clearTimeout(timeout);
      request.signal.removeEventListener("abort", abort);
    },
  });
  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
