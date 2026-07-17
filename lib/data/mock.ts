import type { DemoScenario, WaitingSession } from "../types";
import {
  calculateCostPerEffectiveLead,
  type ChangeDirection,
  type ChangeImpact,
} from "../metricChange";

type KpiCard = {
  label: string;
  value: string;
  delta: string;
  changeDirection: ChangeDirection;
  changeImpact: ChangeImpact;
  hint: string;
};

type AdGroupPerformance = {
  name: string;
  clicks: number;
  openRate: number;
  leadRate: number;
  adSpend: number;
  validLeadCount: number;
  performanceDirection: ChangeDirection;
  performanceImpact: ChangeImpact;
};

type ExperimentMetric = {
  metric: string;
  definition: string;
  control: number;
  treatment: number;
  lift: string;
  changeDirection: ChangeDirection;
  changeImpact: ChangeImpact;
  ci: string;
  pValue: string;
  significant: boolean;
  isPrimary?: boolean;
};

// ===== Dashboard 模拟数据（全部为模拟数据）=====

export const FUNNEL_STEPS = [
  { key: "click", label: "广告点击", value: 10000 },
  { key: "arrive", label: "私信到达", value: 8200 },
  { key: "open", label: "用户开口", value: 5000 },
  { key: "valid_session", label: "有效会话", value: 3750 },
  { key: "lead_card", label: "留资卡展示", value: 2300 },
  { key: "lead_submit", label: "留资提交", value: 920 },
  { key: "valid_lead", label: "有效线索", value: 690 },
];

export const DASHBOARD_COST_INPUTS = {
  adSpend: 36018,
  validLeadCount: 690,
} as const;

const dashboardCostPerEffectiveLead =
  calculateCostPerEffectiveLead(
    DASHBOARD_COST_INPUTS.adSpend,
    DASHBOARD_COST_INPUTS.validLeadCount,
  ) ?? 0;

export const KPI_CARDS: KpiCard[] = [
  { label: "今日私信进线", value: "8,200", delta: "+6.3%", changeDirection: "up", changeImpact: "positive", hint: "广告点击带来的私信到达数" },
  { label: "用户开口率", value: "61.0%", delta: "-4.2%", changeDirection: "down", changeImpact: "negative", hint: "私信到达后发出首条消息的比例" },
  { label: "有效会话率", value: "75.0%", delta: "+2.1%", changeDirection: "up", changeImpact: "positive", hint: "命中有效业务意图，并至少完成一项有效业务动作的比例" },
  { label: "开口→留资转化率", value: "18.4%", delta: "+1.8%", changeDirection: "up", changeImpact: "positive", hint: "留资提交 / 用户开口（920 / 5,000）" },
  { label: "有效线索率", value: "75.0%", delta: "+3.0%", changeDirection: "up", changeImpact: "positive", hint: "留资中电话可联通且需求真实的比例" },
  { label: "单条有效线索成本", value: `¥${dashboardCostPerEffectiveLead.toFixed(1)}`, delta: "-8.5%", changeDirection: "down", changeImpact: "positive", hint: "广告消耗 ÷ 有效线索数（¥36,018 ÷ 690 = ¥52.2）" },
  { label: "AI 接待比例", value: "82.6%", delta: "+5.4%", changeDirection: "up", changeImpact: "positive", hint: "由 AI 完成首响与主要接待的会话占比" },
  { label: "商家平均首响时长", value: "4.2s", delta: "-63%", changeDirection: "down", changeImpact: "positive", hint: "AI 接待下的平均首次响应时间" },
];

export const TREND_7D = [
  { day: "07-11", 开口率: 57, 开口留资率: 15.2, 有效线索率: 70 },
  { day: "07-12", 开口率: 58, 开口留资率: 15.8, 有效线索率: 71 },
  { day: "07-13", 开口率: 60, 开口留资率: 16.5, 有效线索率: 72 },
  { day: "07-14", 开口率: 63, 开口留资率: 17.1, 有效线索率: 74 },
  { day: "07-15", 开口率: 64, 开口留资率: 17.6, 有效线索率: 73 },
  { day: "07-16", 开口率: 65, 开口留资率: 18.0, 有效线索率: 74 },
  { day: "07-17", 开口率: 61, 开口留资率: 18.4, 有效线索率: 75 },
];

