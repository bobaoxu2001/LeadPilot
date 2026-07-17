# LeadPilot 架构说明

## 1. 产品架构

```
┌─────────────────────────── 经营层 ───────────────────────────┐
│  经营总览（漏斗/诊断/广告组）      实验与效果分析（A/B/护栏）   │
├─────────────────────────── 运营层 ───────────────────────────┤
│  商家知识库（事实来源+缺口发现）   意图与策略配置（策略产品化）  │
├─────────────────────────── 接待层 ───────────────────────────┤
│  AI 私信模拟器（消费者会话）       人工接待工作台（人机协同）    │
├─────────────────────────── 引擎层 ───────────────────────────┤
│            可解释决策引擎（意图→槽位→检索→阶段→风险→动作）     │
└──────────────────────────────────────────────────────────────┘
```

设计上有两条主线：

1. **会话线**：广告上下文 → AI 接待 → 留资/转人工 → 人工跟进；
2. **数据线**：会话产生的未命中知识、无效线索原因、漏斗流失，回流到知识库、策略与广告优化。

## 2. 技术架构

```
Next.js 16 App Router (Turbopack)
├── app/
│   ├── dashboard | simulator | knowledge | strategy | workbench | experiments
│   └── api/llm/route.ts          ← 唯一后端路由（可选 LLM 润色，带降级）
├── lib/
│   ├── engine/engine.ts          ← 决策引擎（纯函数，无副作用，可单测）
│   ├── data/kb.ts                ← 36 条家装知识（含禁止承诺/接管规则）
│   ├── data/intents-config.ts    ← 12 意图配置 + 10 全局策略
│   ├── data/mock.ts              ← 漏斗/趋势/诊断/会话/实验模拟数据
│   ├── metricChange.ts           ← 指标方向、业务影响与有效线索成本纯函数
│   ├── useKB.ts                  ← 知识库 localStorage 持久化 hook
│   ├── sessionStore.ts           ← 模拟器/工作台共享会话、人工回复与线索状态 Store
│   └── types.ts                  ← 全量类型定义
├── components/                   ← Sidebar / TopBar / ui / FunnelChart
├── tests/
│   ├── engine.test.ts            ← Vitest 引擎单元测试（27 个）
│   ├── sessionStore.test.ts      ← Store/SSR/去重/持久化/同步单元测试（6 个）
│   └── metricChange.test.ts      ← 趋势方向/影响组合与成本口径测试（7 个）
├── e2e/leadpilot.e2e.ts          ← Playwright Chromium 主链路与展示细节验收（7 条）
├── playwright.config.ts          ← 自动测试服务器、trace/video/失败截图配置
└── scripts/                      ← README 截图与演示视频可复现采集脚本
```

技术选型理由：

- **Demo 状态在客户端**：无需数据库与鉴权；知识库、跨页接管会话、人工回复与线索标记写入 localStorage，同一浏览器刷新可恢复；
- **引擎为纯函数** `analyze(text, state, kb) → {decision, nextState}`：可单测、可回放、决策 100% 可解释；
- **LLM 仅做措辞润色**：决策（意图/动作/留资/转人工）永远由规则引擎产出，保证现场演示的确定性与合规护栏不被模型绕过；
- **未用 shadcn/ui**：组件量小，手写 200 行 UI 组件比引入代码生成 CLI 更可控（也避免离线环境的安装不确定性）。

## 3. 决策引擎数据流

```
用户消息
  │
  ├─ extractSlots()        正则/词典：城市、面积、房屋状态、档次、拆改、时间、预算、户型
  ├─ classifyIntent()      12 类意图关键词加权 + 语境修正（量房词优先）→ intent + confidence
  ├─ detectEmotion()       负面词典 → neutral/negative/positive
  ├─ detectGuaranteeAsk()  “保证/一定能/N天装好” → 承诺类风险
  ├─ searchKB()            仅检索 status=active 知识；未命中 → 记录待补充
  ├─ computeLeadScore()    规则化意向评分 0-100（仅 Demo）
  └─ inferStage()          awareness / consideration / intent / decision
  │
  ▼
动作决策（优先级从高到低）
  投诉/负面 → apologize_handoff（+摘要）
  要求人工 → handoff（+摘要）
  承诺类   → hedge_and_handoff（拒绝承诺 +摘要）
  连续2次未理解 → handoff
  低意向浏览 → show_case（不留资）
  评分≥60 且槽位≥50% 或主动预约 → show_lead_form
  缺必填槽位 → ask_follow_up（每轮只追问 1 个）
  其余 → answer（引用知识）
  │
  ▼
buildReply() 本地模板 ──(可选)──> /api/llm Claude 润色（超时/失败降级）
  │
  ▼
EngineDecision（结构化 JSON）→ 聊天气泡 + 右侧决策面板 + 留资卡/转人工
```

