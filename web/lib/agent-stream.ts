import type { AgentEvent } from "./types";

export async function readAgentStream(response: Response, receive?: (event: AgentEvent) => void) {
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { error?: string } | null;
    throw new Error(body?.error || "生成请求失败，请重试。");
  }
  const reader = response.body?.getReader();
  if (!reader) throw new Error("浏览器无法读取生成结果。");
  const decoder = new TextDecoder();
  let buffer = "";
  let result: Extract<AgentEvent, { type: "result" }> | undefined;
  function readLine(line: string) {
    if (!line.trim()) return;
    const event = JSON.parse(line) as AgentEvent;
    if (event.type === "error") throw new Error(event.message);
    if (event.type === "result") result = event;
    receive?.(event);
  }
  try {
    while (true) {
      const { value, done } = await reader.read();
      buffer += decoder.decode(value, { stream: !done });
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      lines.forEach(readLine);
      if (done) break;
    }
    readLine(buffer);
    if (!result) throw new Error("连接已结束，尚未收到完整网页，请重试。");
    return result;
  } finally {
    await reader.cancel().catch(() => {});
  }
}
