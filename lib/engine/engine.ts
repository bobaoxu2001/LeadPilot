// LeadPilot 可解释决策引擎
// 三级结构：规则/关键词分类 → 本地知识检索 → （可选）LLM 润色回复
// 无任何 API Key 时全流程可运行；评分为规则化意向评分，仅用于 Demo。

import type {
  ConversationState,
  EngineDecision,
  HandoffSummary,
  IntentId,
  KnowledgeEntry,
  NextAction,
  PurchaseStage,
  SlotId,
  Slots,
} from "../types";
import { INTENT_CONFIGS } from "../data/intents-config";

export const EMPTY_SLOTS: Slots = {
  city: null,
  area: null,
  property_type: null,
  renovation_level: null,
  demolition_level: null,
  timeline: null,
  budget: null,
  room_count: null,
};

export function initialState(): ConversationState {
  return {
    slots: { ...EMPTY_SLOTS },
    turnCount: 0,
    userTurns: 0,
    stage: "awareness",
    leadScore: 0,
    leadFormShown: false,
    leadFormShownCount: 0,
    lastLeadFormShownAtUserTurn: null,
    lastLeadFormShownScore: null,
    leadFormSubmitted: false,
    leadFormDeclined: false,
    handoff: false,
    notUnderstoodCount: 0,
    lastIntents: [],
  };
}

export const SLOT_LABELS: Record<SlotId, string> = {
  city: "城市",
  area: "面积",
  property_type: "房屋状态",
  renovation_level: "装修档次",
  demolition_level: "拆改程度",
  timeline: "开工时间",
  budget: "预算",
  room_count: "户型",
};

// ---------- 槽位提取 ----------
const CITIES = ["北京", "天津", "廊坊", "保定", "上海", "广州", "深圳", "杭州", "成都", "通州", "燕郊"];

export function extractSlots(text: string, prev: Slots): Slots {
  const slots: Slots = { ...prev };
  for (const c of CITIES) {
    if (text.includes(c)) {
      slots.city = c;
      break;
    }
  }
  const areaMatch = text.match(/(\d{2,4})\s*(平米|平方米|平方|平|㎡)/);
  if (areaMatch) slots.area = `${areaMatch[1]}㎡`;

  if (/(旧房|老房|二手房|老小区|翻新)/.test(text)) slots.property_type = "旧房";
  else if (/(新房|毛坯|期房|刚交房)/.test(text)) slots.property_type = "新房";

  if (/(简装|基础装|出租|简单装)/.test(text)) slots.renovation_level = "基础";
  else if (/(精装|中等|自住标准)/.test(text)) slots.renovation_level = "中档";
  else if (/(豪华|高端|全屋定制|品质)/.test(text)) slots.renovation_level = "高端";

  if (/(全拆|大拆|重新做|全改)/.test(text)) slots.demolition_level = "全部拆改";
  else if (/(局部拆|拆一面墙|小拆|不怎么拆|基本不拆)/.test(text)) slots.demolition_level = "局部拆改";

  if (/(这个月|本月|最近|尽快|马上|一个月内|月底|下个月|越快越好|两周内|这周)/.test(text)) slots.timeline = "一个月内";
  else if (/(三个月|下半年|年底|过完年|明年|以后再说)/.test(text)) slots.timeline = "三个月以上";

  const budgetMatch = text.match(/(\d+(?:\.\d+)?)\s*万/);
  if (budgetMatch) slots.budget = `${budgetMatch[1]}万`;

  const roomMatch = text.match(/([一二三四12345])\s*居|([一二三四12345])\s*室/);
  if (roomMatch) slots.room_count = `${roomMatch[1] || roomMatch[2]}居`;

  return slots;
}

