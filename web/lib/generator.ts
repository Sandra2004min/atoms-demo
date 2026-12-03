import { modelConfig } from "./server-env";
import type { AgentEvent } from "./types";

export class GenerationError extends Error {}

async function complete(
  system: string,
  user: string,
  signal: AbortSignal,
  maxTokens: number,
): Promise<string> {
  const { key, base, model, thinking } = modelConfig();
  const response = await fetch(`${base}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${key}`,
    },
    body: JSON.stringify({
      model,
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
      max_tokens: maxTokens,
      stream: false,
      ...(thinking === undefined ? {} : { enable_thinking: thinking }),
    }),
    signal,
  });
  if (!response.ok) {
    if (response.status === 401 || response.status === 403)
      throw new GenerationError(
        "模型服务认证失败，请检查服务端 API 密钥与权限。",
      );
    if (response.status === 429)
      throw new GenerationError(
        "模型服务暂时限流或余额不足，请稍后重试并检查服务账户。",
      );
    throw new GenerationError(
      `模型服务返回异常（${response.status}），请稍后重试。`,
    );
  }
  const result = (await response.json()) as {
    choices?: Array<{
      finish_reason?: string;
      message?: { content?: unknown };
    }>;
  } | null;
  const choice = result?.choices?.[0];
  if (choice?.finish_reason === "length")
    throw new GenerationError("生成结果超出长度限制，请缩小本次需求后重试。");
  const content = choice?.message?.content;
  if (typeof content !== "string" || !content.trim())
    throw new GenerationError("模型未返回有效内容，请重试。");
  return content.trim();
}

export function validateHtml(raw: string): string {
  const code = raw
    .replace(/^```(?:html)?\s*/i, "")
    .replace(/\s*```$/, "")
    .trim();
  if (
    code.length > 180_000 ||
    !/<!doctype html>/i.test(code) ||
    !/<html[\s>]/i.test(code) ||
    !/<head[\s>]/i.test(code) ||
    !/<body[\s>]/i.test(code) ||
    !/<\/html>\s*$/i.test(code)
  ) {
    throw new GenerationError("代码未通过完整性校验，请重试或简化需求。");
  }
  if (
    /<script\b[^>]*\bsrc\s*=/i.test(code) ||
    /<link\b[^>]*\brel\s*=\s*["']?stylesheet/i.test(code)
  ) {
    throw new GenerationError(
      "生成的应用引用了外部脚本或样式，请重试以生成独立网页。",
    );
  }
  return code;
}

export async function generate(
  prompt: string,
  code: string,
  signal: AbortSignal,
  emit: (event: AgentEvent) => void,
) {
  emit({ type: "stage", stage: "plan", text: "正在梳理需求与交互流程" });
  const rawPlan = await complete(
    "你是一名网页应用产品工程师。将用户需求拆成 2 到 4 个具体可验证的实现步骤。仅返回 JSON 字符串数组，无 Markdown。应用运行于隔离 iframe，仅支持单文件 HTML/CSS/原生 JavaScript 和 localStorage。无需构建、外部服务或登录。对于修改需求，保持现有功能。",
    `需求：${prompt}\n${code ? `当前网页：\n${code}` : "这是一个新应用。"}`,
    signal,
    800,
  );
  let plan: unknown;
  try {
    plan = JSON.parse(
      rawPlan.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, ""),
    );
  } catch {
    throw new GenerationError("需求分析结果格式有误，请重新生成。");
  }
  if (
    !Array.isArray(plan) ||
    plan.length < 1 ||
    plan.length > 6 ||
    !plan.every((item) => typeof item === "string" && item.length <= 600)
  ) {
    throw new GenerationError("需求分析结果格式有误，请重新生成。");
  }
  emit({ type: "plan", items: plan });
  emit({
    type: "stage",
    stage: "build",
    text: code ? "正在基于当前版本修改代码" : "正在编写应用代码",
  });
  const rawCode = await complete(
    `根据需求和计划交付可用、响应式的网页应用。只返回以 <!DOCTYPE html> 开始、</html> 结束的完整 HTML 文档。CSS 和原生 JavaScript 全部内联，无 Markdown，无外部脚本、样式、字体、模块导入、框架、fetch 或后端依赖。
先让最常用的操作容易找到。按用途选择排版和颜色，让阅读顺序清楚，手机端也方便点击。文案用用户的语言和领域词汇，按钮写具体动作。空状态提示下一步，保留短标题与必要说明，避免通用宣传语、装饰徽章、无关图标及重复标题。
所有按钮和表单必须可用。需要保留的数据使用 localStorage 保存。使用 textContent 或 DOM API 渲染用户输入，避免 innerHTML 注入。提供输入校验、页内反馈和键盘可用的控件，包含 viewport。尽量将稳定的布局和标签放在初始 HTML 中，JavaScript 用于交互及数据更新。修改现有代码时保留原有能力和 localStorage 键，仅按新需求更新。`,
    `用户需求：${prompt}\n实现计划：${JSON.stringify(plan)}\n${code ? `当前完整代码：\n${code}` : "请从零创建应用。"}`,
    signal,
    12000,
  );
  emit({ type: "stage", stage: "check", text: "正在检查文档完整性与依赖" });
  emit({ type: "result", code: validateHtml(rawCode), plan });
}
