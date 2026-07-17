"use client";

import { useEffect, useRef, useState } from "react";
import { Badge, Button, Card, EmptyState } from "@/components/ui";
import { WAITING_SESSIONS } from "@/lib/data/mock";
import { SLOT_LABELS } from "@/lib/engine/engine";
import {
  appendHandoffReply,
  applySuggestedHandoffReply,
  closeHandoffSession,
  loadActiveHandoffSessionId,
  loadHandoffSessions,
  markHandoffLead,
  setActiveHandoffSessionId,
  subscribeHandoffSessions,
  takeHandoffSession,
  updateHandoffSession,
  type HandoffReply,
  type SharedHandoffSession,
} from "@/lib/sessionStore";
import type { SlotId, WaitingSession } from "@/lib/types";
import {
  Headset, Clock, CheckCircle2, XCircle, Send, Sparkles, MessageSquareText, UserRound,
} from "lucide-react";

const LEVEL_TONE = { 高意向: "green", 中意向: "amber", 低意向: "gray" } as const;
const RISK_TONE = { low: "green", medium: "amber", high: "red" } as const;
const RISK_LABEL = { low: "低风险", medium: "中风险", high: "高风险" } as const;

const INVALID_REASONS = ["电话空号/无法接通", "非本人咨询/误触", "超出服务区域", "仅比价无真实需求", "重复线索", "其他"];

type WorkbenchSession = WaitingSession & {
  updatedAt?: number;
  handoffEventId?: string;
  missingSlots?: SlotId[];
  leadScore?: number;
  riskLevel?: SharedHandoffSession["riskLevel"];
  riskNotes?: string[];
  handoffReason?: string;
  sentReplies?: HandoffReply[];
  draftReply?: string;
  suggestedReplyUsedAt?: number;
};

function isSharedSession(session: WorkbenchSession): session is SharedHandoffSession {
  return session.source === "simulator" && typeof session.createdAt === "number";
}

function sessionsForWorkbench(shared: SharedHandoffSession[]): WorkbenchSession[] {
  return shared.length > 0 ? shared : WAITING_SESSIONS;
}

