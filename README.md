# LeadPilot · 生活服务 AI 私信转化助手

**Live Demo：** [https://leadpilot-omega.vercel.app](https://leadpilot-omega.vercel.app) · **[3 分钟面试演示](docs/DEMO_SCRIPT.md#3-分钟标准版)**

> **线上状态：**Vercel Production 已完成干净构建，六个核心页面已通过线上 HTTP 冒烟测试。
>
> **一句话定位：**LeadPilot 用可解释、可配置的 AI 决策，把生活服务广告私信从“用户开口”推进到“有效业务动作、留资或合理转人工”。
>
> **数据声明：本项目是面试概念验证 Demo；所有经营指标、实验读数、会话与用户信息均为模拟数据，不代表任何真实平台或商家的实际效果。请勿输入真实个人信息。**

---

## 一、这个项目解决什么问题

生活服务（家装、婚摄、教培、口腔、家政）线索广告的核心问题，不只是商家回复慢，而是**广告素材、用户意图、商家知识和留资时机之间缺乏协同**：

- 用户点击广告进入私信后无人接待或答非所问 → 开口率、有效会话率低；
- AI/人工过早索要手机号 → 用户反感、无效线索多；
- 商家知识零散在客服脑子里 → 回复口径不一致、出现违规承诺；
- 平台只能看到消耗，看不到"进线 → 留资"漏斗哪一环漏水。

LeadPilot 把这条链路产品化：

```
广告点击 → 私信到达 → 用户开口 → AI 意图识别 → 知识库检索
→ 缺失信息追问 → 购买阶段/意向判断 → 动态留资卡 → 必要时转人工
→ 有效线索 → 漏斗/会话/知识缺口数据回流
```

## 二、核心功能（6 个页面）

| 页面 | 路径 | 展示能力 |
|---|---|---|
| 经营总览 | `/dashboard` | 8 个核心指标卡（含单条有效线索成本 = 广告消耗 ÷ 有效线索数）、7 级转化漏斗、7 日趋势、今日业务诊断、广告组表现 |
| AI 私信模拟器 | `/simulator` | 手机私信界面 + 5 个预设场景 + 右侧实时 AI 决策解释面板（意图/槽位/知识命中/意向评分/风险/动作） |
| 商家知识库 | `/knowledge` | 12 类知识 CRUD、搜索筛选、状态与有效期、完整度评分、冲突提示、高频未命中问题 → 一键生成待补充知识 |
| 意图与策略配置 | `/strategy` | 12 类一级意图（槽位/策略/风险等级）、10 条全局策略、可视化决策流程 |
| 人工接待工作台 | `/workbench` | 模拟器接管队列、AI 会话摘要、推荐话术、一键接管、回复与有效/无效线索状态持久化 |
| 实验与效果分析 | `/experiments` | 商家级分层随机、组合方案实验、聚类效应说明、护栏指标、分层分析与第二阶段消融计划 |

## 产品截图与演示素材

以下三个固定引用均来自当前版本的真实运行页面，由 Playwright 实机采集，不使用设计稿图片冒充。

| 经营总览 | AI 私信模拟器 | 人工接待工作台 |
|---|---|---|
| ![LeadPilot 经营总览实机截图](public/screenshots/dashboard.png) | ![LeadPilot AI 私信模拟器实机截图](public/screenshots/simulator.png) | ![LeadPilot 人工接待工作台实机截图](public/screenshots/workbench.png) |

![LeadPilot 23 秒核心流程实机演示](public/demo/leadpilot-demo.gif)

这段 23 秒 GIF 由当前本地应用实机录制并核验，依次展示价格咨询、动态留资、投诉转人工、工作台接管与线索标记；内容均为模拟数据。

### AI 决策引擎（可离线运行）

三级结构，**没有任何 API Key 时全部核心流程可运行**：

1. **规则层**：关键词加权意图分类（12 类）、正则槽位提取（8 个槽位）、情绪/投诉/承诺类问题检测；
2. **检索层**：本地知识库关键词检索（只检索"已生效"知识，未命中自动记录）；
3. **LLM 层（可选）**：配置 `ANTHROPIC_API_KEY` 后用 Claude 润色回复措辞（不改变决策结果），超时/失败自动降级为本地模板。

引擎输出结构化决策（意图、置信度、购买阶段、槽位、知识命中、意向评分、风险、下一步动作），全部展示在模拟器右侧面板 —— **可解释，不是黑盒 Prompt**。意向评分为规则化评分，仅用于 Demo。

## 三、技术架构

- **框架**：Next.js 16（App Router, Turbopack）+ React 19 + TypeScript
- **样式**：Tailwind CSS v4（未引入 shadcn/ui：本项目组件量小，手写轻量组件可避免依赖注入型 CLI 在离线环境的不确定性）
- **图表**：Recharts；**图标**：Lucide
- **数据**：本地 TS 模块（`lib/data/`）+ localStorage（知识库与 Demo 会话状态持久化），无数据库依赖；状态仅在当前浏览器保存，不冒充服务端多端同步
- **测试**：Vitest（27 个引擎 + 6 个 Session Store + 7 个指标方向与成本口径测试，共 40 个）+ Playwright / Chromium（7 条核心端到端流程）
- **可选 LLM**：`@anthropic-ai/sdk`，仅在配置 Key 时启用，带 8s 超时与静默降级

```
app/                # 6 个页面 + /api/llm 可选润色路由
lib/engine/         # 决策引擎（纯函数，可单测）
lib/data/           # 模拟数据：知识库 36 条、意图配置、漏斗/实验/会话
components/         # 布局与轻量 UI 组件
tests/              # 引擎、共享会话 Store 与指标口径单元测试
e2e/                # Playwright 核心演示链路与异步竞态测试
scripts/            # README 截图与演示录屏的可复现采集脚本
docs/               # PRD / 架构 / 指标 / 实验 / 演示脚本 / 路线图
```

## 四、本地运行

```bash
npm install
npx playwright install chromium  # 首次运行 E2E 前安装浏览器
npm run dev        # http://localhost:3000
npm test           # 单元测试
npm run build      # 生产构建
npm run test:e2e   # Chromium 端到端测试
```

Linux CI 或全新 Linux 环境可使用 `npx playwright install --with-deps chromium`，同时安装 Chromium 所需的系统依赖。

要求 Node.js ≥ 20.9.0（与当前 Next.js 版本一致）。**无需任何 API Key 即可完整演示。**

### 可选：启用 LLM 回复润色

```bash
cp .env.example .env.local
# 填入 ANTHROPIC_API_KEY=sk-ant-...
npm run dev
```

配置后 AI 回复会经 Claude 润色措辞；未配置或调用失败时自动使用本地模板，页面不会因 API 失败而崩溃。

### 部署

这是标准 Next.js Node.js 应用。核心流程不依赖 API Key、数据库、绝对本地路径或真实外部服务；可部署到 Vercel，也可在任何支持 Node.js 的环境自托管：

```bash
npm run build && npm start        # 自托管
# 或 vercel --prod                 # 发布到 Vercel Production
```

Vercel 项目根目录设为仓库根目录，构建命令使用 `npm run build`。`ANTHROPIC_API_KEY` 与 `LLM_MODEL` 都是可选的服务端环境变量；未配置时自动使用本地模板，不影响构建和核心演示。真实 Key 只能放在本地 `.env.local` 或 Vercel 项目设置中，不能提交到仓库，也不能使用 `NEXT_PUBLIC_` 前缀。

当前线上地址为 [leadpilot-omega.vercel.app](https://leadpilot-omega.vercel.app)，已完成 Dashboard、Simulator、Knowledge、Strategy、Workbench 和 Experiments 六个页面的线上冒烟测试。

## 五、3 分钟面试演示（推荐顺序）

1. **经营总览**（30s）：先看漏斗和最大流失点 —— 说明这是对商业结果负责的产品；
2. **AI 私信模拟器**（90s）：点击「场景 A · 价格咨询」，展示槽位追问 → 手动补一句“基础装修，这个月开工” → 动态留资卡出现 → 提交后手机号脱敏；再点「场景 D · 投诉」展示致歉 + 转人工 + 自动摘要；
3. **人工接待工作台**（20s）：从模拟器进入刚转入的会话，展示 AI 摘要、推荐话术与接管状态持久化；
4. **实验与效果分析**（30s）：说明商家级分层随机、第一阶段 bundled 结论边界、聚类效应与护栏；
5. **总结**（10s）：知识与策略产品化，不藏在 Prompt 里；组合方案验证业务价值，单点增益留给第二阶段消融。

完整脚本（30 秒版 / 3 分钟版 / 5 分钟版 / 被打断的跳转方案）见 [docs/DEMO_SCRIPT.md](docs/DEMO_SCRIPT.md)。

## 六、数据与合规声明

- 所有指标、实验结果、会话均为**模拟数据**，页面已逐处标注；
- 不使用任何真实平台内部数据，不使用真实用户隐私数据与真实手机号；
- 留资手机号仅做前端脱敏展示，不存储、不外呼；
- AI 不做知识库外的绝对承诺（最低价/确定工期/零甲醛为内置禁止项）；
- 业务背景使用中性的“生活服务广告平台”，不使用任何平台商标与视觉资产。

## 七、文档索引

| 文档 | 内容 |
|---|---|
| [docs/PRD.md](docs/PRD.md) | 产品需求：背景、三方痛点、目标、漏斗、功能、AI 决策、人机协同、风险治理、上线计划 |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | 产品架构与技术架构、决策引擎设计、数据流 |
| [docs/METRICS.md](docs/METRICS.md) | 北极星/核心/护栏指标体系与口径定义 |
| [docs/EXPERIMENT.md](docs/EXPERIMENT.md) | 商家级分层随机、bundled 实验、聚类稳健推断、护栏与 2A/2B/2C 消融计划 |
| [docs/DEMO_SCRIPT.md](docs/DEMO_SCRIPT.md) | 面试演示脚本（30s / 3min / 5min + 打断应对） |
| [docs/ROADMAP.md](docs/ROADMAP.md) | 迭代路线图：MVP → 多行业 → 平台化 |

## 八、后续可扩展方向

- **多行业模板**：婚纱摄影 / 教育培训 / 口腔医疗 / 家政服务的意图体系、槽位与合规规则已在架构上预留（意图配置与知识分类均为数据驱动）；
- **真实检索**：知识检索从关键词升级为向量检索（Embedding + rerank）；
- **意向模型**：规则化评分升级为在线学习的线索质量模型（以人工标记的有效/无效线索为标签）；
- **广告联动**：欢迎语/快捷问题与广告素材自动对齐，未命中知识反哺素材与定向优化。

---

*LeadPilot 是一个面向产品经理面试的高完成度概念验证项目，不冒充任何真实平台产品。*
