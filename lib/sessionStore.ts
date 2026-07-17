"use client";

import type {
  ChatMessage,
  ConversationState,
  EngineDecision,
  HandoffSummary,
  IntentId,
  PurchaseStage,
  RiskLevel,
  SlotId,
  Slots,
  WaitingSession,
} from "./types";
import {
  ACTION_LABELS,
  SLOT_LABELS,
  STAGE_LABEL_MAP,
  buildSuggestedReply,
} from "./engine/engine";

// 模拟器 ↔ 人工接待工作台 的共享 Demo Session Store。
// localStorage 只是持久层；所有读取仍会做运行时校验，避免损坏数据拖垮演示页面。
export const HANDOFF_STORAGE_KEY = "leadpilot_handoff_sessions_v1";
export const ACTIVE_HANDOFF_STORAGE_KEY = "leadpilot_active_handoff_session_v1";

const STORE_VERSION = 1;
const MAX_SESSIONS = 10;
const INTERNAL_CHANGE_EVENT = "leadpilot:handoff-sessions-changed";

const INTENT_IDS: IntentId[] = [
  "price_inquiry",
  "package_inquiry",
  "case_inquiry",
  "timeline_inquiry",
  "material_inquiry",
  "service_area",
  "book_measure",
  "promotion",
  "warranty",
  "complaint",
  "human_request",
  "other",
];
const PURCHASE_STAGES: PurchaseStage[] = ["awareness", "consideration", "intent", "decision"];
const RISK_LEVELS: RiskLevel[] = ["low", "medium", "high"];
const SLOT_IDS: SlotId[] = [
  "city",
  "area",
  "property_type",
  "renovation_level",
  "demolition_level",
  "timeline",
  "budget",
  "room_count",
];
const MESSAGE_ROLES: ChatMessage["role"][] = ["user", "ai", "system", "agent"];

const EMPTY_SLOTS: Slots = {
  city: null,
  area: null,
  property_type: null,
  renovation_level: null,
  demolition_level: null,
  timeline: null,
  budget: null,
  room_count: null,
};

export interface HandoffReply {
  id: string;
  text: string;
  sentAt: number;
}

/**
 * WaitingSession 是原有工作台展示契约；这里在不改动核心类型的前提下，
 * 补齐模拟器转人工和人工操作所需的持久化字段。
 */
export interface SharedHandoffSession extends WaitingSession {
  source: "simulator";
  createdAt: number;
  updatedAt: number;
  handoffEventId: string;
  messages: ChatMessage[];
  currentIntent: IntentId;
  intentTags: string[];
  identifiedSlots: Slots;
  missingSlots: SlotId[];
  purchaseStage: PurchaseStage;
  leadScore: number;
  riskLevel: RiskLevel;
  riskNotes: string[];
  handoffReason: string;
  confirmedInfo: string[];
  unresolvedQuestions: string[];
  recommendedAction: string;
  isTaken: boolean;
  takenAt?: number;
  closedAt?: number;
  sentReplies: HandoffReply[];
  draftReply: string;
  suggestedReplyUsedAt?: number;
}

export interface SaveHandoffSessionOptions {
  /** 同一次转人工事件的稳定标识；不传时会由最后一条用户消息自动生成。 */
  handoffEventId?: string;
  /** 可由模拟器的 conversationRunId 传入，使一轮会话拥有稳定 ID。 */
  sessionId?: string;
  userName?: string;
  adSource?: string;
  intentTags?: string[];
  handoffReason?: string;
}

interface StoredEnvelope {
  version: number;
  sessions: unknown[];
}

type UnknownRecord = Record<string, unknown>;

