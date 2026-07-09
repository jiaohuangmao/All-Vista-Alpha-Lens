// ============================================================
// 板块轮动引擎（Rotation Engine）— 规格文档第三部分
// Tech Theme Rotation Monitor v2 PineScript 框架移植
// ============================================================
import type {
  ThemeDefinition, ThemeKey, ThemeMetrics, ThemeScoreBreakdown,
  ThemeRotationResult, ThemeStateCode, ThemeReasonCode,
  AttributionScores, RotationSnapshot,
} from "@/src/types";
import { roc, sma, cap100, round } from "@/src/lib/indicators";
import { closes, dollarVolumes, basketIndex, basketDollarVolume } from "@/src/data/provider";

export const TREND_LEN = 20;
export const SLOW_LEN = 50;
export const VOL_LEN = 20;
export const RATIO_TRIGGER = 1.5; // %

export const THEMES: ThemeDefinition[] = [
  { key: "semi", name: "半导体", proxy: "SMH", basket: [] },
  { key: "soft", name: "软件", proxy: "IGV", basket: [] },
  { key: "cloud", name: "云计算", proxy: "SKYY", basket: [] },
  { key: "cyber", name: "网络安全", proxy: "CIBR", basket: [] },
  { key: "robot", name: "机器人/自动化", proxy: "BOTZ", basket: [] },
  { key: "ai", name: "AI 综合", proxy: "AIQ", basket: [] },
  { key: "opt", name: "光模块/光通信", proxy: null, basket: ["ANET", "CIEN", "COHR", "LITE", "AAOI"] },
  { key: "mem", name: "储存/存储", proxy: null, basket: ["MU", "WDC", "STX"] },
  { key: "infra", name: "数据中心电力散热", proxy: null, basket: ["VRT", "ETN", "PWR", "CEG", "GEV"] },
  { key: "hyp", name: "云巨头/AI Capex 买方", proxy: null, basket: ["MSFT", "AMZN", "GOOGL", "META"] },
  { key: "hw", name: "AI 硬件卖方", proxy: null, basket: ["NVDA", "AVGO", "AMD", "ANET"] },
];

const STATE_LABELS: Record<ThemeStateCode, string> = {
  [-2]: "派发/撤出", [-1]: "资金撤出", 0: "中性观察",
  1: "早期轮动", 2: "确认进入", 3: "拥挤主升", 9: "无数据",
};

const REASON_LABELS: Record<ThemeReasonCode, string> = {
  NO_DATA: "无数据", DISTRIBUTION: "派发撤出", BETA_FAKE: "Beta 假强",
  DE_RISK: "内部降风险", PAIR_UNWIND: "Pair unwind", AI_DIFFUSION: "AI 链条扩散",
  BUYER_SHIFT: "云巨头接棒", REBALANCE: "月/季再平衡", CROWD_UNWIND: "拥挤出清",
  CROWDED_RALLY: "拥挤主升", ACTIVE_INFLOW: "主动流入", EARLY_ROTATION: "早期轮动",
  DEFENSIVE_WATCH: "抗跌观察", OUTFLOW: "派发撤出", NEUTRAL: "中性",
};

// ------------------------------------------------------------
// 指标 & 评分
// ------------------------------------------------------------

function themeIndexSeries(t: ThemeDefinition): { idx: number[]; dv: number[] } {
  if (t.proxy) return { idx: closes(t.proxy), dv: dollarVolumes(t.proxy) };
  return { idx: basketIndex(t.basket), dv: basketDollarVolume(t.basket) };
}

/** 篮子广度：成分股 5 日绝对涨幅 > 0 的占比；ETF 代理用自身 rel/abs 派生 */
function themeBreadth(t: ThemeDefinition): number {
  const members = t.basket.length > 0 ? t.basket : null;
  if (!members) {
    // ETF：以 5 日与 20 日动量同向近似广度
    const c = closes(t.proxy!);
    const r5 = roc(c, 5);
    const r20 = roc(c, 20);
    if (r5 > 0 && r20 > 0) return 75;
    if (r5 > 0 || r20 > 0) return 55;
    return 30;
  }
  const up = members.filter((m) => roc(closes(m), 5) > 0).length;
  return round((up / members.length) * 100, 1);
}

