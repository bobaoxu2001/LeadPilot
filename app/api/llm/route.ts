import { NextResponse } from "next/server";
import { parseDraft, polishReply } from "../../../lib/polishReply";

// 可选 LLM 回复润色接口。
// 设计原则：没有 API Key 时立即返回 enhanced=false，前端使用本地模板回复；
// 有 Key 时用 Claude 润色措辞（不改变决策引擎的判断结果），失败/超时自动降级。
export async function POST(req: Request) {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    return NextResponse.json({ enhanced: false, reason: "no_api_key" });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ enhanced: false, reason: "bad_request" }, { status: 400 });
  }
  const draft = parseDraft(body);
  if (!draft) {
    return NextResponse.json({ enhanced: false, reason: "missing_fields" }, { status: 400 });
  }

  return NextResponse.json(await polishReply(draft, apiKey));
}
