import { describe, expect, it } from "vitest";
import {
  analyze,
  classifyIntent,
  computeLeadScore,
  detectEmotion,
  extractSlots,
  EMPTY_SLOTS,
  initialState,
  searchKB,
} from "../lib/engine/engine";
import { KB_SEED } from "../lib/data/kb";

describe("槽位提取", () => {
  it("从价格咨询中提取城市/面积/房屋状态", () => {
    const slots = extractSlots("北京80平旧房装修大概多少钱？", { ...EMPTY_SLOTS });
    expect(slots.city).toBe("北京");
    expect(slots.area).toBe("80㎡");
    expect(slots.property_type).toBe("旧房");
  });

  it("跨轮次累积槽位", () => {
    const s1 = extractSlots("北京的房子", { ...EMPTY_SLOTS });
    const s2 = extractSlots("大概90平米，预算15万", s1);
    expect(s2.city).toBe("北京");
    expect(s2.area).toBe("90㎡");
    expect(s2.budget).toBe("15万");
  });
});

describe("意图识别", () => {
  it("识别价格咨询", () => {
    expect(classifyIntent("装修大概多少钱").intent).toBe("price_inquiry");
  });
  it("识别预约量房（优先于价格）", () => {
    expect(classifyIntent("能不能安排设计师量房？").intent).toBe("book_measure");
  });
  it("识别投诉", () => {
    expect(classifyIntent("你们上次一直没人回复，我不想再等了").intent).toBe("complaint");
  });
  it("识别人工请求", () => {
    expect(classifyIntent("转人工").intent).toBe("human_request");
  });
  it("未知输入归为其他", () => {
    const r = classifyIntent("在吗");
    expect(r.intent).toBe("other");
    expect(r.confidence).toBeLessThan(0.5);
  });
});

describe("情绪与风险", () => {
  it("识别负面情绪", () => {
    expect(detectEmotion("太差了，我很失望")).toBe("negative");
  });
});

describe("知识检索", () => {
  it("价格问题命中北京旧房价格知识", () => {
    const hits = searchKB("北京旧房翻新多少钱", KB_SEED);
    expect(hits.length).toBeGreaterThan(0);
    expect(hits.map((h) => h.entry.id)).toContain("kb_price_beijing_old_house");
  });
  it("不返回已过期知识", () => {
    const hits = searchKB("618装修节活动", KB_SEED);
    expect(hits.map((h) => h.entry.id)).not.toContain("kb_price_expired_promo");
  });
});

describe("端到端决策：五个预设场景", () => {
  it("场景A 价格咨询：追问缺失槽位，不立刻推留资卡", () => {
    const { decision } = analyze("北京80平旧房装修大概多少钱？", initialState(), KB_SEED);
    expect(decision.intent).toBe("price_inquiry");
    expect(decision.missing_slots).toContain("renovation_level");
    expect(decision.next_action).toBe("ask_follow_up");
    expect(decision.should_show_lead_form).toBe(false);
    expect(decision.should_handoff).toBe(false);
  });

  it("场景B 高意向：预约量房触发留资卡", () => {
    const { decision } = analyze(
      "我想最近一个月开工，能不能安排设计师量房？",
      initialState(),
      KB_SEED
    );
    expect(decision.intent).toBe("book_measure");
    expect(decision.purchase_stage).toBe("intent");
    expect(decision.should_show_lead_form).toBe(true);
  });

  it("场景C 承诺类问题：拒绝承诺并转人工", () => {
    const { decision } = analyze("你们能保证两周内全部装好吗？", initialState(), KB_SEED);
    expect(decision.next_action).toBe("hedge_and_handoff");
    expect(decision.should_handoff).toBe(true);
    expect(decision.risk_level).toBe("high");
    expect(decision.reply).not.toContain("保证两周");
  });

  it("场景D 投诉：致歉、不推销、转人工并生成摘要", () => {
    const { decision } = analyze("你们上次一直没人回复，我不想再等了。", initialState(), KB_SEED);
    expect(decision.next_action).toBe("apologize_handoff");
    expect(decision.should_handoff).toBe(true);
    expect(decision.should_show_lead_form).toBe(false);
    expect(decision.handoff_summary).toBeDefined();
    expect(decision.reply).toContain("抱歉");
  });

  it("场景E 模糊需求：低意向推案例，不索要联系方式", () => {
    const { decision } = analyze("我就想先看看，不一定装。", initialState(), KB_SEED);
    expect(decision.purchase_stage).toBe("awareness");
    expect(decision.next_action).toBe("show_case");
    expect(decision.should_show_lead_form).toBe(false);
    expect(decision.reply).not.toContain("手机号");
    expect(decision.reply).not.toContain("联系方式");
  });
});

describe("全局策略护栏", () => {
  it("用户拒绝留资后不再推留资卡", () => {
    const state = initialState();
    state.leadFormDeclined = true;
    const { decision } = analyze("我想约设计师量房，这个月开工", state, KB_SEED);
    expect(decision.should_show_lead_form).toBe(false);
  });

  it("多轮补全槽位后价格咨询可推留资卡", () => {
    let state = initialState();
    let r = analyze("北京80平旧房装修大概多少钱？", state, KB_SEED);
    r = analyze("基础装修就行，这个月想开工，预算12万", r.nextState, KB_SEED);
    expect(r.decision.lead_score).toBeGreaterThanOrEqual(60);
    expect(r.decision.should_show_lead_form).toBe(true);
  });

  it("意向评分在 0-100 范围内", () => {
    const state = initialState();
    state.userTurns = 50;
    const score = computeLeadScore(
      { ...state, slots: extractSlots("北京80平旧房这个月开工预算20万约量房要电话", { ...EMPTY_SLOTS }) },
      "book_measure",
      "北京80平旧房这个月开工预算20万约量房，怎么联系"
    );
    expect(score).toBeLessThanOrEqual(100);
    expect(score).toBeGreaterThanOrEqual(0);
  });
});
