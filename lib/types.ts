// LeadPilot 核心类型定义

export type IntentId =
  | "price_inquiry"
  | "package_inquiry"
  | "case_inquiry"
  | "timeline_inquiry"
  | "material_inquiry"
  | "service_area"
  | "book_measure"
  | "promotion"
  | "warranty"
  | "complaint"
  | "human_request"
  | "other";

export type PurchaseStage = "awareness" | "consideration" | "intent" | "decision";

export type RiskLevel = "low" | "medium" | "high";

export type NextAction =
  | "answer"
  | "ask_follow_up"
  | "show_case"
  | "show_lead_form"
  | "handoff"
  | "apologize_handoff"
  | "hedge_and_handoff";

export type SlotId =
  | "city"
  | "area"
  | "property_type"
  | "renovation_level"
  | "demolition_level"
  | "timeline"
  | "budget"
  | "room_count";

export interface Slots {
  city: string | null;
  area: string | null;
  property_type: string | null;
  renovation_level: string | null;
  demolition_level: string | null;
  timeline: string | null;
  budget: string | null;
  room_count: string | null;
}

export interface KnowledgeEntry {
  id: string;
  category: KnowledgeCategory;
  title: string;
  content: string;
  keywords: string[];
  status: "active" | "pending" | "expired";
  source: string;
  validUntil: string | null; // ISO date or null=长期有效
  isForbiddenRule?: boolean; // 禁止承诺类知识
}

export type KnowledgeCategory =
  | "商家介绍"
  | "服务城市"
  | "套餐与价格"
  | "装修流程"
  | "工期说明"
  | "材料与品牌"
  | "售后保障"
  | "当前优惠"
  | "装修案例"
  | "常见问题"
  | "禁止承诺"
  | "人工接管规则";

export interface EngineDecision {
  intent: IntentId;
  intentLabel: string;
  confidence: number;
  purchase_stage: PurchaseStage;
  slots: Slots;
  missing_slots: SlotId[];
  knowledge_hits: string[]; // KB entry ids
  lead_score: number; // 0-100
  risk_level: RiskLevel;
  risk_notes: string[];
  next_action: NextAction;
  should_show_lead_form: boolean;
  should_handoff: boolean;
  emotion: "neutral" | "positive" | "negative";
  reply: string;
  quick_replies: string[];
  handoff_summary?: HandoffSummary;
}

export interface HandoffSummary {
  demand: string;
  confirmed: string[];
  stage: string;
  unresolved: string[];
  recommendation: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "ai" | "system" | "agent";
  text: string;
  ts: number;
  leadForm?: boolean; // 该消息附带留资卡
  decision?: EngineDecision;
}

export interface ConversationState {
  slots: Slots;
  turnCount: number;
  userTurns: number;
  stage: PurchaseStage;
  leadScore: number;
  /** 本会话是否曾展示过留资卡 */
  leadFormShown: boolean;
  /** 本会话累计展示留资卡的次数 */
  leadFormShownCount: number;
  /** 上次展示留资卡时的用户轮次（从 1 开始；未展示过为 null） */
  lastLeadFormShownAtUserTurn: number | null;
  /** 上次展示留资卡时的意向评分 */
  lastLeadFormShownScore: number | null;
  leadFormSubmitted: boolean;
  leadFormDeclined: boolean;
  handoff: boolean;
  notUnderstoodCount: number;
  lastIntents: IntentId[];
}

export interface IntentConfig {
  id: IntentId;
  label: string;
  description: string;
  examples: string[];
  requiredSlots: SlotId[];
  optionalSlots: SlotId[];
  strategy: string;
  allowLeadForm: boolean;
  allowAutoReply: boolean;
  needHandoff: boolean;
  riskLevel: RiskLevel;
}

export interface DemoScenario {
  id: string;
  label: string;
  tag: string;
  description: string;
  firstMessage: string;
  expectation: string;
}

export interface WaitingSession {
  id: string;
  userName: string;
  adSource: string;
  intentLabel: string;
  intentLevel: "高意向" | "中意向" | "低意向";
  waitingSeconds: number;
  summary: HandoffSummary;
  suggestedReply: string;
  transcript: { role: "user" | "ai"; text: string }[];
  status: "waiting" | "taken" | "closed";
  leadMark?: "valid" | "invalid";
  invalidReason?: string;
  /** 会话来源：simulator=从模拟器转入（localStorage 持久化），mock=预置演示数据 */
  source?: "simulator" | "mock";
  createdAt?: number;
  /** 转人工时的结构化上下文（来自决策引擎） */
  handoffContext?: {
    slots: Slots;
    purchaseStage: PurchaseStage;
    leadScore: number;
    reason: string;
  };
}