// ---------- 意图识别（关键词加权） ----------
const INTENT_KEYWORDS: Record<IntentId, { kw: string; w: number }[]> = {
  price_inquiry: [
    { kw: "多少钱", w: 3 }, { kw: "价格", w: 3 }, { kw: "报价", w: 3 }, { kw: "费用", w: 2 },
    { kw: "预算", w: 2 }, { kw: "贵不贵", w: 2 }, { kw: "一平", w: 2 }, { kw: "花多少", w: 2 }, { kw: "造价", w: 2 },
  ],
  package_inquiry: [
    { kw: "套餐", w: 3 }, { kw: "全包", w: 3 }, { kw: "半包", w: 3 }, { kw: "整装", w: 2 },
    { kw: "包含什么", w: 2 }, { kw: "包括什么", w: 2 }, { kw: "档次", w: 1 },
  ],
  case_inquiry: [
    { kw: "案例", w: 3 }, { kw: "效果图", w: 3 }, { kw: "做过", w: 2 }, { kw: "看看你们", w: 2 },
    { kw: "作品", w: 2 }, { kw: "样板", w: 2 }, { kw: "先看看", w: 2 }, { kw: "参考", w: 1 },
  ],
  timeline_inquiry: [
    { kw: "多久", w: 3 }, { kw: "工期", w: 3 }, { kw: "多长时间", w: 3 }, { kw: "几个月", w: 2 },
    { kw: "装好", w: 2 }, { kw: "完工", w: 2 }, { kw: "什么时候能住", w: 2 },
  ],
  material_inquiry: [
    { kw: "材料", w: 3 }, { kw: "品牌", w: 3 }, { kw: "瓷砖", w: 2 }, { kw: "地板", w: 2 },
    { kw: "乳胶漆", w: 2 }, { kw: "环保", w: 2 }, { kw: "甲醛", w: 2 }, { kw: "板材", w: 2 },
  ],
  service_area: [
    { kw: "能做吗", w: 2 }, { kw: "服务范围", w: 3 }, { kw: "覆盖", w: 2 }, { kw: "接不接", w: 2 },
    { kw: "外地", w: 2 }, { kw: "你们在哪", w: 2 }, { kw: "门店", w: 1 },
  ],
  book_measure: [
    { kw: "量房", w: 3 }, { kw: "预约", w: 3 }, { kw: "上门", w: 2 }, { kw: "约个时间", w: 3 },
    { kw: "设计师", w: 1 }, { kw: "安排", w: 1 }, { kw: "开工", w: 1 },
  ],
  promotion: [
    { kw: "优惠", w: 3 }, { kw: "活动", w: 2 }, { kw: "折扣", w: 3 }, { kw: "便宜", w: 2 },
    { kw: "赠送", w: 2 }, { kw: "定金", w: 2 }, { kw: "促销", w: 2 },
  ],
  warranty: [
    { kw: "质保", w: 3 }, { kw: "售后", w: 3 }, { kw: "保修", w: 3 }, { kw: "维修", w: 2 },
    { kw: "漏水", w: 2 }, { kw: "坏了", w: 1 },
  ],
  complaint: [
    { kw: "投诉", w: 5 }, { kw: "没人回复", w: 4 }, { kw: "不想再等", w: 3 }, { kw: "太差", w: 3 },
    { kw: "骗", w: 3 }, { kw: "生气", w: 3 }, { kw: "不专业", w: 3 }, { kw: "垃圾", w: 3 }, { kw: "退钱", w: 3 },
  ],
  human_request: [
    { kw: "人工", w: 5 }, { kw: "真人", w: 4 }, { kw: "客服", w: 3 }, { kw: "顾问联系我", w: 3 }, { kw: "打电话给我", w: 2 },
  ],
  other: [],
};