export function computeThemeMetrics(t: ThemeDefinition, qqq: number[]): ThemeMetrics {
  const { idx, dv } = themeIndexSeries(t);
  const len = Math.min(idx.length, qqq.length);
  const theme = idx.slice(-len);
  const bench = qqq.slice(-len);
  const ratio: number[] = theme.map((v, i) => v / bench[i]);

  const last = ratio.length - 1;
  const ma20Series = ratio.map((_, i) => sma(ratio, TREND_LEN, i));
  const rel5Series = ratio.map((_, i) => roc(ratio, 5, i));
  const dvAligned = dv.slice(-len);
  const volR = dvAligned[last] / sma(dvAligned, VOL_LEN);
  const ma50 = sma(ratio, SLOW_LEN);

  return {
    ratio: ratio[last],
    rel1: round(roc(ratio, 1), 3),
    rel5: round(roc(ratio, 5), 3),
    rel20: round(roc(ratio, 20), 3),
    rel60: round(roc(ratio, 60), 3),
    abs5: round(roc(theme, 5), 3),
    ma20: ma20Series[last],
    ma50,
    ma20Prev5: ma20Series[last - 5] ?? ma20Series[last],
    rel5Prev5: rel5Series[last - 5] ?? 0,
    volR: round(volR, 3),
    dist50: round((ratio[last] / ma50 - 1) * 100, 3),
    breadth: themeBreadth(t),
  };
}

export function isOverExtended(m: ThemeMetrics): boolean {
  return m.rel60 > 18 || m.dist50 > 8;
}

export function computeThemeScore(m: ThemeMetrics): ThemeScoreBreakdown & { overExtended: boolean } {
  const overExtended = isOverExtended(m);
  const trendScore =
    (m.ratio > m.ma20 ? 10 : 0) + (m.ratio > m.ma50 ? 10 : 0) + (m.ma20 > m.ma20Prev5 ? 10 : 0);
  const accScore =
    (m.rel5 > 0 ? 8 : 0) + (m.rel5 > m.rel20 / 4 ? 9 : 0) + (m.rel5 > m.rel5Prev5 ? 8 : 0);
  const volScore = m.rel1 > 0 && m.volR >= 1.3 ? 20 : m.rel1 > 0 && m.volR >= 1.0 ? 10 : 0;
  const brScore = m.breadth >= 70 ? 15 : m.breadth >= 50 ? 8 : 0;
  const crowdScore = overExtended ? 0 : 10;
  const raw = trendScore + accScore + volScore + brScore + crowdScore; // 满分 82
  return {
    trendScore, accScore, volScore, brScore, crowdScore,
    rawScore: Math.min(100, round((raw / 82) * 100, 1)), // 满分 82 归一化至 0-100（封顶）
    overExtended,
  };
}

export function isDistribution(m: ThemeMetrics): boolean {
  return m.ratio < m.ma20 && m.rel5 < 0 && m.volR > 1.3 && m.rel1 < 0;
}

export function classifyState(
  score: number, m: ThemeMetrics, overExtended: boolean, distribution: boolean,
): ThemeStateCode {
  if (distribution) return -2;
  if (overExtended && score >= 60) return 3;
  if (score >= 75) return 2;
  if (score >= 60) return 1;
  if (score < 45 && m.rel5 < 0 && m.rel20 < 0) return -1;
  return 0;
}

// ------------------------------------------------------------
// 6 种归因机制（Attribution Engine）
// ------------------------------------------------------------

type ThemeMap = Record<ThemeKey, { m: ThemeMetrics; score: number; overExtended: boolean }>;