会话状态 `ConversationState` 跨轮保存：累积槽位、轮次、是否拒绝过留资（拒绝后本会话不再推）、未理解计数、是否已转人工。

## 4. 模拟器 → 工作台共享会话

```
模拟器触发 handoff
  → sessionStore.saveHandoffSession()
  → 按稳定 session / event ID 去重并写入 localStorage
  → /workbench?session=<id> 自动选中最新会话
  → 一键接管 / 推荐回复 / 人工发送 / 有效或无效线索 / 结束会话
  → sessionStore.updateHandoffSession()
  → 刷新后恢复，storage 事件同步同浏览器标签页
```

`lib/sessionStore.ts` 使用带版本号的 envelope 和运行时字段校验，服务端渲染时不访问 `window`。共享会话保存完整消息、意图与槽位、购买阶段、意向分、风险与接管原因、AI 摘要、人工草稿与已发送回复、会话状态、有效/无效线索标记及无效原因。同一接管事件按稳定 ID upsert，避免重复入队。

工作台优先展示共享 Store 中按创建时间由新到旧排列的真实 Demo 会话；`WAITING_SESSIONS` 只作为没有共享会话时的 fallback。以上持久化仅限当前浏览器，不是服务端数据库、跨设备同步或真实 CRM。

## 5. 可选 LLM 接入

- 路由：`POST /api/llm`，输入 `{reply, userMessage, intentLabel}`；
- 无 `ANTHROPIC_API_KEY` → 立即返回 `{enhanced:false}`（零延迟降级）；
- 有 Key → `@anthropic-ai/sdk` 调用（默认 `claude-opus-4-8`，8s 超时、不重试），System Prompt 明确"禁止新增任何承诺"；
- 客户端 9s AbortController 兜底；任何失败使用本地模板；
- Key 只存在于服务端环境变量，不进代码、不进客户端。

## 6. 自动化验收与展示素材

- `npm test`：27 个引擎单元测试 + 6 个 Session Store 测试 + 7 个指标方向与成本口径测试，共 40 个；
- `npm run test:e2e`：Playwright Chromium 覆盖 5 条核心交互，以及六页静态商家标签/Header 响应式、Dashboard 趋势语义/成本公式/窄屏表格滚动，共 7 条；
- `playwright.config.ts` 自动启动测试服务器，并在失败时保留 screenshot、trace 与 video；各测试开始前清空 localStorage，且拦截可选 LLM 路由，不依赖真实 API Key；
- `scripts/capture-readme-screenshots.mjs` 从当前运行页面采集 Dashboard、Simulator、Workbench 三张 README PNG；
- `scripts/capture-demo-video.mjs` 录制核心流程 WebM，README GIF 是从该次实机流程转换并核验的展示资产。

## 7. 多行业扩展设计

行业差异被收敛到三个数据文件，新增行业不改引擎代码：

| 扩展点 | 家装 v1 | 扩展方式 |
|---|---|---|
| 意图与槽位 | 12 意图 / 8 槽位 | 每行业一份 `intents-config.<industry>.ts` |
| 知识分类与种子 | 12 分类 / 36 条 | 每行业一份知识模板（如口腔：项目价格/医生资质/复诊政策） |
| 合规禁止项 | 最低价/确定工期/零甲醛 | 行业合规词表（如医疗：疗效承诺、医生推荐话术限制） |

## 8. 已知限制（Demo 边界）

- 意图/槽位为关键词与正则实现，泛化能力有限（真实产品应为 NLU 模型 + 向量检索）；
- 已转人工会话、人工回复与线索标记可在同一浏览器刷新恢复，但不持久化到服务端，也不支持跨浏览器或跨设备同步；模拟器中尚未转接的当前对话刷新后会重置；
- 实验数据为静态模拟，用于展示分析框架而非真实实验平台。
