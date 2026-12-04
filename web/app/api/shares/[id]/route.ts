import { loadShare, shareDirectory, shareResponse } from "@/lib/share-store";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const directory = shareDirectory();
  if (!directory) {
    return shareResponse({ error: "此部署暂未启用分享存储。" }, 503);
  }

  try {
    const snapshot = await loadShare(directory, (await params).id);
    return snapshot
      ? shareResponse(snapshot)
      : shareResponse({ error: "找不到这个分享。" }, 404);
  } catch {
    return shareResponse({ error: "无法读取分享，请稍后重试。" }, 503);
  }
}