export function computeAttribution(tm: ThemeMap, now = new Date()): AttributionScores {
  const semi = tm.semi, soft = tm.soft, opt = tm.opt, mem = tm.mem, infra = tm.infra,
    hyp = tm.hyp, hw = tm.hw, cyber = tm.cyber;

  // A. 软件/半导体 Pair Unwind
  const igv = closes("IGV");
  const smh = closes("SMH");
  const len = Math.min(igv.length, smh.length);
  const softSemiRatio = igv.slice(-len).map((v, i) => v / smh.slice(-len)[i]);
  const softSemi5 = roc(softSemiRatio, 5);
  const semiDownVol = semi.m.rel1 < 0 && semi.m.volR > 1.3;
  const pairScore = cap100(
    (softSemi5 > RATIO_TRIGGER ? 40 : 0) +
    (soft.m.rel5 > 0 ? 20 : 0) +
    (semi.m.rel5 < 0 ? 20 : 0) +
    (semi.overExtended ? 15 : 0) +
    (soft.score >= 60 ? 5 : 0),
  );

  // B. AI 链条扩散（自建篮子 vs SMH 的 5 日比值变化）
  const relVsSemi = (idx: number[]) => {
    const l = Math.min(idx.length, smh.length);
    const r = idx.slice(-l).map((v, i) => v / smh.slice(-l)[i]);
    return roc(r, 5);
  };
  const optVsSemi5 = relVsSemi(basketIndex(["ANET", "CIEN", "COHR", "LITE", "AAOI"]));
  const memVsSemi5 = relVsSemi(basketIndex(["MU", "WDC", "STX"]));
  const infraVsSemi5 = relVsSemi(basketIndex(["VRT", "ETN", "PWR", "CEG", "GEV"]));
  const diffusionScore = cap100(
    (optVsSemi5 > RATIO_TRIGGER ? 25 : 0) +
    (memVsSemi5 > RATIO_TRIGGER ? 25 : 0) +
    (infraVsSemi5 > RATIO_TRIGGER ? 20 : 0) +
    (semi.m.rel5 < 0 ? 15 : 0) +
    (opt.score >= 60 || mem.score >= 60 || infra.score >= 60 ? 15 : 0),
  );

  // C. 硬件拥挤出清
  const crowdUnwindScore = cap100(
    (semi.overExtended ? 30 : 0) + (hw.overExtended ? 20 : 0) +
    (semi.m.rel5 < 0 ? 20 : 0) + (hw.m.rel5 < 0 ? 15 : 0) +
    (semiDownVol ? 15 : 0),
  );

  // D. 云巨头接棒
  const hypIdx = basketIndex(["MSFT", "AMZN", "GOOGL", "META"]);
  const hwIdx = basketIndex(["NVDA", "AVGO", "AMD", "ANET"]);
  const l2 = Math.min(hypIdx.length, hwIdx.length);
  const hypHwRatio = hypIdx.slice(-l2).map((v, i) => v / hwIdx.slice(-l2)[i]);
  const hypHw5 = roc(hypHwRatio, 5);
  // hwScore[5]：以 rel5Prev5 派生的近似历史分数比较
  const hwScoreFalling = hw.m.rel5 < hw.m.rel5Prev5;
  const buyerShiftScore = cap100(
    (hypHw5 > RATIO_TRIGGER ? 30 : 0) +
    (hyp.score >= 60 ? 20 : 0) +
    (hwScoreFalling ? 15 : 0) +
    (hw.m.rel5 < 0 ? 15 : 0) +
    (hyp.m.rel5 > 0 ? 10 : 0) +
    (hyp.m.breadth >= 50 ? 10 : 0),
  );

  // E. 科技内部降风险
  const all = Object.values(tm);
  const weakCount = all.filter((x) => x.m.rel5 < 0).length;
  const absDownCount = all.filter((x) => x.m.abs5 < 0).length;
  const highBeta: ThemeKey[] = ["semi", "hw", "opt", "mem", "robot", "ai", "cloud"];
  const highBetaWeakCount = highBeta.filter((k) => tm[k].m.rel5 < 0).length;
  const deRiskScore = cap100(
    (weakCount >= 8 ? 35 : weakCount >= 6 ? 22 : weakCount >= 4 ? 10 : 0) +
    (absDownCount >= 8 ? 25 : absDownCount >= 6 ? 15 : 0) +
    (highBetaWeakCount >= 5 ? 25 : highBetaWeakCount >= 3 ? 12 : 0) +
    (cyber.m.rel5 > semi.m.rel5 && cyber.m.rel5 > hw.m.rel5 ? 10 : 0) +
    (hyp.m.rel5 > hw.m.rel5 ? 5 : 0),
  );

  // F. 月/季再平衡
  const dayOfMonth = now.getDate();
  const month = now.getMonth() + 1;
  const isMonthTurn = dayOfMonth >= 24 || dayOfMonth <= 3;
  const isQuarterTurn = [3, 6, 9, 12].includes(month) && dayOfMonth >= 20;
  const winnerKeys: ThemeKey[] = ["semi", "hw", "opt", "mem", "infra"];
  const laggardKeys: ThemeKey[] = ["soft", "cloud", "cyber", "robot"];
  const winnerSoldCount = winnerKeys.filter((k) => tm[k].m.rel20 > 5 && tm[k].m.rel5 < 0).length;
  const laggardBounceCount = laggardKeys.filter((k) => tm[k].m.rel20 < 0 && tm[k].m.rel5 > 0).length;
  const rebalanceScore = cap100(
    (isMonthTurn ? 20 : 0) + (isQuarterTurn ? 20 : 0) +
    (winnerSoldCount >= 2 ? 25 : winnerSoldCount === 1 ? 12 : 0) +
    (laggardBounceCount >= 2 ? 20 : laggardBounceCount === 1 ? 10 : 0) +
    (pairScore >= 60 || diffusionScore >= 60 ? 10 : 0),
  );

  return { pairScore, diffusionScore, crowdUnwindScore, buyerShiftScore, deRiskScore, rebalanceScore };
}