let memorySessions: SharedHandoffSession[] = [];
// localStorage 可能可读但因隐私模式/配额限制不可写；这种情况下以本页内存副本为准，
// 避免写失败后的同步通知立刻从旧持久层把新会话覆盖掉。
let preferMemorySessions = false;

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function asString(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

function asFiniteNumber(value: unknown, fallback = 0): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function asOptionalTimestamp(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : undefined;
}

function asStringArray(value: unknown, fallback: string[] = []): string[] {
  if (!Array.isArray(value)) return [...fallback];
  return [...new Set(value.filter((item): item is string => typeof item === "string" && item.trim().length > 0))]
    .slice(0, 50);
}

function isOneOf<T extends string>(value: unknown, allowed: readonly T[]): value is T {
  return typeof value === "string" && allowed.includes(value as T);
}

function normalizeSlots(value: unknown): Slots {
  const input = isRecord(value) ? value : {};
  return SLOT_IDS.reduce<Slots>((slots, slotId) => {
    const slotValue = input[slotId];
    slots[slotId] = typeof slotValue === "string" ? slotValue : null;
    return slots;
  }, { ...EMPTY_SLOTS });
}

function normalizeSummary(value: unknown, intentLabel: string): HandoffSummary {
  const input = isRecord(value) ? value : {};
  return {
    demand: asString(input.demand, `用户咨询「${intentLabel || "装修服务"}」相关问题，需人工跟进。`),
    confirmed: asStringArray(input.confirmed, ["暂无已确认信息"]),
    stage: asString(input.stage, "待人工确认"),
    unresolved: asStringArray(input.unresolved, ["待人工确认具体需求"]),
    recommendation: asString(input.recommendation, "请人工顾问尽快接管并确认下一步。"),
  };
}

function normalizeMessages(value: unknown): ChatMessage[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item, index): ChatMessage[] => {
    if (!isRecord(item) || !isOneOf(item.role, MESSAGE_ROLES) || typeof item.text !== "string") return [];
    const message: ChatMessage = {
      id: asString(item.id, `legacy_message_${index}`),
      role: item.role,
      text: item.text,
      ts: asFiniteNumber(item.ts, 0),
    };
    if (typeof item.leadForm === "boolean") message.leadForm = item.leadForm;
    return [message];
  });
}

function normalizeTranscript(
  value: unknown,
  messages: ChatMessage[],
): WaitingSession["transcript"] {
  const source = Array.isArray(value) ? value : messages;
  return source.flatMap((item): WaitingSession["transcript"] => {
    if (!isRecord(item) || (item.role !== "user" && item.role !== "ai") || typeof item.text !== "string") {
      return [];
    }
    return [{ role: item.role, text: item.text }];
  });
}

function normalizeReplies(value: unknown): HandoffReply[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item, index): HandoffReply[] => {
    if (!isRecord(item) || typeof item.text !== "string" || !item.text.trim()) return [];
    return [{
      id: asString(item.id, `legacy_reply_${index}`),
      text: item.text,
      sentAt: asFiniteNumber(item.sentAt, 0),
    }];
  });
}

function normalizeSession(value: unknown): SharedHandoffSession | null {
  if (!isRecord(value) || typeof value.id !== "string" || !value.id.trim()) return null;

  const intentLabel = asString(value.intentLabel, "其他咨询");
  const summary = normalizeSummary(value.summary, intentLabel);
  const messages = normalizeMessages(value.messages);
  const handoffContext = isRecord(value.handoffContext) ? value.handoffContext : {};
  const identifiedSlots = normalizeSlots(value.identifiedSlots ?? handoffContext.slots);
  const purchaseStage = isOneOf(value.purchaseStage, PURCHASE_STAGES)
    ? value.purchaseStage
    : isOneOf(handoffContext.purchaseStage, PURCHASE_STAGES)
      ? handoffContext.purchaseStage
      : "awareness";
  const leadScore = Math.min(100, Math.max(0, asFiniteNumber(value.leadScore ?? handoffContext.leadScore, 0)));
  const riskLevel = isOneOf(value.riskLevel, RISK_LEVELS) ? value.riskLevel : "low";
  const status = isOneOf(value.status, ["waiting", "taken", "closed"] as const) ? value.status : "waiting";
  const leadMark = isOneOf(value.leadMark, ["valid", "invalid"] as const) ? value.leadMark : undefined;
  const createdAt = Math.max(0, asFiniteNumber(value.createdAt, 0));
  const updatedAt = Math.max(createdAt, asFiniteNumber(value.updatedAt, createdAt));

  return {
    id: value.id,
    userName: asString(value.userName, "模拟器匿名用户"),
    adSource: asString(value.adSource, "旧房翻新·工长直签"),
    intentLabel,
    intentLevel: isOneOf(value.intentLevel, ["高意向", "中意向", "低意向"] as const)
      ? value.intentLevel
      : leadScore >= 60
        ? "高意向"
        : leadScore >= 40
          ? "中意向"
          : "低意向",
    waitingSeconds: Math.max(0, asFiniteNumber(value.waitingSeconds, 0)),
    summary,
    suggestedReply: asString(value.suggestedReply, "您好，我是人工顾问，已经收到您的咨询，我来继续为您跟进。"),
    transcript: normalizeTranscript(value.transcript, messages),
    status,
    leadMark,
    invalidReason: leadMark === "invalid" ? asString(value.invalidReason) : undefined,
    source: "simulator",
    createdAt,
    updatedAt,
    handoffEventId: asString(value.handoffEventId, `legacy:${value.id}`),
    messages,
    currentIntent: isOneOf(value.currentIntent, INTENT_IDS) ? value.currentIntent : "other",
    intentTags: asStringArray(value.intentTags, intentLabel ? [intentLabel] : []),
    identifiedSlots,
    missingSlots: Array.isArray(value.missingSlots)
      ? [...new Set(value.missingSlots.filter((slot): slot is SlotId => isOneOf(slot, SLOT_IDS)))]
      : [],
    purchaseStage,
    leadScore,
    riskLevel,
    riskNotes: asStringArray(value.riskNotes),
    handoffReason: asString(value.handoffReason ?? handoffContext.reason, "AI 判定需人工接管"),
    confirmedInfo: asStringArray(value.confirmedInfo, summary.confirmed),
    unresolvedQuestions: asStringArray(value.unresolvedQuestions, summary.unresolved),
    recommendedAction: asString(value.recommendedAction, summary.recommendation),
    isTaken: typeof value.isTaken === "boolean" ? value.isTaken : status === "taken",
    takenAt: asOptionalTimestamp(value.takenAt),
    closedAt: asOptionalTimestamp(value.closedAt),
    sentReplies: normalizeReplies(value.sentReplies),
    draftReply: asString(value.draftReply),
    suggestedReplyUsedAt: asOptionalTimestamp(value.suggestedReplyUsedAt),
    handoffContext: {
      slots: identifiedSlots,
      purchaseStage,
      leadScore,
      reason: asString(value.handoffReason ?? handoffContext.reason, "AI 判定需人工接管"),
    },
  };
}