export const DIAGNOSIS = [
  {
    level: "warn" as const,
    title: "用户开口率较昨日下降 4.2%",
    detail: "主要下降来自「旧房翻新·工长直签」广告组：该组素材承诺“老房 15 天焕新”，但私信欢迎语仍是通用话术，与素材承诺不一致，用户进线后流失。",
    action: "建议：为该广告组配置与素材一致的欢迎语与快捷问题（如“老房翻新工期怎么算”）。",
  },
  {
    level: "error" as const,
    title: "知识库「旧房拆改费用」未命中率偏高",
    detail: "近 7 天该类问题 47 次进线，知识库命中率仅 38%，AI 多次回复“需人工确认”，拉低有效会话率。",
    action: "建议：在知识库补充“拆改费用占比”“拆改计价方式”条目（知识库页已生成待补充建议）。",
  },
  {
    level: "info" as const,
    title: "AI 动态接待组合方案实验组表现优于对照组",
    detail: "实验进行 14 天：模拟主指标「私信到达→有效线索」为实验组 9.2% vs 对照组 7.0%，且护栏未触发预注册中止线。详见「实验分析」页。",
    action: "建议：真实商家级数据完成聚类稳健分析且全部护栏未越线后，再评估灰度放量。",
  },
];

export const AD_GROUPS: AdGroupPerformance[] = [
  { name: "旧房翻新·工长直签", clicks: 3200, openRate: 52, leadRate: 14.1, adSpend: 8520.7, validLeadCount: 139, performanceDirection: "down", performanceImpact: "negative" },
  { name: "整装套餐·拎包入住", clicks: 2800, openRate: 64, leadRate: 20.2, adSpend: 11352.5, validLeadCount: 239, performanceDirection: "up", performanceImpact: "positive" },
  { name: "局部改造·厨卫焕新", clicks: 2100, openRate: 66, leadRate: 19.8, adSpend: 9114, validLeadCount: 186, performanceDirection: "up", performanceImpact: "positive" },
  { name: "高端定制·设计驱动", clicks: 1900, openRate: 60, leadRate: 17.5, adSpend: 7030.8, validLeadCount: 126, performanceDirection: "flat", performanceImpact: "neutral" },
];

// ===== 私信模拟器：预设场景 =====

export const DEMO_SCENARIOS: DemoScenario[] = [
  {
    id: "price",
    label: "场景 A · 价格咨询",
    tag: "槽位追问",
    description: "用户带部分信息询价，AI 识别已知/缺失槽位，追问而非直接推留资",
    firstMessage: "北京80平旧房装修大概多少钱？",
    expectation: "识别城市/面积/房屋状态，缺装修档次与拆改程度 → 继续追问，不立刻索要电话",
  },
  {
    id: "high_intent",
    label: "场景 B · 高意向用户",
    tag: "动态留资",
    description: "用户主动要求安排量房，判定高意向，立即展示留资卡并可转人工",
    firstMessage: "我想最近一个月开工，能不能安排设计师量房？",
    expectation: "意图=预约量房，阶段=高意向 → 展示留资卡 / 转人工顾问",
  },
  {
    id: "low_confidence",
    label: "场景 C · 承诺类问题",
    tag: "合规护栏",
    description: "用户要求确定工期承诺，AI 拒绝虚假承诺并转人工评估",
    firstMessage: "你们能保证两周内全部装好吗？",
    expectation: "触发禁止承诺规则 → 说明信息不足、不做保证、转人工",
  },
  {
    id: "complaint",
    label: "场景 D · 投诉与负面情绪",
    tag: "人工接管",
    description: "用户抱怨无人回复，AI 致歉、停止推销、立即转人工并生成摘要",
    firstMessage: "你们上次一直没人回复，我不想再等了。",
    expectation: "识别投诉 → 致歉 + 转人工 + 自动生成会话摘要",
  },
  {
    id: "vague",
    label: "场景 E · 模糊需求",
    tag: "意向培育",
    description: "用户只是随便看看，AI 不索要手机号，用案例内容培育意向",
    firstMessage: "我就想先看看，不一定装。",
    expectation: "判定低意向 → 推送案例/指南，不展示留资卡",
  },
];

// ===== 人工接待工作台：模拟等待会话 =====