export function classifyIntent(text: string): { intent: IntentId; confidence: number; runnerUp: IntentId | null } {
  const scores = new Map<IntentId, number>();
  for (const [intent, kws] of Object.entries(INTENT_KEYWORDS) as [IntentId, { kw: string; w: number }[]][]) {
    let s = 0;
    for (const { kw, w } of kws) if (text.includes(kw)) s += w;
    if (s > 0) scores.set(intent, s);
  }
  // 意图组合语境修正：出现价格词+量房词时，量房优先级更高（更强的行为信号）
  if (scores.has("book_measure") && (text.includes("量房") || text.includes("预约"))) {
    scores.set("book_measure", (scores.get("book_measure") ?? 0) + 2);
  }
  if (scores.size === 0) return { intent: "other", confidence: 0.3, runnerUp: null };
  const sorted = [...scores.entries()].sort((a, b) => b[1] - a[1]);
  const [top, topScore] = sorted[0];
  const runnerUp = sorted.length > 1 ? sorted[1][0] : null;
  const confidence = Math.min(0.97, 0.55 + topScore * 0.07);
  return { intent: top, confidence: Number(confidence.toFixed(2)), runnerUp };
}

// ---------- 风险与情绪 ----------
const NEGATIVE_WORDS = ["没人回复", "不想再等", "太差", "生气", "失望", "骗", "垃圾", "投诉", "不耐烦", "敷衍", "不专业"];
const GUARANTEE_WORDS = ["保证", "一定能", "承诺", "百分百", "肯定能", "确保"];
const FORBIDDEN_ASK = ["最低价", "最便宜", "零甲醛"];
const EXPLICIT_LEAD_REQUEST = /(联系方式|联系电话|手机号|电话|加微信|怎么联系|如何联系|留个电话)/;

export const LEAD_FORM_POLICY = {
  maxShows: 2,
  minInterveningUserTurns: 3,
  minScoreLift: 15,
} as const;

export function detectEmotion(text: string): "neutral" | "negative" | "positive" {
  if (NEGATIVE_WORDS.some((w) => text.includes(w))) return "negative";
  if (/(不错|挺好|满意|谢谢|感谢)/.test(text)) return "positive";
  return "neutral";
}

function detectGuaranteeAsk(text: string): boolean {
  // “保证两周装好”“能承诺工期吗”等承诺类问题
  return GUARANTEE_WORDS.some((w) => text.includes(w)) || /两周内.*(装好|完工)|(\d+天).*(装好|完工)/.test(text);
}

// ---------- 知识检索 ----------
export function searchKB(text: string, kb: KnowledgeEntry[], limit = 3): { entry: KnowledgeEntry; score: number }[] {
  const results: { entry: KnowledgeEntry; score: number }[] = [];
  for (const entry of kb) {
    if (entry.status !== "active") continue;
    let score = 0;
    for (const kw of entry.keywords) if (text.includes(kw)) score += 2;
    // 标题词命中
    for (const token of ["旧房", "新房", "套餐", "量房", "工期", "质保", "优惠", "案例", "拆改", "材料", "局部"]) {
      if (text.includes(token) && (entry.title.includes(token) || entry.content.includes(token))) score += 1;
    }
    if (score > 0) results.push({ entry, score });
  }
  return results.sort((a, b) => b.score - a.score).slice(0, limit);
}

// ---------- 意向评分（规则化，仅用于 Demo） ----------
export function computeLeadScore(state: ConversationState, intent: IntentId, text: string): number {
  let score = 0;
  const s = state.slots;
  if (intent === "price_inquiry" || intent === "promotion") score += 15;
  if (intent === "book_measure") score += 35;
  if (s.city) score += 10;
  if (s.area) score += 10;
  if (s.property_type) score += 5;
  if (s.renovation_level) score += 5;
  if (s.timeline === "一个月内") score += 20;
  else if (s.timeline) score += 5;
  if (s.budget) score += 10;
  if (/(联系方式|电话|加微信|怎么联系)/.test(text)) score += 15;
  if (/(打算装|准备装|计划|开工)/.test(text)) score += 10;
  if (/(先看看|随便看|不一定装|还没定)/.test(text)) score -= 20;
  score += Math.min(state.userTurns * 3, 12); // 持续互动加分
  return Math.max(0, Math.min(100, score));
}

