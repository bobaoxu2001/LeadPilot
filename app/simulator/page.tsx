"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Badge, Button, Card } from "@/components/ui";
import { useKB } from "@/lib/useKB";
import {
  ACTION_LABELS,
  STAGE_LABEL_MAP,
  SLOT_LABELS,
  analyze,
  initialState,
} from "@/lib/engine/engine";
import { DEMO_SCENARIOS } from "@/lib/data/mock";
import { INTENT_CONFIGS } from "@/lib/data/intents-config";
import { saveHandoffSession } from "@/lib/sessionStore";
import type { ChatMessage, ConversationState, EngineDecision, SlotId } from "@/lib/types";
import {
  RotateCcw,
  Send,
  Sparkles,
  User,
  Headset,
  ShieldAlert,
  CheckCircle2,
  Megaphone,
  Store,
  MapPin,
  Target,
} from "lucide-react";

let idSeq = 0;
const nextId = () => `m${Date.now()}_${idSeq++}`;
const now = () => Date.now();
const nextConversationId = (runId: number) =>
  `sim_run_${runId}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

const WELCOME =
  "您好，欢迎咨询安居焕新家装！我是 AI 装修顾问。您可以直接告诉我房子的城市、面积和状态（新房/旧房），我来帮您估算报价、看案例或预约免费量房。";

function maskPhone(p: string) {
  const digits = p.replace(/\D/g, "");
  if (digits.length < 7) return p.replace(/./g, "*");
  return `${digits.slice(0, 3)}****${digits.slice(-4)}`;
}

// ---- 留资卡组件 ----
function LeadFormCard({ onSubmit, onDecline, submitted }: {
  onSubmit: (name: string, phone: string, time: string) => void;
  onDecline: () => void;
  submitted: boolean;
}) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [time, setTime] = useState("本周六上午");
  const [error, setError] = useState("");

  if (submitted) {
    return (
      <div
        data-testid="lead-submitted"
        className="rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs text-emerald-700 flex items-center gap-2"
      >
        <CheckCircle2 className="w-4 h-4" /> 留资已提交，顾问将尽快与您联系（演示数据，不会真实外呼）
      </div>
    );
  }
  return (
    <div data-testid="lead-form" className="rounded-xl border border-blue-200 bg-white p-3.5 space-y-2.5 shadow-sm">
      <div className="text-xs font-semibold text-gray-900 flex items-center gap-1.5">
        <Sparkles className="w-3.5 h-3.5 text-blue-500" /> 预约免费量房 / 获取正式报价
      </div>
      <input
        data-testid="lead-name"
        aria-label="称呼"
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder="称呼（如：王女士）"
        className="w-full rounded-lg border border-gray-200 px-2.5 py-1.5 text-xs focus:outline-none focus:border-blue-400"
      />
      <input
        data-testid="lead-phone"
        aria-label="手机号"
        value={phone}
        onChange={(e) => setPhone(e.target.value)}
        placeholder="手机号（请勿输入真实手机号，如 13800001234）"
        className="w-full rounded-lg border border-gray-200 px-2.5 py-1.5 text-xs focus:outline-none focus:border-blue-400"
      />
      <select
        data-testid="lead-time"
        aria-label="方便联系时间"
        value={time}
        onChange={(e) => setTime(e.target.value)}
        className="w-full rounded-lg border border-gray-200 px-2.5 py-1.5 text-xs bg-white focus:outline-none focus:border-blue-400"
      >
        <option>本周六上午</option>
        <option>本周六下午</option>
        <option>本周日</option>
        <option>工作日晚上</option>
        <option>时间待定，先电话沟通</option>
      </select>
      {error && <div className="text-[11px] text-red-500">{error}</div>}
      <div className="flex gap-2">
        <Button
          data-testid="lead-submit"
          size="sm"
          className="flex-1"
          onClick={() => {
            if (!/^\d{11}$/.test(phone.replace(/\D/g, ""))) {
              setError("请输入 11 位数字手机号（示例数据即可）");
              return;
            }
            onSubmit(name || "匿名用户", phone, time);
          }}
        >
          提交（脱敏展示）
        </Button>
        <Button data-testid="lead-decline" size="sm" variant="ghost" onClick={onDecline}>
          暂不留资
        </Button>
      </div>
      <div className="text-[10px] text-gray-400">演示环境 · 请勿输入真实个人信息 · 手机号将脱敏展示</div>
    </div>
  );
}

// ---- 右侧决策面板 ----
function DecisionPanel({ decision, kbTitles }: { decision: EngineDecision | null; kbTitles: Map<string, string> }) {
  if (!decision) {
    return (
      <div className="text-xs text-gray-400 leading-relaxed p-2">
        发送一条消息或加载预设场景后，这里会实时展示 AI 的产品层决策：意图、槽位、知识命中、意向评分与下一步动作。
        <div className="mt-3 text-[11px]">（仅展示结构化产品判断，不展示模型隐私推理过程）</div>
      </div>
    );
  }
  const slotEntries = Object.entries(decision.slots).filter(([, v]) => v) as [SlotId, string][];
  const riskTone = decision.risk_level === "high" ? "red" : decision.risk_level === "medium" ? "amber" : "green";
  return (
    <div data-testid="decision-panel" className="space-y-3.5 text-xs">
      <section>
        <div className="text-gray-400 mb-1">用户意图</div>
        <div data-testid="decision-intent" className="flex items-center gap-2">
          <Badge tone="blue">{decision.intentLabel}</Badge>
          <span className="text-gray-500">置信度 {(decision.confidence * 100).toFixed(0)}%</span>
        </div>
      </section>
      <section>
        <div className="text-gray-400 mb-1">购买阶段</div>
        <Badge tone={decision.purchase_stage === "intent" ? "purple" : "gray"}>
          {STAGE_LABEL_MAP[decision.purchase_stage]}
        </Badge>
        {decision.emotion === "negative" && <Badge tone="red" className="ml-2">负面情绪</Badge>}
      </section>
      <section>
        <div className="text-gray-400 mb-1">已收集槽位</div>
        {slotEntries.length === 0 ? (
          <span className="text-gray-400">暂无</span>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {slotEntries.map(([k, v]) => (
              <Badge key={k} data-testid={`slot-${k}`} tone="green">{SLOT_LABELS[k]}：{v}</Badge>
            ))}
          </div>
        )}
      </section>
      <section>
        <div className="text-gray-400 mb-1">缺失槽位（必填）</div>
        {decision.missing_slots.length === 0 ? (
          <span className="text-emerald-600">已齐全</span>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {decision.missing_slots.map((s) => (
              <Badge key={s} tone="amber">{SLOT_LABELS[s]}</Badge>
            ))}
          </div>
        )}
      </section>
      <section>
        <div className="text-gray-400 mb-1">命中知识条目</div>
        {decision.knowledge_hits.length === 0 ? (
          <span className="text-amber-600">未命中（已记录为待补充问题）</span>
        ) : (
          <ul className="space-y-1">
            {decision.knowledge_hits.map((id) => (
              <li key={id} className="text-gray-600 truncate">
                📄 {kbTitles.get(id) ?? id}
                <span className="text-gray-300 ml-1">({id})</span>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section>
        <div className="text-gray-400 mb-1">
          留资意愿评分 <span className="text-gray-300">（规则化意向评分，仅用于 Demo）</span>
        </div>
        <div data-testid="lead-score" data-score={decision.lead_score} className="flex items-center gap-2">
          <div className="flex-1 h-2 rounded-full bg-gray-100 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-500 ${
                decision.lead_score >= 60 ? "bg-emerald-500" : decision.lead_score >= 35 ? "bg-amber-400" : "bg-gray-300"
              }`}
              style={{ width: `${decision.lead_score}%` }}
            />
          </div>
          <span className="font-semibold tabular-nums text-gray-700">{decision.lead_score}</span>
        </div>
      </section>
      <section>
        <div className="text-gray-400 mb-1">风险检测</div>
        <Badge tone={riskTone}>
          {decision.risk_level === "high" ? "高风险" : decision.risk_level === "medium" ? "中风险" : "低风险"}
        </Badge>
        {decision.risk_notes.map((n) => (
          <div key={n} className="mt-1 text-amber-700 flex items-start gap-1">
            <ShieldAlert className="w-3 h-3 mt-0.5 shrink-0" /> {n}
          </div>
        ))}
      </section>
      <section>
        <div className="text-gray-400 mb-1">推荐下一步动作</div>
        <div data-testid="decision-action" className="flex flex-wrap gap-1.5">
          <Badge tone="purple">{ACTION_LABELS[decision.next_action]}</Badge>
          {decision.should_show_lead_form && decision.next_action !== "show_lead_form" && (
            <Badge tone="green">展示留资卡</Badge>
          )}
          {decision.should_handoff && <Badge tone="red">需人工接管</Badge>}
        </div>
      </section>
      {decision.handoff_summary && (
        <section data-testid="handoff-summary" className="rounded-lg bg-gray-50 border border-gray-200 p-3 space-y-1.5">
          <div className="font-semibold text-gray-700 flex items-center gap-1">
            <Headset className="w-3.5 h-3.5" /> 转人工会话摘要（AI 生成）
          </div>
          <div><span className="text-gray-400">用户诉求：</span>{decision.handoff_summary.demand}</div>
          <div><span className="text-gray-400">已确认：</span>{decision.handoff_summary.confirmed.join("；")}</div>
          <div><span className="text-gray-400">用户阶段：</span>{decision.handoff_summary.stage}</div>
          <div><span className="text-gray-400">未解决：</span>{decision.handoff_summary.unresolved.join("；")}</div>
          <div><span className="text-gray-400">推荐动作：</span>{decision.handoff_summary.recommendation}</div>
        </section>
      )}
    </div>
  );
}

