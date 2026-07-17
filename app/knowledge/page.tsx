"use client";

import { useMemo, useState } from "react";
import { Badge, Button, Card, EmptyState, MockDataNote } from "@/components/ui";
import { useKB } from "@/lib/useKB";
import { KB_MISS_QUESTIONS } from "@/lib/data/kb";
import type { KnowledgeCategory, KnowledgeEntry } from "@/lib/types";
import { Plus, Search, Pencil, Trash2, RotateCcw, AlertTriangle, ShieldBan, Lightbulb } from "lucide-react";

const CATEGORIES: KnowledgeCategory[] = [
  "商家介绍", "服务城市", "套餐与价格", "装修流程", "工期说明", "材料与品牌",
  "售后保障", "当前优惠", "装修案例", "常见问题", "禁止承诺", "人工接管规则",
];

const STATUS_LABEL = { active: "已生效", pending: "待确认", expired: "已过期" } as const;
const STATUS_TONE = { active: "green", pending: "amber", expired: "gray" } as const;

// 各分类建议的最少条目数，用于完整度评分
const CATEGORY_MIN: Record<KnowledgeCategory, number> = {
  商家介绍: 2, 服务城市: 1, 套餐与价格: 4, 装修流程: 2, 工期说明: 2, 材料与品牌: 3,
  售后保障: 2, 当前优惠: 1, 装修案例: 3, 常见问题: 4, 禁止承诺: 3, 人工接管规则: 2,
};

interface Draft {
  id: string | null;
  category: KnowledgeCategory;
  title: string;
  content: string;
  keywords: string;
  status: KnowledgeEntry["status"];
  validUntil: string;
  source: string;
}

const emptyDraft = (): Draft => ({
  id: null, category: "常见问题", title: "", content: "", keywords: "",
  status: "active", validUntil: "", source: "商家提交",
});