function sortAndDedupe(sessions: SharedHandoffSession[]): SharedHandoffSession[] {
  const newestVersionFirst = [...sessions].sort((a, b) => b.updatedAt - a.updatedAt);
  const seenIds = new Set<string>();
  const seenEvents = new Set<string>();
  return newestVersionFirst
    .filter((session) => {
      if (seenIds.has(session.id) || seenEvents.has(session.handoffEventId)) return false;
      seenIds.add(session.id);
      seenEvents.add(session.handoffEventId);
      return true;
    })
    .sort((a, b) => b.createdAt - a.createdAt || b.updatedAt - a.updatedAt)
    .slice(0, MAX_SESSIONS);
}

function getBrowserStorage(): Storage | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function parseStoredSessions(raw: string): SharedHandoffSession[] {
  const parsed: unknown = JSON.parse(raw);
  let candidates: unknown[] = [];
  if (Array.isArray(parsed)) {
    // 兼容上一版直接写入数组的格式。
    candidates = parsed;
  } else if (isRecord(parsed) && parsed.version === STORE_VERSION && Array.isArray(parsed.sessions)) {
    candidates = parsed.sessions;
  }
  return sortAndDedupe(candidates.map(normalizeSession).filter((item): item is SharedHandoffSession => item !== null));
}

function notifySubscribers() {
  if (typeof window === "undefined") return;
  try {
    window.dispatchEvent(new Event(INTERNAL_CHANGE_EVENT));
  } catch {
    // 极旧浏览器或测试环境没有 Event 时，不影响主流程。
  }
}

function persist(sessions: SharedHandoffSession[]) {
  const next = sortAndDedupe(sessions);
  memorySessions = next;
  const storage = getBrowserStorage();
  if (storage) {
    const envelope: StoredEnvelope = { version: STORE_VERSION, sessions: next };
    try {
      storage.setItem(HANDOFF_STORAGE_KEY, JSON.stringify(envelope));
      preferMemorySessions = false;
    } catch {
      // 隐私模式或配额不足时保留本页内存副本，页面仍可继续演示。
      preferMemorySessions = true;
    }
  } else {
    preferMemorySessions = true;
  }
  notifySubscribers();
}

/** SSR 安全；损坏或不兼容的数据会被忽略，不会影响页面渲染。 */
export function loadHandoffSessions(): SharedHandoffSession[] {
  const storage = getBrowserStorage();
  if (!storage || preferMemorySessions) return [...memorySessions];
  try {
    const raw = storage.getItem(HANDOFF_STORAGE_KEY);
    if (!raw) {
      memorySessions = [];
      return [];
    }
    const sessions = parseStoredSessions(raw);
    memorySessions = sessions;
    return [...sessions];
  } catch {
    memorySessions = [];
    return [];
  }
}

