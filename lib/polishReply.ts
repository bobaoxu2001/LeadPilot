import Anthropic from "@anthropic-ai/sdk";

type Draft = { reply: string; userMessage: string; intentLabel?: string };
type PolishResult =
  | { enhanced: true; reply: string }
  | { enhanced: false; reason: "empty_or_refused" | "llm_error" };

export function parseDraft(body: unknown): Draft | null {
  if (!body || typeof body !== "object" || !("reply" in body) || !("userMessage" in body)) {
    return null;
  }
  const { reply, userMessage } = body;
  const intentLabel = "intentLabel" in body ? body.intentLabel : undefined;
  if (typeof reply !== "string" || !reply.trim() ||
      typeof userMessage !== "string" || !userMessage.trim() ||
      (intentLabel != null && typeof intentLabel !== "string")) {
    return null;
  }
  return { reply, userMessage, intentLabel: intentLabel ?? undefined };
}

export async function polishReply(
  { reply, userMessage, intentLabel }: Draft,
  apiKey: string,
  model = process.env.LLM_MODEL || "claude-opus-4-8",
): Promise<PolishResult> {
  try {
    const client = new Anthropic({ apiKey, timeout: 8_000, maxRetries: 0 });
    const response = await client.messages.create({
      model,
      max_tokens: 512,
      system:
        "你是家装商家的私信客服文案润色助手。你会收到一条由规则引擎生成的回复草稿，请在【不改变任何事实、数字、承诺范围和动作意图】的前提下，让它更自然、更口语化、更有温度。禁止新增任何承诺（价格、工期、效果）。只输出润色后的回复文本，不要解释。",
      messages: [
        {
          role: "user",
          content: `用户消息：${userMessage}\n识别意图：${intentLabel ?? "未知"}\n回复草稿：${reply}`,
        },
      ],
    });
    const block = response.content.find((b) => b.type === "text");
    if (response.stop_reason === "refusal" || !block || !block.text.trim()) {
      return { enhanced: false, reason: "empty_or_refused" };
    }
    return { enhanced: true, reply: block.text.trim() };
  } catch {
    // 网络失败、超时、限流等一律降级到本地模板，保证 Demo 不中断
    return { enhanced: false, reason: "llm_error" };
  }
}