export function inferStage(score: number, intent: IntentId, text: string): PurchaseStage {
  if (/(先看看|随便看|不一定装|了解一下|还没买房)/.test(text)) return "awareness";
  if (intent === "book_measure" || score >= 70) return "intent";
  if (score >= 40) return "consideration";
  return "awareness";
}

const STAGE_LABELS: Record<PurchaseStage, string> = {
  awareness: "初步了解",
  consideration: "初步咨询",
  intent: "高意向",
  decision: "决策签约",
};

// ---------- 回复生成（本地模板；有 LLM 时可在外层润色） ----------
function slotQuestion(slot: SlotId): string {
  const q: Record<SlotId, string> = {
    city: "请问您的房子在哪个城市呢？我们目前服务北京、天津和廊坊。",
    area: "方便告诉我房子大概多少平米吗？这样报价区间会更准确。",
    property_type: "请问是新房还是旧房翻新呢？两者的报价结构不太一样。",
    renovation_level: "您期望的装修档次是偏基础实用、中档自住，还是高端定制呢？",
    demolition_level: "旧房这边需要大面积拆改，还是基本保留原有格局做局部改造？",
    timeline: "请问您大概计划什么时候开工呢？",
    budget: "方便说一下您的大致预算范围吗？我可以帮您匹配合适的方案。",
    room_count: "请问是几居室的户型呢？",
  };
  return q[slot];
}

interface ReplyContext {
  intent: IntentId;
  action: NextAction;
  hits: { entry: KnowledgeEntry; score: number }[];
  missing: SlotId[];
  slots: Slots;
  emotion: "neutral" | "negative" | "positive";
}

function buildReply(ctx: ReplyContext): string {
  const { intent, action, hits, missing, slots } = ctx;
  const top = hits[0]?.entry;

  if (action === "apologize_handoff") {
    return "非常抱歉让您久等了，这确实是我们的问题。我已经把您的情况优先转给人工顾问，并整理好了之前的沟通记录，顾问会第一时间跟进，不会再让您重复描述。";
  }
  if (action === "handoff" && intent === "human_request") {
    return "好的，马上为您转接人工顾问。我已把目前了解到的需求同步给顾问，您稍等片刻即可。";
  }
  if (action === "hedge_and_handoff") {
    return "这个问题我不能随便给您承诺——具体工期需要根据房屋面积、拆改程度和施工方案评估后才能确定，目前的信息还不足以给出准确答复。我为您转接人工顾问做专业评估，避免给您不靠谱的保证。";
  }
  if (action === "show_case") {
    const caseHit = hits.find((h) => h.entry.category === "装修案例")?.entry;
    const caseText = caseHit
      ? `给您分享一个相似案例：${caseHit.content}`
      : "给您分享一个案例：朝阳区80㎡两居旧房基础翻新，总造价11.2万，工期62天。";
    return `完全理解，装修是大事，多看多比较很正常。${caseText} 如果您想看更多同户型的案例或者一份《旧房翻新避坑指南》，随时告诉我，不着急做决定。`;
  }
  if (action === "show_lead_form") {
    if (intent === "book_measure") {
      return "没问题！我们北京城区支持免费量房和免费初步方案，量房需要提前1–2天预约设计师档期。您可以在下方留下联系方式和方便的时间，设计师会和您确认具体安排。";
    }
    return `根据您提供的信息，${top ? top.content : "我们可以为您安排免费量房和精准报价。"} 下一步建议安排设计师免费量房，出一份针对您房子的正式报价。您可以在下方留资，顾问会尽快联系您确认时间。`;
  }
  if (action === "ask_follow_up") {
    const base = top ? `${top.content}` : "";
    const q = missing.length > 0 ? slotQuestion(missing[0]) : "还有什么想了解的吗？";
    const known: string[] = [];
    if (slots.city) known.push(slots.city);
    if (slots.area) known.push(slots.area);
    if (slots.property_type) known.push(slots.property_type);
    const prefix = known.length >= 2 ? `收到，${known.join("、")}的情况我记下了。` : "";
    return [prefix, base, q].filter(Boolean).join(" ");
  }
  // answer
  if (top) {
    return `${top.content} 如果需要更具体的建议，也可以告诉我您房子的情况，我帮您进一步分析。`;
  }
  return "这个问题我暂时没有把握直接回答，为了不给您不准确的信息，我记录下来让人工顾问确认后回复您。您也可以先告诉我房子的城市和面积，我先帮您做初步分析。";
}