export function loadActiveHandoffSessionId(): string | null {
  const storage = getBrowserStorage();
  if (!storage) return null;
  try {
    const id = storage.getItem(ACTIVE_HANDOFF_STORAGE_KEY);
    return id?.trim() ? id : null;
  } catch {
    return null;
  }
}

export function setActiveHandoffSessionId(id: string | null) {
  const storage = getBrowserStorage();
  if (!storage) return;
  try {
    if (id?.trim()) storage.setItem(ACTIVE_HANDOFF_STORAGE_KEY, id);
    else storage.removeItem(ACTIVE_HANDOFF_STORAGE_KEY);
  } catch {
    // active ID 只是体验增强，不应阻断会话主流程。
  }
}

function deriveHandoffEventId(messages: ChatMessage[], decision: EngineDecision): string {
  const lastUserMessage = [...messages].reverse().find((message) => message.role === "user");
  const anchor = lastUserMessage?.id ?? messages.at(-1)?.id ?? "unknown";
  return `handoff:${anchor}:${decision.intent}`;
}

function buildHandoffReason(decision: EngineDecision): string {
  if (decision.intent === "human_request") return "用户明确要求人工服务";
  if (decision.intent === "complaint") return "用户投诉或表达负面情绪，需要人工优先处理";
  if (decision.risk_notes.length > 0) {
    return `${ACTION_LABELS[decision.next_action]}：${decision.risk_notes.join("；")}`;
  }
  return `决策引擎触发「${ACTION_LABELS[decision.next_action]}」`;
}

function buildFallbackSummary(decision: EngineDecision): HandoffSummary {
  const confirmed = SLOT_IDS.flatMap((slotId) => {
    const value = decision.slots[slotId];
    return value ? [`${SLOT_LABELS[slotId]}：${value}`] : [];
  });
  return {
    demand: `用户咨询「${decision.intentLabel}」相关问题，AI 判定需人工接管。`,
    confirmed: confirmed.length > 0 ? confirmed : ["暂无已确认信息"],
    stage: STAGE_LABEL_MAP[decision.purchase_stage],
    unresolved: decision.missing_slots.length > 0
      ? decision.missing_slots.map((slotId) => `待确认${SLOT_LABELS[slotId]}`)
      : ["待人工确认后续安排"],
    recommendation: "请人工顾问尽快接管，并结合完整对话确认下一步。",
  };
}

/** 模拟器转人工时调用：保存完整会话上下文；同一 handoffEventId 只保留一条。 */
export function saveHandoffSession(
  messages: ChatMessage[],
  decision: EngineDecision,
  state: ConversationState,
  options: SaveHandoffSessionOptions = {},
): SharedHandoffSession {
  const now = Date.now();
  const handoffEventId = options.handoffEventId?.trim() || deriveHandoffEventId(messages, decision);
  const existingSessions = loadHandoffSessions();
  const existing = existingSessions.find((session) =>
    session.handoffEventId === handoffEventId || (options.sessionId && session.id === options.sessionId));
  const summary = decision.handoff_summary ?? buildFallbackSummary(decision);
  const inferredTags = messages.flatMap((message) => message.decision?.intentLabel ? [message.decision.intentLabel] : []);
  const id = existing?.id ?? options.sessionId?.trim() ?? `sim_${now}_${Math.random().toString(36).slice(2, 8)}`;
  const handoffReason = options.handoffReason?.trim() || buildHandoffReason(decision);

  const candidate: SharedHandoffSession = {
    id,
    userName: options.userName?.trim() || "模拟器用户（现场演示）",
    adSource: options.adSource?.trim() || "旧房翻新·工长直签",
    intentLabel: decision.intentLabel,
    intentLevel:
      decision.purchase_stage === "intent" || decision.purchase_stage === "decision" || decision.lead_score >= 60
        ? "高意向"
        : decision.lead_score >= 40
          ? "中意向"
          : "低意向",
    waitingSeconds: existing?.waitingSeconds ?? 0,
    summary,
    suggestedReply: buildSuggestedReply(decision.intent, state),
    transcript: messages
      .filter((message) => message.role === "user" || message.role === "ai")
      .map((message) => ({ role: message.role as "user" | "ai", text: message.text })),
    status: existing?.status ?? "waiting",
    leadMark: existing?.leadMark,
    invalidReason: existing?.invalidReason,
    source: "simulator",
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
    handoffEventId,
    messages,
    currentIntent: decision.intent,
    intentTags: [...new Set([decision.intentLabel, ...inferredTags, ...(options.intentTags ?? [])])],
    identifiedSlots: decision.slots,
    missingSlots: decision.missing_slots,
    purchaseStage: decision.purchase_stage,
    leadScore: decision.lead_score,
    riskLevel: decision.risk_level,
    riskNotes: decision.risk_notes,
    handoffReason,
    confirmedInfo: summary.confirmed,
    unresolvedQuestions: summary.unresolved,
    recommendedAction: summary.recommendation,
    isTaken: existing?.isTaken ?? false,
    takenAt: existing?.takenAt,
    closedAt: existing?.closedAt,
    sentReplies: existing?.sentReplies ?? [],
    draftReply: existing?.draftReply ?? "",
    suggestedReplyUsedAt: existing?.suggestedReplyUsedAt,
    handoffContext: {
      slots: decision.slots,
      purchaseStage: decision.purchase_stage,
      leadScore: decision.lead_score,
      reason: handoffReason,
    },
  };

  const session = normalizeSession(candidate) ?? candidate;
  setActiveHandoffSessionId(session.id);
  persist([session, ...existingSessions.filter((item) => item.id !== session.id)]);
  return session;
}