// ------------------------------------------------------------
// themeReason 归因优先级判断
// ------------------------------------------------------------

export function themeReason(
  key: ThemeKey, state: ThemeStateCode, score: number, m: ThemeMetrics,
  attr: AttributionScores, qqqRel5: number,
): ThemeReasonCode {
  // betaLift：主题绝对上涨但相对基准并无超额（Beta 带动的假强）
  const betaLift = m.abs5 > 0 && m.rel5 <= 0 && qqqRel5 > 0;

  if (state === 9) return "NO_DATA";
  if (state === -2) return "DISTRIBUTION";
  if (betaLift && score < 60) return "BETA_FAKE";
  if (attr.deRiskScore >= 70 && m.abs5 < 0 && m.rel5 < 0) return "DE_RISK";
  if (key === "soft" && attr.pairScore >= 60) return "PAIR_UNWIND";
  if (["opt", "mem", "infra"].includes(key) && attr.diffusionScore >= 60 && score >= 60) return "AI_DIFFUSION";
  if (key === "hyp" && attr.buyerShiftScore >= 60) return "BUYER_SHIFT";
  if (attr.rebalanceScore >= 65 && state <= 1) return "REBALANCE";
  if (["semi", "hw"].includes(key) && attr.crowdUnwindScore >= 60 && state <= 0) return "CROWD_UNWIND";
  if (state === 3) return "CROWDED_RALLY";
  if (score >= 75) return "ACTIVE_INFLOW";
  if (score >= 60) return "EARLY_ROTATION";
  if (m.abs5 < 0 && m.rel5 > 0) return "DEFENSIVE_WATCH";
  if (m.rel5 < 0 && m.rel20 < 0) return "OUTFLOW";
  return "NEUTRAL";
}

// ------------------------------------------------------------
// 快照组装
// ------------------------------------------------------------

export function buildRotationSnapshot(now = new Date()): RotationSnapshot {
  const qqq = closes("QQQ");
  const qqqRel5 = 0; // 基准相对自身为 0；betaLift 用 QQQ 绝对 5 日涨幅
  const qqqAbs5 = roc(qqq, 5);

  const tm = {} as Record<ThemeKey, { m: ThemeMetrics; score: number; overExtended: boolean }>;
  const partial: { t: ThemeDefinition; m: ThemeMetrics; s: ReturnType<typeof computeThemeScore> }[] = [];

  for (const t of THEMES) {
    const m = computeThemeMetrics(t, qqq);
    const s = computeThemeScore(m);
    tm[t.key] = { m, score: s.rawScore, overExtended: s.overExtended };
    partial.push({ t, m, s });
  }

  const attribution = computeAttribution(tm, now);

  const themes: ThemeRotationResult[] = partial.map(({ t, m, s }) => {
    const distribution = isDistribution(m);
    const state = classifyState(s.rawScore, m, s.overExtended, distribution);
    const reasonCode = themeReason(t.key, state, s.rawScore, m, attribution, qqqAbs5);
    return {
      theme: t,
      metrics: m,
      scores: s,
      overExtended: s.overExtended,
      distribution,
      score: s.rawScore,
      state,
      stateLabel: STATE_LABELS[state],
      reasonCode,
      reasonLabel: REASON_LABELS[reasonCode],
    };
  });

  return { createdAt: now.toISOString(), themes, attribution, benchmarkTicker: "QQQ" };
}