export default function KnowledgePage() {
  const { kb, setKb, reset, loaded } = useKB();
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<KnowledgeCategory | "全部">("全部");
  const [status, setStatus] = useState<KnowledgeEntry["status"] | "全部">("全部");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [draftError, setDraftError] = useState("");

  const filtered = useMemo(
    () =>
      kb.filter((e) => {
        if (category !== "全部" && e.category !== category) return false;
        if (status !== "全部" && e.status !== status) return false;
        if (query && !(e.title + e.content + e.keywords.join(",")).includes(query)) return false;
        return true;
      }),
    [kb, query, category, status]
  );

  // 知识完整度评分（按分类覆盖度计算）
  const completeness = useMemo(() => {
    const perCat = CATEGORIES.map((c) => {
      const have = kb.filter((e) => e.category === c && e.status === "active").length;
      const min = CATEGORY_MIN[c];
      return { c, have, min, ok: have >= min };
    });
    const score = Math.round((perCat.filter((p) => p.ok).length / perCat.length) * 100);
    return { score, perCat, missing: perCat.filter((p) => !p.ok) };
  }, [kb]);

  // 冲突提示：同分类下标题高度相似或同时存在生效+过期的价格类知识
  const conflicts = useMemo(() => {
    const notes: string[] = [];
    const activePromo = kb.filter((e) => e.category === "当前优惠" && e.status === "active");
    const expiredPromo = kb.filter((e) => e.category === "当前优惠" && e.status === "expired");
    if (activePromo.length > 0 && expiredPromo.length > 0) {
      notes.push(`存在 ${expiredPromo.length} 条已过期优惠知识，请确认 AI 不会引用（引擎已自动过滤非生效知识）。`);
    }
    const priceEntries = kb.filter((e) => e.category === "套餐与价格" && e.status === "active");
    const hasRange = priceEntries.some((e) => e.content.includes("区间"));
    const hasFixed = priceEntries.some((e) => /一口价|固定价/.test(e.content));
    if (hasRange && hasFixed) notes.push("价格知识同时存在“区间报价”与“固定价”表述，可能造成回复口径冲突。");
    return notes;
  }, [kb]);

  const openEdit = (e: KnowledgeEntry) => {
    setDraftError("");
    setDraft({
      id: e.id, category: e.category, title: e.title, content: e.content,
      keywords: e.keywords.join("，"), status: e.status, validUntil: e.validUntil ?? "", source: e.source,
    });
  };

  const saveDraft = () => {
    if (!draft) return;
    if (!draft.title.trim() || !draft.content.trim()) {
      setDraftError("标题和内容为必填项");
      return;
    }
    const keywords = draft.keywords.split(/[,，、\s]+/).filter(Boolean);
    if (keywords.length === 0) {
      setDraftError("请至少填写 1 个触发关键词（AI 依赖关键词做检索匹配）");
      return;
    }
    const entry: KnowledgeEntry = {
      id: draft.id ?? `kb_custom_${Date.now()}`,
      category: draft.category,
      title: draft.title.trim(),
      content: draft.content.trim(),
      keywords,
      status: draft.status,
      source: draft.source,
      validUntil: draft.validUntil || null,
      isForbiddenRule: draft.category === "禁止承诺",
    };
    setKb(draft.id ? kb.map((e) => (e.id === draft.id ? entry : e)) : [entry, ...kb]);
    setDraft(null);
  };

  const remove = (id: string) => {
    if (confirm("确认删除该知识条目？删除后 AI 将无法引用此内容。")) {
      setKb(kb.filter((e) => e.id !== id));
    }
  };

  if (!loaded) {
    return <div className="py-24 text-center text-sm text-gray-400">知识库加载中…</div>;
  }

  return (
    <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_320px] gap-5 items-start">
      <div className="space-y-4">
        {/* 工具栏 */}
        <Card>
          <div className="flex flex-wrap gap-3 items-center">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="搜索知识标题 / 内容 / 关键词"
                className="w-full rounded-lg border border-gray-200 pl-9 pr-3 py-2 text-sm focus:outline-none focus:border-blue-400"
              />
            </div>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as KnowledgeCategory | "全部")}
              className="rounded-lg border border-gray-200 px-3 py-2 text-sm bg-white"
            >
              <option>全部</option>
              {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
            </select>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as KnowledgeEntry["status"] | "全部")}
              className="rounded-lg border border-gray-200 px-3 py-2 text-sm bg-white"
            >
              <option value="全部">全部状态</option>
              <option value="active">已生效</option>
              <option value="pending">待确认</option>
              <option value="expired">已过期</option>
            </select>
            <Button onClick={() => { setDraftError(""); setDraft(emptyDraft()); }}>
              <Plus className="w-4 h-4" /> 新增知识
            </Button>
            <Button variant="ghost" size="sm" onClick={reset} className="text-gray-400">
              <RotateCcw className="w-3.5 h-3.5" /> 重置为种子数据
            </Button>
          </div>
        </Card>

        {/* 编辑抽屉（内联卡片） */}
        {draft && (
          <Card title={draft.id ? "编辑知识" : "新增知识"}>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-sm">
              <label className="space-y-1">
                <span className="text-xs text-gray-500">分类</span>
                <select
                  value={draft.category}
                  onChange={(e) => setDraft({ ...draft, category: e.target.value as KnowledgeCategory })}
                  className="w-full rounded-lg border border-gray-200 px-3 py-2 bg-white"
                >
                  {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
                </select>
              </label>
              <label className="space-y-1">
                <span className="text-xs text-gray-500">标题 *</span>
                <input
                  value={draft.title}
                  onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                  className="w-full rounded-lg border border-gray-200 px-3 py-2"
                  placeholder="如：旧房拆改费用占比说明"
                />
              </label>
              <label className="space-y-1 md:col-span-2">
                <span className="text-xs text-gray-500">内容 *（AI 将直接引用此内容回答用户）</span>
                <textarea
                  value={draft.content}
                  onChange={(e) => setDraft({ ...draft, content: e.target.value })}
                  rows={3}
                  className="w-full rounded-lg border border-gray-200 px-3 py-2"
                  placeholder="请使用可对外承诺的准确表述，避免绝对化用语"
                />
              </label>
              <label className="space-y-1 md:col-span-2">
                <span className="text-xs text-gray-500">触发关键词 *（逗号分隔，用户问题命中关键词时检索到本条）</span>
                <input
                  value={draft.keywords}
                  onChange={(e) => setDraft({ ...draft, keywords: e.target.value })}
                  className="w-full rounded-lg border border-gray-200 px-3 py-2"
                  placeholder="如：拆改费用，拆改占比，拆除多少钱"
                />
              </label>
              <label className="space-y-1">
                <span className="text-xs text-gray-500">状态</span>
                <select
                  value={draft.status}
                  onChange={(e) => setDraft({ ...draft, status: e.target.value as KnowledgeEntry["status"] })}
                  className="w-full rounded-lg border border-gray-200 px-3 py-2 bg-white"
                >
                  <option value="active">已生效</option>
                  <option value="pending">待确认</option>
                  <option value="expired">已过期</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className="text-xs text-gray-500">有效期至（留空 = 长期有效）</span>
                <input
                  type="date"
                  value={draft.validUntil}
                  onChange={(e) => setDraft({ ...draft, validUntil: e.target.value })}
                  className="w-full rounded-lg border border-gray-200 px-3 py-2"
                />
              </label>
              <label className="space-y-1">
                <span className="text-xs text-gray-500">来源</span>
                <select
                  value={draft.source}
                  onChange={(e) => setDraft({ ...draft, source: e.target.value })}
                  className="w-full rounded-lg border border-gray-200 px-3 py-2 bg-white"
                >
                  <option>商家提交</option>
                  <option>运营配置</option>
                  <option>平台合规规则</option>
                  <option>AI 从会话中挖掘（待人工确认）</option>
                </select>
              </label>
            </div>
            {draftError && <div className="mt-2 text-xs text-red-500">{draftError}</div>}
            <div className="mt-4 flex gap-2">
              <Button onClick={saveDraft}>保存</Button>
              <Button variant="secondary" onClick={() => setDraft(null)}>取消</Button>
            </div>
          </Card>
        )}

        {/* 知识列表 */}
        <Card
          title={`知识条目（${filtered.length} / ${kb.length}）`}
          extra={<Badge tone="gray">已生效知识才会被 AI 引用</Badge>}
        >
          {filtered.length === 0 ? (
            <EmptyState text="没有匹配的知识条目" sub="调整筛选条件，或点击「新增知识」补充" />
          ) : (
            <div className="space-y-3">
              {filtered.map((e) => (
                <div
                  key={e.id}
                  className={`rounded-lg border p-3.5 ${
                    e.isForbiddenRule ? "border-red-200 bg-red-50/40" : "border-gray-200"
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        {e.isForbiddenRule && <ShieldBan className="w-3.5 h-3.5 text-red-500" />}
                        <span className="text-sm font-medium text-gray-900">{e.title}</span>
                        <Badge tone="gray">{e.category}</Badge>
                        <Badge tone={STATUS_TONE[e.status]}>{STATUS_LABEL[e.status]}</Badge>
                        {e.validUntil && (
                          <span className="text-[11px] text-gray-400">有效期至 {e.validUntil}</span>
                        )}
                      </div>
                      <p className="mt-1.5 text-xs text-gray-600 leading-relaxed">{e.content}</p>
                      <div className="mt-1.5 text-[11px] text-gray-400">
                        来源：{e.source} · 关键词：{e.keywords.slice(0, 6).join(" / ")}
                      </div>
                    </div>
                    <div className="flex gap-1 shrink-0">
                      <button
                        onClick={() => openEdit(e)}
                        className="p-1.5 text-gray-400 hover:text-blue-500 transition-colors"
                        title="编辑"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => remove(e.id)}
                        className="p-1.5 text-gray-400 hover:text-red-500 transition-colors"
                        title="删除"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* 右侧：健康度与缺口 */}
      <div className="space-y-4 xl:sticky xl:top-20">
        <Card title="知识完整度评分">
          <div className="flex items-center gap-3">
            <div className="text-3xl font-bold text-gray-900 tabular-nums">{completeness.score}</div>
            <div className="text-xs text-gray-500">/ 100 · 按 12 个分类的建议覆盖度计算</div>
          </div>
          <div className="mt-3 h-2 rounded-full bg-gray-100 overflow-hidden">
            <div
              className={`h-full rounded-full ${completeness.score >= 80 ? "bg-emerald-500" : "bg-amber-400"}`}
              style={{ width: `${completeness.score}%` }}
            />
          </div>
          {completeness.missing.length > 0 && (
            <div className="mt-3 space-y-1">
              {completeness.missing.map((m) => (
                <div key={m.c} className="text-xs text-amber-700 flex items-center gap-1.5">
                  <AlertTriangle className="w-3 h-3" />
                  「{m.c}」建议至少 {m.min} 条生效知识，当前 {m.have} 条
                </div>
              ))}
            </div>
          )}
        </Card>

        {conflicts.length > 0 && (
          <Card title="冲突提示">
            <ul className="space-y-2">
              {conflicts.map((c) => (
                <li key={c} className="text-xs text-amber-700 flex items-start gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" /> {c}
                </li>
              ))}
            </ul>
          </Card>
        )}

        <Card title="高频未命中问题" extra={<Badge tone="amber">近7天 · 模拟</Badge>}>
          <div className="space-y-2.5">
            {KB_MISS_QUESTIONS.map((q) => (
              <div key={q.question} className="rounded-lg bg-gray-50 border border-gray-100 p-2.5">
                <div className="text-xs text-gray-800">“{q.question}”</div>
                <div className="mt-1 flex items-center justify-between">
                  <span className="text-[11px] text-gray-400">出现 {q.count} 次</span>
                  <button
                    onClick={() => {
                      setDraftError("");
                      setDraft({
                        ...emptyDraft(),
                        category: q.suggestCategory as KnowledgeCategory,
                        title: q.question.replace(/[？?]/g, ""),
                        keywords: q.question.slice(0, 6),
                        source: "AI 从会话中挖掘（待人工确认）",
                        status: "pending",
                      });
                      window.scrollTo({ top: 0, behavior: "smooth" });
                    }}
                    className="text-[11px] text-blue-600 hover:text-blue-700 inline-flex items-center gap-1"
                  >
                    <Lightbulb className="w-3 h-3" /> 生成待补充知识
                  </button>
                </div>
              </div>
            ))}
          </div>
          <MockDataNote text="未命中问题为模拟数据；实际产品中由线上会话自动聚类生成。" />
        </Card>
      </div>
    </div>
  );
}
