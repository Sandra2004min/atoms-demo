import { requestOriginMatches } from "@/lib/request-origin";
import { appScriptIssue } from "@/lib/app-scripts";
import {
  MAX_SHARE_BODY_BYTES,
  SharePayloadTooLarge,
  readShareBody,
  saveShare,
  shareDirectory,
  shareResponse,
  shareSnapshot,
} from "@/lib/share-store";

export const dynamic = "force-dynamic";

export function GET() {
  return shareResponse({ available: Boolean(shareDirectory()) });
}

export async function POST(request: Request) {
  if (!requestOriginMatches(request)) {
    return shareResponse({ error: "请求来源无效。" }, 403);
  }
  const contentType = request.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
  if (contentType !== "application/json") {
    return shareResponse({ error: "请发送 JSON 请求。" }, 415);
  }
  const directory = shareDirectory();
  if (!directory) {
    return shareResponse({ error: "此部署暂未启用分享存储。" }, 503);
  }
  const payloadTooLarge = { error: "应用或示例数据过大，无法创建分享。" };
  if (Number(request.headers.get("content-length")) > MAX_SHARE_BODY_BYTES) {
    return shareResponse(payloadTooLarge, 413);
  }

  let snapshot;
  try {
    snapshot = shareSnapshot(await readShareBody(request));
  } catch (error) {
    if (error instanceof SharePayloadTooLarge) return shareResponse(payloadTooLarge, 413);
  }
  if (!snapshot) {
    return shareResponse({ error: "请提供有效的网页和示例数据。" }, 400);
  }
  if (appScriptIssue(snapshot.code)) {
    return shareResponse({
      error: "应用需要适配分享页交互。",
      reason: "share-compatibility",
    }, 422);
  }

  try {
    const id = await saveShare(directory, snapshot);
    if (!id) return shareResponse({ error: "分享存储已满。" }, 507);
    return shareResponse({ id }, 201);
  } catch {
    return shareResponse({ error: "无法保存分享，请稍后重试。" }, 503);
  }
}