export const WAITING_SESSIONS: WaitingSession[] = [
  {
    id: "s1",
    userName: "用户_8203（京** ）",
    adSource: "旧房翻新·工长直签",
    intentLabel: "价格咨询 + 预约量房",
    intentLevel: "高意向",
    waitingSeconds: 45,
    summary: {
      demand: "咨询北京80平旧房基础装修报价，并希望近期安排量房。",
      confirmed: ["城市：北京", "面积：80㎡", "房屋状态：旧房", "装修档次：偏基础", "开工时间：一个月内"],
      stage: "高意向",
      unresolved: ["具体拆改程度", "预算范围", "可量房时间"],
      recommendation: "优先确认量房时间，并根据房屋情况提供正式报价。",
    },
    suggestedReply:
      "您好，我是安居焕新的装修顾问小周。看到您想给北京80平的旧房做基础翻新、计划一个月内开工。我们本周四、周六还有免费量房档期，您哪天方便？量房后24小时内给您出正式报价。",
    transcript: [
      { role: "user", text: "北京80平旧房装修大概多少钱？" },
      { role: "ai", text: "北京旧房翻新基础装修参考区间为每平米1100–1500元…请问您期望的装修档次是？" },
      { role: "user", text: "基础装就行，我想这个月就开工，能约量房吗" },
      { role: "ai", text: "已为您转接人工顾问确认量房档期，请稍等。" },
    ],
    status: "waiting",
  },
  {
    id: "s2",
    userName: "用户_7741（海** ）",
    adSource: "整装套餐·拎包入住",
    intentLabel: "投诉",
    intentLevel: "中意向",
    waitingSeconds: 130,
    summary: {
      demand: "用户上次咨询后长时间未获回复，表达不满，有流失风险。",
      confirmed: ["城市：北京", "面积：95㎡", "房屋状态：新房"],
      stage: "初步咨询（情绪负面）",
      unresolved: ["上次未回复的具体问题", "用户当前是否仍有装修需求"],
      recommendation: "先致歉并解决上次遗留问题，重建信任后再谈方案，本次不推销。",
    },
    suggestedReply:
      "实在抱歉让您等了这么久，这是我们的问题。我已经看过您之前的咨询记录，现在由我一对一跟进您的问题，您上次想确认的是95平新房整装的哪部分呢？我马上给您答复。",
    transcript: [
      { role: "user", text: "你们上次一直没人回复，我不想再等了。" },
      { role: "ai", text: "非常抱歉让您久等了…我已经把您的情况优先转给人工顾问。" },
    ],
    status: "waiting",
  },
  {
    id: "s3",
    userName: "用户_6519（通** ）",
    adSource: "局部改造·厨卫焕新",
    intentLabel: "工期咨询（承诺类）",
    intentLevel: "中意向",
    waitingSeconds: 210,
    summary: {
      demand: "用户要求承诺两周内完成厨卫改造，AI 按规则未做承诺，需人工评估。",
      confirmed: ["城市：北京（通州）", "需求：厨房+卫生间局部改造"],
      stage: "初步咨询",
      unresolved: ["房屋现状与拆改量", "是否可接受分区施工", "实际可行工期"],
      recommendation: "解释工期评估逻辑，给出厨卫改造常见工期区间（参考28天案例），引导量房评估。",
    },
    suggestedReply:
      "您好！厨卫局部改造的工期主要看拆改量和瓷砖养护时间，我们西城做过一户28天完成的案例。两周是否可行需要现场评估管线情况，我可以先帮您约一次免费上门评估，您看方便吗？",
    transcript: [
      { role: "user", text: "你们能保证两周内把厨房卫生间都装好吗？" },
      { role: "ai", text: "具体工期需要根据拆改程度和施工方案评估…为您转接人工顾问做专业评估。" },
    ],
    status: "waiting",
  },
];

// ===== 实验分析模拟数据 =====

export const EXPERIMENT_META = {
  name: "AI 动态接待组合方案实验",
  id: "EXP-2026-0703",
  status: "进行中（第 14 天）",
  duration: "2026-07-03 ~ 2026-07-17（计划 21 天）",
  traffic: "家装行业私信流量 20%（对照 10% / 实验 10%）",
  sampleControl: 12480,
  sampleTreatment: 12513,
  primaryMetric: "私信到达 → 有效线索转化率",
  primaryDefinition: "有效线索数 / 私信到达数（按最初商家分组做 ITT）",
  primaryControlLeads: 873,
  primaryTreatmentLeads: 1150,
  hypothesis:
    "动态欢迎语、动态快捷问题与动态留资的组合方案，可以在不触发体验和合规护栏的前提下提升私信到达至有效线索的转化率。",
  control: ["固定欢迎语", "固定快捷问题", "固定在第二轮展示留资卡"],
  treatment: ["根据广告素材生成欢迎语", "根据用户意图生成快捷问题", "根据购买阶段和槽位完整度动态展示留资卡"],
};

