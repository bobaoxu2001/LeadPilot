"use client";

import { useState } from "react";
import { Badge, Button, Card, EmptyState } from "@/components/ui";
import { WAITING_SESSIONS } from "@/lib/data/mock";
import type { WaitingSession } from "@/lib/types";
import {
  Headset, Clock, CheckCircle2, XCircle, Send, Sparkles, MessageSquareText, UserRound,
} from "lucide-react";

const LEVEL_TONE = { 高意向: "green", 中意向: "amber", 低意向: "gray" } as const;

const INVALID_REASONS = ["电话空号/无法接通", "非本人咨询/误触", "超出服务区域", "仅比价无真实需求", "重复线索", "其他"];

export default function WorkbenchPage() {
  const [sessions, setSessions] = useState<WaitingSession[]>(WAITING_SESSIONS);
  const [activeId, setActiveId] = useState<string>(WAITING_SESSIONS[0]?.id ?? "");
  const [replyDraft, setReplyDraft] = useState("");
  const [sentLog, setSentLog] = useState<Record<string, string[]>>({});
  const [invalidPicker, setInvalidPicker] = useState(false);

  const active = sessions.find((s) => s.id === activeId) ?? null;

  const update = (id: string, patch: Partial<WaitingSession>) =>
    setSessions((all) => all.map((s) => (s.id === id ? { ...s, ...patch } : s)));

  const sendReply = () => {
    if (!active || !replyDraft.trim()) return;
    setSentLog((l) => ({ ...l, [active.id]: [...(l[active.id] ?? []), replyDraft.trim()] }));
    setReplyDraft("");
  };

  const waiting = sessions.filter((s) => s.status === "waiting");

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
          <div className="space-y-2">
            {sessions.map((s) => (
              <button
                key={s.id}
                onClick={() => { setActiveId(s.id); setInvalidPicker(false); }}
                className={`w-full text-left rounded-lg border p-3 transition-colors ${
                  activeId === s.id ? "border-blue-400 bg-blue-50" : "border-gray-200 hover:bg-gray-50"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-gray-900 truncate">{s.userName}</span>
                  <Badge tone={LEVEL_TONE[s.intentLevel]}>{s.intentLevel}</Badge>
                </div>
                <div className="mt-1 text-[11px] text-gray-500 truncate">意图：{s.intentLabel}</div>
                <div className="mt-1 flex items-center justify-between text-[11px]">
                  <span className="text-gray-400 truncate">来源：{s.adSource}</span>
                  <span className={`flex items-center gap-1 shrink-0 ${s.waitingSeconds > 120 ? "text-red-500" : "text-gray-400"}`}>
                    <Clock className="w-3 h-3" /> {s.status === "waiting" ? `等待 ${s.waitingSeconds}s` : s.status === "taken" ? "接待中" : "已结束"}
                  </span>
                </div>
              </button>
            ))}
          </div>
        )}
        <p className="mt-3 text-[11px] text-gray-400">会话为模拟数据；等待超过 120s 标红提醒。</p>
      </Card>

      {/* 右：会话详情 */}
      {!active ? (
        <Card><EmptyState text="选择左侧会话查看详情" /></Card>
      ) : (
        <div className="space-y-4">
          {/* AI 摘要 */}
          <Card
            title={
              <span className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-purple-500" /> AI 会话摘要（自动生成）
              </span>
            }
            extra={
              active.status === "waiting" ? (
                <Button size="sm" onClick={() => update(active.id, { status: "taken" })}>一键接管</Button>
              ) : active.status === "taken" ? (
                <Badge tone="blue">接待中</Badge>
              ) : (
                <Badge tone="gray">已结束</Badge>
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
                    {active.summary.confirmed.map((c) => <Badge key={c} tone="green">{c}</Badge>)}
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
                    {active.summary.unresolved.map((u) => <li key={u}>· {u}</li>)}
                  </ul>
                </div>
                <div>
                  <div className="text-gray-400 mb-1">推荐跟进动作</div>
                  <p className="text-gray-800 leading-relaxed">{active.summary.recommendation}</p>
                </div>
              </div>
            </div>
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
              <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
                {active.transcript.map((t, i) => (
                  <div key={i} className={`flex ${t.role === "user" ? "justify-end" : "justify-start"}`}>
                    <div
                      className={`max-w-[85%] rounded-xl px-3 py-2 text-xs leading-relaxed ${
                        t.role === "user" ? "bg-blue-500 text-white" : "bg-gray-100 text-gray-700"
                      }`}
                    >
                      {t.text}
                    </div>
                  </div>
                ))}
                {(sentLog[active.id] ?? []).map((t, i) => (
                  <div key={`sent${i}`} className="flex justify-start">
                    <div className="max-w-[85%] rounded-xl px-3 py-2 text-xs leading-relaxed bg-emerald-50 border border-emerald-200 text-emerald-800">
                      <span className="flex items-center gap-1 text-[10px] text-emerald-500 mb-0.5">
                        <UserRound className="w-3 h-3" /> 人工顾问
                      </span>
                      {t}
                    </div>
                  </div>
                ))}
              </div>
            </Card>

            {/* 回复与线索操作 */}
            <Card title="回复用户">
              <div className="rounded-lg bg-purple-50 border border-purple-200 p-3">
                <div className="text-[11px] text-purple-500 font-medium mb-1">AI 建议话术</div>
                <p className="text-xs text-purple-900 leading-relaxed">{active.suggestedReply}</p>
                <Button
                  size="sm"
                  variant="secondary"
                  className="mt-2"
                  disabled={active.status !== "taken"}
                  onClick={() => setReplyDraft(active.suggestedReply)}
                >
                  使用推荐回复
                </Button>
              </div>
              <textarea
                value={replyDraft}
                onChange={(e) => setReplyDraft(e.target.value)}
                rows={3}
                disabled={active.status !== "taken"}
                placeholder={active.status === "waiting" ? "请先点击「一键接管」" : "编辑回复内容…"}
                className="mt-3 w-full rounded-lg border border-gray-200 px-3 py-2 text-xs focus:outline-none focus:border-blue-400 disabled:bg-gray-50"
              />
              <div className="mt-2 flex gap-2">
                <Button size="sm" disabled={active.status !== "taken" || !replyDraft.trim()} onClick={sendReply}>
                  <Send className="w-3.5 h-3.5" /> 发送
                </Button>
              </div>

              <div className="mt-5 pt-4 border-t border-gray-100">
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
                    <Button size="sm" variant="secondary" onClick={() => update(active.id, { leadMark: "valid" })}>
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" /> 标记有效线索
                    </Button>
                    <Button size="sm" variant="danger" onClick={() => setInvalidPicker(!invalidPicker)}>
                      <XCircle className="w-3.5 h-3.5" /> 标记无效线索
                    </Button>
                  </div>
                )}
                {invalidPicker && !active.leadMark && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {INVALID_REASONS.map((r) => (
                      <button
                        key={r}
                        onClick={() => {
                          update(active.id, { leadMark: "invalid", invalidReason: r });
                          setInvalidPicker(false);
                        }}
                        className="text-[11px] rounded-full border border-red-200 text-red-600 px-2.5 py-1 hover:bg-red-50 transition-colors"
                      >
                        {r}
                      </button>
                    ))}
                  </div>
                )}
                <div className="mt-3">
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={active.status === "closed"}
                    onClick={() => update(active.id, { status: "closed" })}
                  >
                    结束会话
                  </Button>
                </div>
                <p className="mt-2 text-[11px] text-gray-400">
                  无效原因将回流到线索质量模型与广告定向优化（Demo 中仅做前端记录）。
                </p>
              </div>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