// ---- 主页面 ----
export default function SimulatorPage() {
  const { kb } = useKB();
  const [messages, setMessages] = useState<ChatMessage[]>(() => [
    { id: "w0", role: "ai", text: WELCOME, ts: Date.now() },
  ]);
  const [state, setState] = useState<ConversationState>(initialState());
  const [input, setInput] = useState("");
  const [typing, setTyping] = useState(false);
  const [decision, setDecision] = useState<EngineDecision | null>(null);
  const [leadSubmitted, setLeadSubmitted] = useState(false);
  const [scenarioId, setScenarioId] = useState<string | null>(null);
  const [handoffSessionId, setHandoffSessionId] = useState<string | null>(null);
  const chatBoxRef = useRef<HTMLDivElement>(null);
  const stateRef = useRef(state);
  const messagesRef = useRef(messages);
  const mountedRef = useRef(true);
  const conversationRunIdRef = useRef(0);
  const activeRequestIdRef = useRef(0);
  const conversationSessionIdRef = useRef(nextConversationId(0));
  const abortControllerRef = useRef<AbortController | null>(null);
  const pendingTimeoutsRef = useRef(new Map<ReturnType<typeof setTimeout>, () => void>());

  const kbTitles = useMemo(() => new Map(kb.map((e) => [e.id, e.title])), [kb]);

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  useEffect(() => {
    // 只滚动聊天容器内部，避免带动整个页面滚动
    const el = chatBoxRef.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [messages, typing]);

  useEffect(() => {
    const pendingTimeouts = pendingTimeoutsRef.current;
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      conversationRunIdRef.current += 1;
      activeRequestIdRef.current += 1;
      abortControllerRef.current?.abort();
      abortControllerRef.current = null;
      for (const [timeoutId, onCancel] of pendingTimeouts) {
        clearTimeout(timeoutId);
        onCancel();
      }
      pendingTimeouts.clear();
    };
  }, []);

  const cancelPendingAsync = () => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    for (const [timeoutId, onCancel] of pendingTimeoutsRef.current) {
      clearTimeout(timeoutId);
      onCancel();
    }
    pendingTimeoutsRef.current.clear();
  };

  const waitForDemoDelay = (ms: number): Promise<void> =>
    new Promise((resolve) => {
      const timeoutId = setTimeout(() => {
        pendingTimeoutsRef.current.delete(timeoutId);
        resolve();
      }, ms);
      pendingTimeoutsRef.current.set(timeoutId, resolve);
    });

  // 可选 LLM 润色：无 API Key时立即 fallback；取消、超时和失败都不会改变本地决策。
  const polishReply = async (
    userMessage: string,
    d: EngineDecision,
    controller: AbortController,
  ): Promise<string> => {
    const timeoutId = setTimeout(() => {
      pendingTimeoutsRef.current.delete(timeoutId);
      controller.abort();
    }, 9000);
    pendingTimeoutsRef.current.set(timeoutId, () => undefined);
    try {
      const res = await fetch("/api/llm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reply: d.reply, userMessage, intentLabel: d.intentLabel }),
        signal: controller.signal,
      });
      if (!res.ok) return d.reply;
      const data = await res.json();
      return data.enhanced && typeof data.reply === "string" ? data.reply : d.reply;
    } catch {
      return d.reply;
    } finally {
      clearTimeout(timeoutId);
      pendingTimeoutsRef.current.delete(timeoutId);
    }
  };

  const runTurn = async (
    text: string,
    baseState: ConversationState,
    expectedRunId = conversationRunIdRef.current,
  ) => {
    if (!mountedRef.current || conversationRunIdRef.current !== expectedRunId) return;

    // 同一时间只允许一个有效请求；旧请求即使晚返回也会被 request/run 双重校验拦截。
    cancelPendingAsync();
    const requestId = activeRequestIdRef.current + 1;
    activeRequestIdRef.current = requestId;
    const controller = new AbortController();
    abortControllerRef.current = controller;

    const userMessage: ChatMessage = { id: nextId(), role: "user", text, ts: now() };
    const messagesWithUser = [...messagesRef.current, userMessage];
    messagesRef.current = messagesWithUser;
    setMessages(messagesWithUser);
    setTyping(true);

    try {
      const { decision: d, nextState } = analyze(text, baseState, kb);
      const [replyText] = await Promise.all([
        polishReply(text, d, controller),
        waitForDemoDelay(700),
      ]);

      const isCurrent =
        mountedRef.current &&
        conversationRunIdRef.current === expectedRunId &&
        activeRequestIdRef.current === requestId;
      if (!isCurrent) return;

      stateRef.current = nextState;
      setState(nextState);
      setDecision(d);

      const out: ChatMessage[] = [
        ...messagesRef.current,
        {
          id: nextId(),
          role: "ai",
          text: replyText,
          ts: now(),
          leadForm: d.should_show_lead_form,
          decision: d,
        },
      ];
      if (d.should_handoff) {
        out.push({
          id: nextId(),
          role: "system",
          text: "已为您转接人工顾问，AI 已同步会话摘要，顾问正在赶来…",
          ts: now(),
        });
        const saved = saveHandoffSession(out, d, nextState, {
          sessionId: conversationSessionIdRef.current,
          handoffEventId: `${conversationSessionIdRef.current}:${userMessage.id}`,
          userName: "模拟器用户（现场演示）",
          adSource: "旧房翻新·工长直签",
          intentTags: [d.intentLabel],
        });
        setHandoffSessionId(saved.id);
      }
      messagesRef.current = out;
      setMessages(out);
    } catch {
      const isCurrent =
        mountedRef.current &&
        conversationRunIdRef.current === expectedRunId &&
        activeRequestIdRef.current === requestId;
      if (isCurrent) {
        const fallbackMessages: ChatMessage[] = [
          ...messagesRef.current,
          {
            id: nextId(),
            role: "ai",
            text: "刚才的回复没有成功生成。您可以再试一次，或直接选择转人工顾问继续咨询。",
            ts: now(),
          },
        ];
        messagesRef.current = fallbackMessages;
        setMessages(fallbackMessages);
      }
    } finally {
      if (
        mountedRef.current &&
        conversationRunIdRef.current === expectedRunId &&
        activeRequestIdRef.current === requestId
      ) {
        setTyping(false);
      }
      if (abortControllerRef.current === controller) abortControllerRef.current = null;
    }
  };

  const send = (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || typing) return;
    setInput("");
    void runTurn(trimmed, stateRef.current);
  };

  const restart = (firstMsg?: string, sid?: string) => {
    conversationRunIdRef.current += 1;
    activeRequestIdRef.current += 1;
    cancelPendingAsync();
    const runId = conversationRunIdRef.current;
    conversationSessionIdRef.current = nextConversationId(runId);
    const freshState = initialState();
    const freshMessages: ChatMessage[] = [{ id: `w${runId}`, role: "ai", text: WELCOME, ts: now() }];
    stateRef.current = freshState;
    messagesRef.current = freshMessages;
    setMessages(freshMessages);
    setState(freshState);
    setDecision(null);
    setLeadSubmitted(false);
    setHandoffSessionId(null);
    setTyping(false);
    setScenarioId(sid ?? null);
    if (firstMsg) {
      // 等状态重置后自动发送场景首条消息
      const timeoutId = setTimeout(() => {
        pendingTimeoutsRef.current.delete(timeoutId);
        if (mountedRef.current && conversationRunIdRef.current === runId) {
          void runTurn(firstMsg, freshState, runId);
        }
      }, 100);
      pendingTimeoutsRef.current.set(timeoutId, () => undefined);
    }
  };

  const onLeadSubmit = (name: string, phone: string, time: string) => {
    setLeadSubmitted(true);
    const nextState = { ...stateRef.current, leadFormSubmitted: true };
    stateRef.current = nextState;
    setState(nextState);
    const nextMessages: ChatMessage[] = [
      ...messagesRef.current,
      {
        id: nextId(),
        role: "system",
        text: `留资成功：${name} / ${maskPhone(phone)} / ${time} —— 已生成线索，等待顾问跟进（演示数据）`,
        ts: now(),
      },
      {
        id: nextId(),
        role: "ai",
        text: "已收到您的预约信息！设计师会在约定时间前与您电话确认。量房是免费的，无任何签约要求，您也可以先想好想改造的重点，到时一起沟通。",
        ts: now(),
      },
    ];
    messagesRef.current = nextMessages;
    setMessages(nextMessages);
  };

  const onLeadDecline = () => {
    const nextState = { ...stateRef.current, leadFormDeclined: true };
    stateRef.current = nextState;
    setState(nextState);
    const nextMessages: ChatMessage[] = [
      ...messagesRef.current,
      {
        id: nextId(),
        role: "ai",
        text: "没问题，不着急～您可以先看看案例和报价说明，有任何问题随时问我。本次会话我不会再主动请您留联系方式。",
        ts: now(),
      },
    ];
    messagesRef.current = nextMessages;
    setMessages(nextMessages);
  };

  const scenario = DEMO_SCENARIOS.find((s) => s.id === scenarioId);
  const quickReplies = decision?.quick_replies ?? ["北京80平旧房装修大概多少钱？", "有装修案例吗", "现在有什么优惠"];

  return (
    <div className="grid grid-cols-1 xl:grid-cols-[280px_minmax(0,1fr)_340px] gap-5 items-start">
      {/* 左栏：广告与商家上下文 */}
      <div className="space-y-4">
        <Card title="预设 Demo 场景">
          <div className="space-y-2">
            {DEMO_SCENARIOS.map((s) => (
              <button
                key={s.id}
                data-testid={`scenario-${s.id}`}
                onClick={() => restart(s.firstMessage, s.id)}
                className={`w-full text-left rounded-lg border p-2.5 transition-colors ${
                  scenarioId === s.id
                    ? "border-blue-400 bg-blue-50"
                    : "border-gray-200 hover:border-blue-300 hover:bg-gray-50"
                }`}
              >
                <div className="text-xs font-medium text-gray-800 flex items-center justify-between">
                  {s.label}
                  <Badge tone="purple">{s.tag}</Badge>
                </div>
                <div className="mt-1 text-[11px] text-gray-500 leading-relaxed">{s.description}</div>
              </button>
            ))}
          </div>
        </Card>
        <Card title="广告与流量上下文">
          <div className="space-y-3 text-xs">
            <div className="rounded-lg bg-gradient-to-br from-blue-500 to-blue-600 text-white p-3">
              <div className="flex items-center gap-1.5 text-[11px] opacity-90">
                <Megaphone className="w-3.5 h-3.5" /> 广告素材预览（虚构）
              </div>
              <div className="mt-1.5 font-semibold">旧房焕新 · 基础装修 1100 元/㎡ 起</div>
              <div className="mt-1 text-[11px] opacity-90">免费量房 · 六节点验收 · 水电质保10年</div>
            </div>
            <div className="space-y-1.5 text-gray-600">
              <div className="flex items-center gap-1.5"><Store className="w-3.5 h-3.5 text-gray-400" />商家：安居焕新家装（虚构演示商家）</div>
              <div className="flex items-center gap-1.5"><MapPin className="w-3.5 h-3.5 text-gray-400" />行业：家装 · 服务北京/天津/廊坊</div>
              <div className="flex items-center gap-1.5"><Target className="w-3.5 h-3.5 text-gray-400" />流量来源：信息流广告「旧房翻新·工长直签」</div>
              <div className="flex items-center gap-1.5"><User className="w-3.5 h-3.5 text-gray-400" />用户画像：25–40岁 · 关注旧房改造内容</div>
            </div>
            <div className="rounded-lg bg-gray-50 border border-gray-200 p-2.5 text-[11px] text-gray-500 leading-relaxed">
              当前 AI 策略：动态欢迎语 + 槽位追问 + 动态留资（实验组策略）。决策逻辑可在「意图与策略配置」页查看。
            </div>
          </div>
        </Card>
      </div>

      {/* 中栏：手机聊天窗口 */}
      <div className="mx-auto w-full max-w-[420px]">
        <div className="rounded-[28px] border-[10px] border-gray-900 bg-gray-900 shadow-xl overflow-hidden">
          <div className="bg-white flex flex-col h-[640px]">
            <div className="px-4 py-3 border-b border-gray-100 flex items-center justify-between bg-white">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-full bg-blue-500 flex items-center justify-center text-white text-xs font-bold">安</div>
                <div>
                  <div className="text-sm font-semibold text-gray-900">安居焕新家装</div>
                  <div className="text-[10px] text-emerald-500">● AI 顾问在线 · 平均 4 秒响应</div>
                </div>
              </div>
              <button
                data-testid="restart-conversation"
                onClick={() => restart()}
                className="text-gray-400 hover:text-gray-600 transition-colors"
                title="重新开始会话"
                aria-label="重新开始会话"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            </div>
            <div
              ref={chatBoxRef}
              data-testid="conversation-messages"
              className="flex-1 overflow-y-auto px-3.5 py-4 space-y-3 bg-[#f5f6f8]"
            >
              {messages.map((m) => {
                if (m.role === "system") {
                  return (
                    <div key={m.id} data-testid="chat-message" data-role="system" className="text-center">
                      <span className="inline-block text-[10px] text-gray-500 bg-gray-200/70 rounded-full px-3 py-1">
                        {m.text}
                      </span>
                    </div>
                  );
                }
                const isUser = m.role === "user";
                return (
                  <div
                    key={m.id}
                    data-testid="chat-message"
                    data-role={m.role}
                    className={`flex ${isUser ? "justify-end" : "justify-start"}`}
                  >
                    <div className={`max-w-[80%] space-y-2`}>
                      <div
                        className={`rounded-2xl px-3.5 py-2.5 text-[13px] leading-relaxed ${
                          isUser
                            ? "bg-blue-500 text-white rounded-br-md"
                            : "bg-white text-gray-800 border border-gray-100 rounded-bl-md shadow-sm"
                        }`}
                      >
                        {m.text}
                      </div>
                      {m.leadForm && !state.leadFormDeclined && (!handoffSessionId || leadSubmitted) && (
                        <LeadFormCard onSubmit={onLeadSubmit} onDecline={onLeadDecline} submitted={leadSubmitted} />
                      )}
                    </div>
                  </div>
                );
              })}
              {typing && (
                <div data-testid="typing-indicator" className="flex justify-start">
                  <div className="bg-white border border-gray-100 rounded-2xl rounded-bl-md px-4 py-3 shadow-sm">
                    <span className="inline-flex gap-1">
                      <span className="w-1.5 h-1.5 bg-gray-300 rounded-full animate-bounce" />
                      <span className="w-1.5 h-1.5 bg-gray-300 rounded-full animate-bounce [animation-delay:120ms]" />
                      <span className="w-1.5 h-1.5 bg-gray-300 rounded-full animate-bounce [animation-delay:240ms]" />
                    </span>
                  </div>
                </div>
              )}
            </div>
            <div className="border-t border-gray-100 bg-white">
              <div className="px-3 pt-2 flex gap-1.5 flex-wrap">
                {quickReplies.map((q) => (
                  <button
                    key={q}
                    onClick={() => send(q)}
                    disabled={typing || Boolean(handoffSessionId)}
                    className="text-[11px] text-blue-600 bg-blue-50 hover:bg-blue-100 disabled:opacity-50 rounded-full px-2.5 py-1 transition-colors"
                  >
                    {q}
                  </button>
                ))}
              </div>
              <form
                className="p-3 flex gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  send(input);
                }}
              >
                <input
                  data-testid="chat-input"
                  aria-label="聊天消息"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  disabled={Boolean(handoffSessionId)}
                  placeholder={handoffSessionId ? "会话已转人工，请前往工作台继续" : "输入消息试试（请勿输入真实个人信息）"}
                  className="flex-1 rounded-full border border-gray-200 px-4 py-2 text-sm focus:outline-none focus:border-blue-400"
                />
                <button
                  data-testid="send-message"
                  aria-label="发送消息"
                  type="submit"
                  disabled={typing || Boolean(handoffSessionId) || !input.trim()}
                  className="w-9 h-9 rounded-full bg-blue-500 hover:bg-blue-600 disabled:bg-gray-200 text-white flex items-center justify-center transition-colors"
                >
                  <Send className="w-4 h-4" />
                </button>
              </form>
            </div>
          </div>
        </div>
        {handoffSessionId && (
          <div
            data-testid="handoff-status"
            className="mt-3 rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-800 shadow-sm"
          >
            <div className="flex items-center gap-2 font-semibold">
              <Headset className="h-4 w-4" /> 已转人工
            </div>
            <p className="mt-1.5 leading-relaxed text-red-700">
              完整会话、AI 摘要、风险说明和建议回复已同步，人工顾问无需让用户重复描述。
            </p>
            <Link
              data-testid="workbench-link"
              href={`/workbench?session=${encodeURIComponent(handoffSessionId)}`}
              className="mt-2 inline-flex items-center rounded-lg bg-red-600 px-3 py-1.5 font-medium text-white transition-colors hover:bg-red-700"
            >
              前往人工接待工作台
            </Link>
          </div>
        )}
        {scenario && (
          <div className="mt-3 rounded-lg bg-purple-50 border border-purple-200 p-3 text-xs text-purple-700">
            <span className="font-semibold">{scenario.label}</span> · 预期表现：{scenario.expectation}
          </div>
        )}
      </div>

      {/* 右栏：AI 决策解释 */}
      <Card
        title="AI 决策解释（产品层）"
        extra={<Badge tone="blue">实时</Badge>}
        className="xl:sticky xl:top-20"
      >
        <div className="max-h-[600px] overflow-y-auto pr-1">
          <DecisionPanel decision={decision} kbTitles={kbTitles} />
        </div>
        <div className="mt-3 pt-3 border-t border-gray-100 text-[10px] text-gray-400 leading-relaxed">
          意图配置共 {INTENT_CONFIGS.length} 类，可在「意图与策略配置」页查看；评分为规则化意向评分，仅用于 Demo。
        </div>
      </Card>
    </div>
  );
}