export const EXPERIMENT_METRICS: ExperimentMetric[] = [
  { metric: "私信到达→有效线索", definition: "有效线索 / 私信到达（主指标）", control: 7.0, treatment: 9.2, lift: "+31.4%", changeDirection: "up", changeImpact: "positive", ci: "[+18.0%, +44.8%]", pValue: "0.001", significant: true, isPrimary: true },
  { metric: "用户开口率", definition: "用户开口 / 私信到达", control: 55, treatment: 61, lift: "+10.9%", changeDirection: "up", changeImpact: "positive", ci: "[+8.2%, +13.6%]", pValue: "< 0.001", significant: true },
  { metric: "有效会话率", definition: "有效会话 / 用户开口", control: 67, treatment: 75, lift: "+11.9%", changeDirection: "up", changeImpact: "positive", ci: "[+9.1%, +14.7%]", pValue: "< 0.001", significant: true },
  { metric: "留资提交率", definition: "留资提交 / 留资卡展示", control: 31, treatment: 39, lift: "+25.8%", changeDirection: "up", changeImpact: "positive", ci: "[+20.4%, +31.2%]", pValue: "< 0.001", significant: true },
  { metric: "有效线索率", definition: "有效线索 / 留资提交", control: 74, treatment: 80, lift: "+8.1%", changeDirection: "up", changeImpact: "positive", ci: "[+4.9%, +11.3%]", pValue: "0.002", significant: true },
  { metric: "无效线索率", definition: "无效线索 / 留资提交", control: 26, treatment: 20, lift: "-23.1%", changeDirection: "down", changeImpact: "positive", ci: "[-28.6%, -17.6%]", pValue: "0.002", significant: true },
];

export const EXPERIMENT_DECISION_THRESHOLDS = [
  { metric: "主指标", rule: "相对提升 ≥10%，且商家聚类稳健 95% CI 下界 >0" },
  { metric: "AI 错误回答率", rule: "实验组 ≤2.5%，且相对对照上升 ≤0.5 个百分点" },
  { metric: "用户负反馈率", rule: "相对对照上升 ≤0.5 个百分点" },
  { metric: "投诉率", rule: "相对对照上升 ≤0.2 个百分点" },
  { metric: "无效线索率", rule: "相对对照上升 ≤3.0 个百分点" },
  { metric: "过早索要联系方式比例", rule: "实验组 ≤5.0%" },
  { metric: "AI 转人工率", rule: "相对对照上升 ≤3.0 个百分点" },
];

export const GUARDRAIL_METRICS = [
  { metric: "AI 错误回答率", control: 2.1, treatment: 2.3, status: "正常", note: "差异不显著（p=0.41）" },
  { metric: "用户负反馈率", control: 1.8, treatment: 1.5, status: "正常", note: "实验组略优" },
  { metric: "投诉率", control: 0.6, treatment: 0.5, status: "正常", note: "无恶化" },
  { metric: "过早索要联系方式比例", control: 8.4, treatment: 3.1, status: "改善", note: "组合方案下下降；第一阶段不可归因到单一功能" },
  { metric: "AI 转人工率", control: 11.2, treatment: 12.6, status: "关注", note: "上升 1.4 个百分点，未越 +3.0pp 门槛；仍需监控人工承接" },
];

export const EXPERIMENT_SEGMENTS = [
  { segment: "价格咨询意图", controlLead: 33, treatmentLead: 44, note: "该切片差异较大，需验证交互项" },
  { segment: "预约量房意图", controlLead: 58, treatmentLead: 71, note: "两组水平均较高，不做单点归因" },
  { segment: "案例浏览意图", controlLead: 12, treatmentLead: 11, note: "低意向用户不宜推留资卡" },
  { segment: "新商家（<3个月）", controlLead: 27, treatmentLead: 38, note: "该切片点估计差异较大，可能与人工响应能力相关" },
  { segment: "大型连锁商家", controlLead: 36, treatmentLead: 41, note: "该切片点估计差异较小，需结合区间判断" },
];

export const EXPERIMENT_INSIGHTS = [
  "模拟面板显示组合方案在多个漏斗指标上方向一致；第一阶段只能评价整套方案。",
  "价格咨询与预约量房切片的点估计差异较大，需检验交互项并控制多重比较。",
  "新商家与大型连锁的差异可能受人工响应能力影响，不能只凭分层点估计决定放量。",
  "留资提交率与无效线索率同时改善仍属于组合方案结果，单点贡献需通过后续消融验证。",
  "AI 转人工率需结合承诺类问题占比和人工响应能力解释，单看越高或越低都不能判断好坏。",
];

export const EXPERIMENT_CONCLUSION = {
  verdict: "模拟评审：展示读数达到预注册门槛",
  detail:
    "模拟主指标由 7.0% 升至 9.2%（相对 +31.4%），且展示护栏未越线；这不是线上证据。真实实验仍需用商家级原始数据重算聚类稳健区间，单点贡献需由 2A / 2B / 2C 或 factorial design 验证。",
};
