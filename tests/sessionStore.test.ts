import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { initialState } from "../lib/engine/engine";
import {
  ACTIVE_HANDOFF_STORAGE_KEY,
  HANDOFF_STORAGE_KEY,
  appendHandoffReply,
  clearHandoffSessions,
  closeHandoffSession,
  loadHandoffSessions,
  markHandoffLead,
  saveHandoffSession,
  subscribeHandoffSessions,
  takeHandoffSession,
  updateHandoffSession,
} from "../lib/sessionStore";
import type { ChatMessage, EngineDecision } from "../lib/types";

class MemoryStorage implements Storage {
  private values = new Map<string, string>();

  get length() {
    return this.values.size;
  }

  clear() {
    this.values.clear();
  }

  getItem(key: string) {
    return this.values.get(key) ?? null;
  }

  key(index: number) {
    return [...this.values.keys()][index] ?? null;
  }

  removeItem(key: string) {
    this.values.delete(key);
  }

  setItem(key: string, value: string) {
    this.values.set(key, value);
  }
}

const MESSAGES: ChatMessage[] = [
  { id: "welcome", role: "ai", text: "您好，请问有什么可以帮您？", ts: 1 },
  { id: "user-handoff", role: "user", text: "我不想再等了，请转人工。", ts: 2 },
  { id: "ai-handoff", role: "ai", text: "已为您转接人工顾问。", ts: 3 },
  { id: "system-handoff", role: "system", text: "已转人工", ts: 4 },
];

function decision(overrides: Partial<EngineDecision> = {}): EngineDecision {
  return {
    intent: "complaint",
    intentLabel: "投诉",
    confidence: 0.98,
    purchase_stage: "consideration",
    slots: {
      city: "北京",
      area: null,
      property_type: "旧房",
      renovation_level: null,
      demolition_level: null,
      timeline: null,
      budget: null,
      room_count: null,
    },
    missing_slots: [],
    knowledge_hits: [],
    lead_score: 52,
    risk_level: "high",
    risk_notes: ["用户表达明显不满"],
    next_action: "apologize_handoff",
    should_show_lead_form: false,
    should_handoff: true,
    emotion: "negative",
    reply: "抱歉让您久等了，马上为您转人工。",
    quick_replies: [],
    handoff_summary: {
      demand: "用户因等待时间过长而投诉。",
      confirmed: ["城市：北京", "房屋状态：旧房"],
      stage: "需求确认中",
      unresolved: ["原咨询问题"],
      recommendation: "先致歉，再解决遗留问题。",
    },
    ...overrides,
  };
}