function buildQuickReplies(intent: IntentId, action: NextAction): string[] {
  if (action === "handoff" || action === "apologize_handoff" || action === "hedge_and_handoff") return [];
  const map: Partial<Record<IntentId, string[]>> = {
    price_inquiry: ["看看装修案例", "有什么优惠活动", "预约免费量房"],
    package_inquiry: ["套餐包含哪些主材", "报价包含什么", "预约免费量房"],
    case_inquiry: ["旧房翻新多少钱", "装修要多久", "看看优惠活动"],
    timeline_inquiry: ["最快什么时候开工", "旧房翻新多少钱", "预约免费量房"],
    material_inquiry: ["有材料清单吗", "环保等级说明", "看看装修案例"],
    service_area: ["旧房翻新多少钱", "预约免费量房"],
    book_measure: ["量房要收费吗", "设计方案流程"],
    promotion: ["定金能退吗", "旧房翻新多少钱", "预约免费量房"],
    warranty: ["质保范围有哪些", "售后响应多快"],
    other: ["旧房翻新多少钱", "看看装修案例", "转人工顾问"],
  };
  return map[intent] ?? ["旧房翻新多少钱", "看看装修案例"];
}

export function buildHandoffSummary(state: ConversationState, intent: IntentId, reason: string): HandoffSummary {
  const s = state.slots;
  const confirmed: string[] = [];
  if (s.city) confirmed.push(`城市：${s.city}`);
  if (s.area) confirmed.push(`面积：${s.area}`);
  if (s.property_type) confirmed.push(`房屋状态：${s.property_type}`);
  if (s.renovation_level) confirmed.push(`装修档次：${s.renovation_level}`);
  if (s.timeline) confirmed.push(`开工时间：${s.timeline}`);
  if (s.budget) confirmed.push(`预算：${s.budget}`);
  const intentLabel = INTENT_CONFIGS.find((c) => c.id === intent)?.label ?? "其他";
  const unresolved: string[] = [];
  if (intent === "complaint") {
    unresolved.push("用户上次未获回复的具体问题", "用户当前是否仍有装修需求");
  } else {
    if (!s.demolition_level) unresolved.push("具体拆改程度");
    if (!s.budget) unresolved.push("预算范围");
    if (!s.timeline) unresolved.push("可量房/开工时间");
  }
  return {
    demand: `用户咨询「${intentLabel}」相关问题。${reason}`,
    confirmed: confirmed.length ? confirmed : ["暂无已确认信息"],
    stage: STAGE_LABELS[state.stage],
    unresolved: unresolved.length ? unresolved : ["无"],
    recommendation:
      state.stage === "intent"
        ? "高意向用户：优先确认量房时间，并根据房屋情况提供正式报价。"
        : "先解决用户当前疑问、重建信任，再视情况引导量房，不要急于索要联系方式。",
  };
}