export default function WorkbenchPage() {
  // 服务端预渲染与首次 hydration 始终使用同一份 fallback，挂载后再安全读取 localStorage。
  const [sessions, setSessions] = useState<WorkbenchSession[]>(WAITING_SESSIONS);
  const [activeId, setActiveId] = useState<string>(WAITING_SESSIONS[0]?.id ?? "");
  const [replyDraft, setReplyDraft] = useState("");
  const [sentLog, setSentLog] = useState<Record<string, string[]>>({});
  const [invalidPicker, setInvalidPicker] = useState(false);
  const initialSelectionDone = useRef(false);
  const activeIdRef = useRef(WAITING_SESSIONS[0]?.id ?? "");

  useEffect(() => {
    const sync = (shared: SharedHandoffSession[]) => {
      const next = sessionsForWorkbench(shared);
      setSessions(next);
      let nextActiveId = activeIdRef.current;
      if (!initialSelectionDone.current) {
        initialSelectionDone.current = true;
        const params = new URLSearchParams(window.location.search);
        const requestedId = params.get("session") ?? params.get("sessionId");
        const preferredId = requestedId ?? loadActiveHandoffSessionId();
        nextActiveId = preferredId && next.some((session) => session.id === preferredId)
          ? preferredId
          : (next[0]?.id ?? "");
      } else {
        const storedActiveId = loadActiveHandoffSessionId();
        if (storedActiveId && next.some((session) => session.id === storedActiveId)) {
          nextActiveId = storedActiveId;
        } else if (!next.some((session) => session.id === nextActiveId)) {
          nextActiveId = next[0]?.id ?? "";
        }
      }
      activeIdRef.current = nextActiveId;
      setActiveId(nextActiveId);
      setReplyDraft(next.find((session) => session.id === nextActiveId)?.draftReply ?? "");
    };

    sync(loadHandoffSessions());
    return subscribeHandoffSessions(sync);
  }, []);

  const active = sessions.find((session) => session.id === activeId) ?? null;
  const hasSharedSessions = sessions.some(isSharedSession);

  const selectSession = (session: WorkbenchSession) => {
    activeIdRef.current = session.id;
    setActiveId(session.id);
    setReplyDraft(session.draftReply ?? "");
    setActiveHandoffSessionId(isSharedSession(session) ? session.id : null);
    setInvalidPicker(false);
  };

  const update = (id: string, patch: Partial<SharedHandoffSession>) => {
    const target = sessions.find((session) => session.id === id);
    if (target && isSharedSession(target)) {
      updateHandoffSession(id, patch);
      return;
    }
    setSessions((all) => all.map((session) => session.id === id ? { ...session, ...patch } : session));
  };

  const takeActive = () => {
    if (!active) return;
    if (isSharedSession(active)) takeHandoffSession(active.id);
    else update(active.id, { status: "taken" });
  };

  const useSuggestedReply = () => {
    if (!active || active.status !== "taken") return;
    setReplyDraft(active.suggestedReply);
    if (isSharedSession(active)) {
      applySuggestedHandoffReply(active.id, active.suggestedReply);
    }
  };

  const editReply = (value: string) => {
    setReplyDraft(value);
    if (active && isSharedSession(active)) updateHandoffSession(active.id, { draftReply: value });
  };

  const sendReply = () => {
    if (!active || active.status !== "taken" || !replyDraft.trim()) return;
    const text = replyDraft.trim();
    if (isSharedSession(active)) appendHandoffReply(active.id, text);
    else setSentLog((log) => ({ ...log, [active.id]: [...(log[active.id] ?? []), text] }));
    setReplyDraft("");
  };

  const markLead = (mark: "valid" | "invalid", reason?: string) => {
    if (!active) return;
    if (isSharedSession(active)) markHandoffLead(active.id, mark, reason);
    else update(active.id, { leadMark: mark, invalidReason: mark === "invalid" ? reason : undefined });
    setInvalidPicker(false);
  };

  const closeActive = () => {
    if (!active) return;
    if (isSharedSession(active)) closeHandoffSession(active.id);
    else update(active.id, { status: "closed" });
  };

  const waiting = sessions.filter((session) => session.status === "waiting");
  const persistedReplies = active?.sentReplies ?? [];
  const localReplies = active ? (sentLog[active.id] ?? []) : [];
  const slotEntries = active && isSharedSession(active)
    ? (Object.entries(active.identifiedSlots) as [SlotId, string | null][]).filter((entry): entry is [SlotId, string] => Boolean(entry[1]))
    : [];

  return (
    <div className="grid grid-cols-1 xl:grid-cols-[300px_minmax(0,1fr)] gap-5 items-start">
      {/* 左：等待队列 */}
      <Card
        title={
          <span className="flex items-center gap-2">
            <Headset className="w-4 h-4 text-blue-500" /> 等待接待（{waiting.length}）
          </span>
        }
      >
        {sessions.length === 0 ? (
          <EmptyState text="暂无等待会话" />
        ) : (
          <div className="space-y-2" data-testid="session-queue">
            {sessions.map((session) => (
              <button
                key={session.id}
                data-testid={`session-card-${session.id}`}
                onClick={() => selectSession(session)}
                className={`w-full text-left rounded-lg border p-3 transition-colors ${
                  activeId === session.id ? "border-blue-400 bg-blue-50" : "border-gray-200 hover:bg-gray-50"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-gray-900 truncate">{session.userName}</span>
                  <Badge tone={LEVEL_TONE[session.intentLevel]}>{session.intentLevel}</Badge>
                </div>
                <div className="mt-1 text-[11px] text-gray-500 truncate">意图：{session.intentLabel}</div>
                <div className="mt-1 flex items-center justify-between text-[11px]">
                  <span className="text-gray-400 truncate">来源：{session.adSource}</span>
                  <span className={`flex items-center gap-1 shrink-0 ${session.waitingSeconds > 120 ? "text-red-500" : "text-gray-400"}`}>
                    <Clock className="w-3 h-3" /> {session.status === "waiting" ? `等待 ${session.waitingSeconds}s` : session.status === "taken" ? "接待中" : "已结束"}
                  </span>
                </div>
                {isSharedSession(session) && (
                  <div className="mt-2 text-[10px] font-medium text-blue-600">● 模拟器实时转入</div>
                )}
              </button>
            ))}
          </div>
        )}
        <p className="mt-3 text-[11px] text-gray-400">
          {hasSharedSessions
            ? "当前优先显示模拟器转入的共享会话；操作会自动保存并跨标签页同步。"
            : "当前为 fallback 演示数据；模拟器转人工后将自动切换为共享会话。"}
        </p>
      </Card>

      {/* 右：会话详情 */}
      {!active ? (
        <Card><EmptyState text="选择左侧会话查看详情" /></Card>
      ) : (
        <div className="space-y-4">
          <span className="sr-only" data-testid="active-session-id" data-session-id={active.id}>{active.id}</span>
          {/* AI 摘要 */}
          <Card
            title={
              <span className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-purple-500" /> AI 会话摘要（自动生成）
              </span>
            }
            extra={
              active.status === "waiting" ? (
                <span data-testid="session-status" data-status="waiting">
                  <Button size="sm" data-testid="take-session" onClick={takeActive}>一键接管</Button>
                </span>
              ) : active.status === "taken" ? (
                <span data-testid="session-status" data-status="taken"><Badge tone="blue">接待中</Badge></span>
              ) : (
                <span data-testid="session-status" data-status="closed"><Badge tone="gray">已结束</Badge></span>
              )
            }
          >
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="space-y-3">
                <div>
                  <div className="text-gray-400 mb-1">用户诉求</div>
                  <p className="text-gray-800 leading-relaxed">{active.summary.demand}</p>
                </div>
                <div>
                  <div className="text-gray-400 mb-1">已确认信息</div>
                  <div className="flex flex-wrap gap-1.5">
                    {active.summary.confirmed.map((confirmed) => <Badge key={confirmed} tone="green">{confirmed}</Badge>)}
                  </div>
                </div>
                <div>
                  <div className="text-gray-400 mb-1">用户阶段</div>
                  <Badge tone="purple">{active.summary.stage}</Badge>
                </div>
              </div>
              <div className="space-y-3">
                <div>
                  <div className="text-gray-400 mb-1">未解决问题</div>
                  <ul className="space-y-1 text-gray-700">
                    {active.summary.unresolved.map((unresolved) => <li key={unresolved}>· {unresolved}</li>)}
                  </ul>
                </div>
                <div>
                  <div className="text-gray-400 mb-1">推荐跟进动作</div>
                  <p className="text-gray-800 leading-relaxed">{active.summary.recommendation}</p>
                </div>
              </div>
            </div>

            {isSharedSession(active) && (
              <div className="mt-4 pt-4 border-t border-gray-100 text-xs space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="blue">模拟器共享会话</Badge>
                  <Badge tone={active.leadScore >= 60 ? "green" : active.leadScore >= 40 ? "amber" : "gray"}>
                    线索意向 {active.leadScore}/100
                  </Badge>
                  <Badge tone={RISK_TONE[active.riskLevel]}>{RISK_LABEL[active.riskLevel]}</Badge>
                  <span className="text-gray-400">转入：{new Date(active.createdAt).toLocaleString("zh-CN", { hour12: false })}</span>
                </div>
                <div>
                  <span className="text-gray-400">接管原因：</span>
                  <span className="text-gray-700">{active.handoffReason}</span>
                </div>
                {active.riskNotes.length > 0 && (
                  <div><span className="text-gray-400">风险说明：</span>{active.riskNotes.join("；")}</div>
                )}
                <div className="flex flex-wrap gap-1.5">
                  <span className="text-gray-400 mr-1">已识别槽位：</span>
                  {slotEntries.length > 0
                    ? slotEntries.map(([slotId, value]) => <Badge key={slotId} tone="green">{SLOT_LABELS[slotId]}：{value}</Badge>)
                    : <span className="text-gray-400">暂无</span>}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <span className="text-gray-400 mr-1">缺失槽位：</span>
                  {active.missingSlots.length > 0
                    ? active.missingSlots.map((slotId) => <Badge key={slotId} tone="amber">{SLOT_LABELS[slotId]}</Badge>)
                    : <span className="text-emerald-600">已齐全</span>}
                </div>
              </div>
            )}
          </Card>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* 会话记录 */}
            <Card
              title={
                <span className="flex items-center gap-2">
                  <MessageSquareText className="w-4 h-4 text-gray-400" /> 会话记录
                </span>
              }
            >
              <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1" data-testid="transcript">
                {active.transcript.map((message, index) => (
                  <div key={index} className={`flex ${message.role === "user" ? "justify-end" : "justify-start"}`}>
                    <div
                      className={`max-w-[85%] rounded-xl px-3 py-2 text-xs leading-relaxed ${
                        message.role === "user" ? "bg-blue-500 text-white" : "bg-gray-100 text-gray-700"
                      }`}
                    >
                      {message.text}
                    </div>
                  </div>
                ))}
                {persistedReplies.map((reply) => (
                  <div key={reply.id} className="flex justify-start">
                    <div className="max-w-[85%] rounded-xl px-3 py-2 text-xs leading-relaxed bg-emerald-50 border border-emerald-200 text-emerald-800">
                      <span className="flex items-center gap-1 text-[10px] text-emerald-500 mb-0.5">
                        <UserRound className="w-3 h-3" /> 人工顾问
                      </span>
                      {reply.text}
                    </div>
                  </div>
                ))}
                {localReplies.map((reply, index) => (
                  <div key={`local_${index}`} className="flex justify-start">
                    <div className="max-w-[85%] rounded-xl px-3 py-2 text-xs leading-relaxed bg-emerald-50 border border-emerald-200 text-emerald-800">
                      <span className="flex items-center gap-1 text-[10px] text-emerald-500 mb-0.5">
                        <UserRound className="w-3 h-3" /> 人工顾问
                      </span>
                      {reply}
                    </div>
                  </div>
                ))}
              </div>
            </Card>

            {/* 回复与线索操作 */}
            <Card title="回复用户">
              <div className="rounded-lg bg-purple-50 border border-purple-200 p-3">
                <div className="text-[11px] text-purple-500 font-medium mb-1">AI 建议话术</div>
                <p className="text-xs text-purple-900 leading-relaxed" data-testid="suggested-reply">{active.suggestedReply}</p>
                <Button
                  size="sm"
                  variant="secondary"
                  className="mt-2"
                  data-testid="use-suggested-reply"
                  disabled={active.status !== "taken"}
                  onClick={useSuggestedReply}
                >
                  使用推荐回复
                </Button>
              </div>
              <textarea
                data-testid="reply-draft"
                aria-label="人工回复内容"
                value={replyDraft}
                onChange={(event) => editReply(event.target.value)}
                rows={3}
                disabled={active.status !== "taken"}
                placeholder={active.status === "waiting" ? "请先点击「一键接管」" : active.status === "closed" ? "会话已结束" : "编辑回复内容…"}
                className="mt-3 w-full rounded-lg border border-gray-200 px-3 py-2 text-xs focus:outline-none focus:border-blue-400 disabled:bg-gray-50"
              />
              <div className="mt-2 flex gap-2">
                <Button data-testid="send-reply" size="sm" disabled={active.status !== "taken" || !replyDraft.trim()} onClick={sendReply}>
                  <Send className="w-3.5 h-3.5" /> 发送
                </Button>
              </div>

              <div className="mt-5 pt-4 border-t border-gray-100" data-testid="lead-mark" data-lead-mark={active.leadMark ?? "unmarked"}>
                <div className="text-xs text-gray-400 mb-2">线索标记</div>
                {active.leadMark === "valid" && (
                  <div className="text-xs text-emerald-600 flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4" /> 已标记为有效线索
                  </div>
                )}
                {active.leadMark === "invalid" && (
                  <div className="text-xs text-red-500 flex items-center gap-1.5">
                    <XCircle className="w-4 h-4" /> 已标记为无效线索：{active.invalidReason}
                  </div>
                )}
                {!active.leadMark && (
                  <div className="flex flex-wrap gap-2">
                    <Button data-testid="mark-valid" size="sm" variant="secondary" disabled={active.status === "closed"} onClick={() => markLead("valid")}>
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" /> 标记有效线索
                    </Button>
                    <Button data-testid="mark-invalid" size="sm" variant="danger" disabled={active.status === "closed"} onClick={() => setInvalidPicker(!invalidPicker)}>
                      <XCircle className="w-3.5 h-3.5" /> 标记无效线索
                    </Button>
                  </div>
                )}
                {invalidPicker && !active.leadMark && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {INVALID_REASONS.map((reason) => (
                      <button
                        key={reason}
                        onClick={() => markLead("invalid", reason)}
                        className="text-[11px] rounded-full border border-red-200 text-red-600 px-2.5 py-1 hover:bg-red-50 transition-colors"
                      >
                        {reason}
                      </button>
                    ))}
                  </div>
                )}
                <div className="mt-3">
                  <Button
                    data-testid="close-session"
                    size="sm"
                    variant="ghost"
                    disabled={active.status === "closed"}
                    onClick={closeActive}
                  >
                    结束会话
                  </Button>
                </div>
                <p className="mt-2 text-[11px] text-gray-400">
                  {isSharedSession(active)
                    ? "接管、回复、线索标记与结束状态均已写入共享 Store，刷新后仍会保留。"
                    : "Fallback 数据仅用于独立展示；从模拟器转入的会话会自动持久化。"}
                </p>
              </div>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
