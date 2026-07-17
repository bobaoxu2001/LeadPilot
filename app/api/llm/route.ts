import { NextResponse } from "next/server";
import Anthropic from "@anthropic-ai/sdk";

// 可选 LLM 回复润色接口。
// 设计原则：没有 API Key 时立即返回 enhanced=false，前端使用本地模板回复；
// 有 Key 时用 Claude 润色措辞（不改变决策引擎的判断结果），失败/超时自动降级。
export async function POST(req: Request) {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    return NextResponse.json({ enhanced: false, reason: "no_api_key" });
  }

  let body: { reply?: string; userMessage?: string; intentLabel?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ enhanced: false, reason: "bad_request" }, { status: 400 });
  }
  const { reply, userMessage, intentLabel } = body;
  if (!reply || !userMessage) {
    return NextResponse.json({ enhanced: false, reason: "missing_fields" }, { status: 400 });
  }

  try {
    const client = new Anthropic({ apiKey, timeout: 8_000, maxRetries: 0 });
    const response = await client.messages.create({
      model: process.env.LLM_MODEL || "claude-opus-4-8",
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
      return NextResponse.json({ enhanced: false, reason: "empty_or_refused" });
    }
    return NextResponse.json({ enhanced: true, reply: block.text.trim() });
  } catch {
    // 网络失败、超时、限流等一律降级到本地模板，保证 Demo 不中断
    return NextResponse.json({ enhanced: false, reason: "llm_error" });
  }
}