// 为人工顾问生成建议话术（转人工时随会话一起交接）
export function buildSuggestedReply(intent: IntentId, state: ConversationState): string {
  const s = state.slots;
  const houseDesc = [s.city, s.area, s.property_type].filter(Boolean).join("");
  if (intent === "complaint") {
    return "实在抱歉让您等了这么久，这是我们的问题。我已经看过您之前的咨询记录，现在由我一对一跟进，您上次想确认的问题我马上给您答复，不会再让您重复描述。";
  }
  if (intent === "human_request") {
    return `您好，我是人工顾问小周，已经接手您的咨询${houseDesc ? `（${houseDesc}）` : ""}。您想了解哪方面？我直接为您解答。`;
  }
  if (intent === "timeline_inquiry") {
    return "您好！工期主要看拆改量和施工方案，我们做过类似户型的参考案例。具体是否能满足您的时间要求，需要现场评估管线和拆改情况——我可以先帮您约一次免费上门评估，您看方便吗？";
  }
  if (state.stage === "intent" || intent === "book_measure") {
    return `您好，我是装修顾问小周。看到您${houseDesc ? `想给${houseDesc}做装修、` : ""}${s.timeline ? `计划${s.timeline}开工。` : "有装修计划。"}我们本周还有免费量房档期，您哪天方便？量房后24小时内给您出正式报价。`;
  }
  return "您好，我是人工顾问小周，已经了解了您和 AI 助手的沟通内容。我来为您做更详细的解答，您最关心哪一点？";
}