describe("sessionStore", () => {
  let storage: MemoryStorage;
  let dispatchWindowEvent: (event: Event) => boolean;

  beforeEach(() => {
    storage = new MemoryStorage();
    const listeners = new Map<string, Set<EventListenerOrEventListenerObject>>();
    const addEventListener = (type: string, listener: EventListenerOrEventListenerObject) => {
      const registered = listeners.get(type) ?? new Set<EventListenerOrEventListenerObject>();
      registered.add(listener);
      listeners.set(type, registered);
    };
    const removeEventListener = (type: string, listener: EventListenerOrEventListenerObject) => {
      listeners.get(type)?.delete(listener);
    };
    dispatchWindowEvent = (event: Event) => {
      for (const listener of listeners.get(event.type) ?? []) {
        if (typeof listener === "function") listener(event);
        else listener.handleEvent(event);
      }
      return true;
    };
    vi.stubGlobal("window", {
      localStorage: storage,
      addEventListener,
      removeEventListener,
      dispatchEvent: dispatchWindowEvent,
    });
    clearHandoffSessions();
  });

  afterEach(() => {
    clearHandoffSessions();
    vi.unstubAllGlobals();
  });

  it("在 SSR 环境中读取、更新和清理均不会访问 window", () => {
    vi.stubGlobal("window", undefined);

    expect(loadHandoffSessions()).toEqual([]);
    expect(updateHandoffSession("missing", { status: "taken" })).toBeNull();
    expect(() => clearHandoffSessions()).not.toThrow();
  });

  it("按稳定 session/event ID upsert，同一接管事件不会产生重复会话", () => {
    const state = initialState();
    const options = { sessionId: "conversation-7", handoffEventId: "run-7:user-handoff" };
    const first = saveHandoffSession(MESSAGES, decision(), state, options);
    const second = saveHandoffSession(MESSAGES, decision({ lead_score: 78 }), state, options);

    expect(second.id).toBe(first.id);
    expect(loadHandoffSessions()).toHaveLength(1);
    expect(loadHandoffSessions()[0]).toMatchObject({
      id: "conversation-7",
      handoffEventId: "run-7:user-handoff",
      leadScore: 78,
      source: "simulator",
    });
    expect(storage.getItem(ACTIVE_HANDOFF_STORAGE_KEY)).toBe("conversation-7");

    const envelope = JSON.parse(storage.getItem(HANDOFF_STORAGE_KEY) ?? "null") as {
      version: number;
      sessions: unknown[];
    };
    expect(envelope.version).toBe(1);
    expect(envelope.sessions).toHaveLength(1);
  });

  it("持久化接管、草稿、人工回复、无效原因和结束状态", () => {
    const session = saveHandoffSession(MESSAGES, decision(), initialState(), {
      sessionId: "conversation-actions",
      handoffEventId: "run-actions:user-handoff",
    });

    takeHandoffSession(session.id);
    updateHandoffSession(session.id, {
      draftReply: "先致歉，再确认问题",
      suggestedReplyUsedAt: 1234,
    });
    appendHandoffReply(session.id, "真的很抱歉，我现在马上帮您处理。");
    markHandoffLead(session.id, "invalid", "非本人咨询/误触");
    closeHandoffSession(session.id);

    const restored = loadHandoffSessions()[0];
    expect(restored).toMatchObject({
      status: "closed",
      isTaken: true,
      leadMark: "invalid",
      invalidReason: "非本人咨询/误触",
      draftReply: "",
      suggestedReplyUsedAt: 1234,
    });
    expect(restored.sentReplies.map((reply) => reply.text)).toEqual([
      "真的很抱歉，我现在马上帮您处理。",
    ]);
    expect(restored.messages.at(-1)).toMatchObject({
      role: "agent",
      text: "真的很抱歉，我现在马上帮您处理。",
    });
    expect(restored.closedAt).toBeTypeOf("number");
  });

  it("兼容旧数组格式，并过滤损坏数据和重复事件", () => {
    const session = saveHandoffSession(MESSAGES, decision(), initialState(), {
      sessionId: "legacy-session",
      handoffEventId: "legacy-event",
    });
    storage.setItem(HANDOFF_STORAGE_KEY, JSON.stringify([
      session,
      { ...session, id: "duplicate", updatedAt: session.updatedAt - 1 },
      { id: 42, status: "waiting" },
      null,
    ]));

    const restored = loadHandoffSessions();
    expect(restored).toHaveLength(1);
    expect(restored[0].id).toBe("legacy-session");
    expect(restored[0].messages.map((message) => message.role)).toEqual(["ai", "user", "ai", "system"]);
  });

  it("localStorage 可读但不可写时保留内存副本和后续人工操作", () => {
    const listener = vi.fn();
    const unsubscribe = subscribeHandoffSessions(listener);
    vi.spyOn(storage, "setItem").mockImplementation(() => {
      throw new Error("QuotaExceededError");
    });

    const saved = saveHandoffSession(MESSAGES, decision(), initialState(), {
      sessionId: "memory-fallback",
      handoffEventId: "memory-fallback:event",
    });
    expect(loadHandoffSessions()).toEqual([
      expect.objectContaining({ id: saved.id, status: "waiting" }),
    ]);
    expect(listener).toHaveBeenLastCalledWith([
      expect.objectContaining({ id: saved.id }),
    ]);

    takeHandoffSession(saved.id);
    expect(loadHandoffSessions()[0]).toMatchObject({
      id: saved.id,
      status: "taken",
      isTaken: true,
    });
    unsubscribe();
  });

  it("通过页内事件和原生 storage 事件同步订阅者", () => {
    const listener = vi.fn();
    const unsubscribe = subscribeHandoffSessions(listener);

    saveHandoffSession(MESSAGES, decision(), initialState(), {
      sessionId: "sync-session",
      handoffEventId: "sync-event",
    });
    expect(listener).toHaveBeenLastCalledWith([
      expect.objectContaining({ id: "sync-session" }),
    ]);

    const callsAfterSave = listener.mock.calls.length;
    dispatchWindowEvent({ type: "storage", key: HANDOFF_STORAGE_KEY } as StorageEvent);
    expect(listener).toHaveBeenCalledTimes(callsAfterSave + 1);

    unsubscribe();
    updateHandoffSession("sync-session", { status: "taken" });
    expect(listener).toHaveBeenCalledTimes(callsAfterSave + 1);
  });
});