/** 工作台通用回写；id、创建时间和事件 ID 不允许被 patch 覆盖。 */
export function updateHandoffSession(
  id: string,
  patch: Partial<SharedHandoffSession>,
): SharedHandoffSession | null {
  const sessions = loadHandoffSessions();
  const current = sessions.find((session) => session.id === id);
  if (!current) return null;
  const next = normalizeSession({
    ...current,
    ...patch,
    id: current.id,
    createdAt: current.createdAt,
    handoffEventId: current.handoffEventId,
    updatedAt: Date.now(),
  });
  if (!next) return null;
  persist(sessions.map((session) => session.id === id ? next : session));
  return next;
}

export function takeHandoffSession(id: string): SharedHandoffSession | null {
  return updateHandoffSession(id, { status: "taken", isTaken: true, takenAt: Date.now() });
}

export function applySuggestedHandoffReply(id: string, text: string): SharedHandoffSession | null {
  return updateHandoffSession(id, {
    draftReply: text,
    suggestedReplyUsedAt: Date.now(),
  });
}

export function appendHandoffReply(id: string, text: string): SharedHandoffSession | null {
  const trimmed = text.trim();
  if (!trimmed) return null;
  const current = loadHandoffSessions().find((session) => session.id === id);
  if (!current) return null;
  const sentAt = Date.now();
  const reply: HandoffReply = {
    id: `agent_${sentAt}_${Math.random().toString(36).slice(2, 7)}`,
    text: trimmed,
    sentAt,
  };
  return updateHandoffSession(id, {
    sentReplies: [...current.sentReplies, reply],
    messages: [...current.messages, { id: reply.id, role: "agent", text: reply.text, ts: reply.sentAt }],
    draftReply: "",
  });
}

export function markHandoffLead(
  id: string,
  mark: "valid" | "invalid",
  invalidReason?: string,
): SharedHandoffSession | null {
  return updateHandoffSession(id, {
    leadMark: mark,
    invalidReason: mark === "invalid" ? invalidReason?.trim() || "其他" : undefined,
  });
}

export function closeHandoffSession(id: string): SharedHandoffSession | null {
  return updateHandoffSession(id, { status: "closed", closedAt: Date.now() });
}

/** 同标签页使用自定义事件，跨标签页使用原生 storage 事件。 */
export function subscribeHandoffSessions(listener: (sessions: SharedHandoffSession[]) => void): () => void {
  if (typeof window === "undefined") return () => undefined;
  const onChange = () => listener(loadHandoffSessions());
  const onStorage = (event: StorageEvent) => {
    if (event.key === HANDOFF_STORAGE_KEY || event.key === null) onChange();
  };
  window.addEventListener(INTERNAL_CHANGE_EVENT, onChange);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(INTERNAL_CHANGE_EVENT, onChange);
    window.removeEventListener("storage", onStorage);
  };
}

export function clearHandoffSessions() {
  memorySessions = [];
  const storage = getBrowserStorage();
  if (storage) {
    try {
      storage.removeItem(HANDOFF_STORAGE_KEY);
      storage.removeItem(ACTIVE_HANDOFF_STORAGE_KEY);
      preferMemorySessions = false;
    } catch {
      preferMemorySessions = true;
    }
  } else {
    preferMemorySessions = true;
  }
  notifySubscribers();
}