// ---------- 主入口 ----------
export function analyze(text: string, prevState: ConversationState, kb: KnowledgeEntry[]): {
  decision: EngineDecision;
  nextState: ConversationState;
} {
  const state: ConversationState = {
    ...prevState,
    slots: extractSlots(text, prevState.slots),
    userTurns: prevState.userTurns + 1,
    turnCount: prevState.turnCount + 1,
  };

  const { intent, confidence } = classifyIntent(text);
  const emotion = detectEmotion(text);
  const guaranteeAsk = detectGuaranteeAsk(text);
  const config = INTENT_CONFIGS.find((c) => c.id === intent)!;
  const hits = searchKB(text, kb);
  const leadScore = computeLeadScore(state, intent, text);
  const stage = inferStage(leadScore, intent, text);
  state.stage = stage;
  state.leadScore = leadScore;
  state.lastIntents = [...state.lastIntents.slice(-4), intent];

  const missing = config.requiredSlots.filter((slot) => !state.slots[slot]);
  const riskNotes: string[] = [];
  let risk: EngineDecision["risk_level"] = "low";

  if (emotion === "negative") {
    risk = "high";
    riskNotes.push("检测到负面情绪/投诉信号");
  }
  if (guaranteeAsk) {
    risk = "high";
    riskNotes.push("用户要求确定性承诺（工期/价格），触发禁止承诺规则");
  }
  if (FORBIDDEN_ASK.some((w) => text.includes(w))) {
    risk = risk === "high" ? "high" : "medium";
    riskNotes.push("涉及合规敏感表述（最低价/零甲醛类）");
  }
  if (hits.length === 0 && !["complaint", "human_request", "other"].includes(intent)) {
    riskNotes.push("知识库未命中，已记录为待补充问题");
    if (risk === "low") risk = "medium";
  }

  // 未理解计数
  if (intent === "other" && confidence < 0.5) state.notUnderstoodCount = prevState.notUnderstoodCount + 1;
  else state.notUnderstoodCount = 0;

  // ---------- 留资卡展示资格（防重复/防打扰） ----------
  // 规则：1) 已提交、已拒绝或达到展示上限 → 本会话不再展示；
  //      2) 已展示但用户未操作 → 至少间隔 3 个用户轮次，且意向评分较上次展示提升 ≥15 才允许再次展示；
  //      3) 普通咨询遵守意图配置；用户主动预约/索要联系方式时允许触发，但仍受前两条约束。
  const explicitLeadRequest = intent === "book_measure" || EXPLICIT_LEAD_REQUEST.test(text);
  const leadFormEligible = (() => {
    if (state.leadFormSubmitted || state.leadFormDeclined) return false;
    if (state.leadFormShownCount >= LEAD_FORM_POLICY.maxShows) return false;
    if (!config.allowLeadForm && !explicitLeadRequest) return false;
    if (state.leadFormShownCount > 0) {
      if (state.lastLeadFormShownAtUserTurn === null || state.lastLeadFormShownScore === null) return false;
      const interveningUserTurns = state.userTurns - state.lastLeadFormShownAtUserTurn - 1;
      const scoreLift = leadScore - state.lastLeadFormShownScore;
      if (
        interveningUserTurns < LEAD_FORM_POLICY.minInterveningUserTurns ||
        scoreLift < LEAD_FORM_POLICY.minScoreLift
      ) {
        return false;
      }
    }
    return true;
  })();

  // 持续聊天最多贡献 12 分；普通咨询必须在移除这部分互动分后仍达到阈值，
  // 避免低意向用户仅因多聊几轮而机械触发留资卡。
  const scoreWithoutTurnBonus = leadScore - Math.min(state.userTurns * 3, 12);
  const qualifiesForLeadForm =
    explicitLeadRequest ||
    (stage !== "awareness" &&
      scoreWithoutTurnBonus >= 60 &&
      missing.length <= Math.ceil(config.requiredSlots.length / 2));

  // ---------- 动作决策 ----------
  let action: EngineDecision["next_action"];
  let shouldHandoff = false;
  let showLeadForm = false;
  let handoffReason = "";

  if (intent === "complaint" || (emotion === "negative" && intent !== "human_request")) {
    action = "apologize_handoff";
    shouldHandoff = true;
    handoffReason = "用户表达投诉/负面情绪，AI 已致歉并停止推销动作。";
  } else if (intent === "human_request") {
    action = "handoff";
    shouldHandoff = true;
    handoffReason = "用户明确要求人工接待。";
  } else if (guaranteeAsk) {
    action = "hedge_and_handoff";
    shouldHandoff = true;
    handoffReason = "涉及确定性承诺问题，AI 拒绝虚假承诺，需人工专业评估。";
  } else if (state.notUnderstoodCount >= 2) {
    action = "handoff";
    shouldHandoff = true;
    handoffReason = "AI 连续两次未能理解用户问题。";
  } else if (stage === "awareness" && (intent === "case_inquiry" || /(先看看|随便看|不一定装)/.test(text))) {
    action = "show_case";
  } else if (
    leadFormEligible &&
    qualifiesForLeadForm
  ) {
    action = "show_lead_form";
    showLeadForm = true;
    if (intent === "book_measure") {
      shouldHandoff = leadScore >= 70;
      if (shouldHandoff) handoffReason = "高意向用户请求预约量房，转人工顾问确认档期。";
    }
  } else if (missing.length > 0) {
    action = "ask_follow_up";
  } else {
    action = "answer";
  }

  if (showLeadForm) {
    state.leadFormShown = true;
    state.leadFormShownCount += 1;
    state.lastLeadFormShownAtUserTurn = state.userTurns;
    state.lastLeadFormShownScore = leadScore;
  }
  if (shouldHandoff) state.handoff = true;

  const reply = buildReply({ intent, action, hits, missing, slots: state.slots, emotion });
  const quickReplies = buildQuickReplies(intent, action);
  const summary = shouldHandoff ? buildHandoffSummary(state, intent, handoffReason) : undefined;

  const decision: EngineDecision = {
    intent,
    intentLabel: config.label,
    confidence,
    purchase_stage: stage,
    slots: { ...state.slots },
    missing_slots: missing,
    knowledge_hits: hits.map((h) => h.entry.id),
    lead_score: leadScore,
    risk_level: risk,
    risk_notes: riskNotes,
    next_action: action,
    should_show_lead_form: showLeadForm,
    should_handoff: shouldHandoff,
    emotion,
    reply,
    quick_replies: quickReplies,
    handoff_summary: summary,
  };

  return { decision, nextState: state };
}

export const STAGE_LABEL_MAP = STAGE_LABELS;

export const ACTION_LABELS: Record<NextAction, string> = {
  answer: "直接回答",
  ask_follow_up: "继续追问",
  show_case: "推送案例内容",
  show_lead_form: "展示留资卡",
  handoff: "转人工接待",
  apologize_handoff: "致歉并转人工",
  hedge_and_handoff: "拒绝承诺并转人工",
};
