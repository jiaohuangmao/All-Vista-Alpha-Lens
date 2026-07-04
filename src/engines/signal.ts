// ============================================================
// 信号生成与期权策略引擎（Signal & Options Engine）— 第五部分
// 信号卡片 + IV 环境感知策略切换 + 到期日选择 + 信号衰减
// ============================================================
import type { SignalCard, ScanCandidate, MacroSnapshot, OptionsStrategy, IVRegime, WatchPoolEntry } from "@/src/types";
import { sma, round } from "@/src/lib/indicators";
import { getSeries } from "@/src/data/provider";
import { scanUS, scanCN } from "@/src/engines/scanner";
import { buildMacroSnapshot } from "@/src/engines/macro";

const SIGNAL_MIN_SCORE = 55; // 展示阈值
const BEAR_LONG_MIN_SCORE = 65; // Bear 环境下做多信号需更高分数

// ---------- 5.2 IV 环境感知与策略切换 ----------

export function selectIvRegime(ivPercentile: number): IVRegime {
  if (ivPercentile > 70) return "HIGH";
  if (ivPercentile < 30) return "LOW";
  return "NORMAL";
}

export function selectStrategy(direction: "LONG" | "SHORT", ivPercentile: number): OptionsStrategy {
  if (ivPercentile > 70) {
    // 高 IV：价差限损，规避 IV Crush
    return direction === "LONG" ? "DEBIT_CALL_SPREAD" : "DEBIT_PUT_SPREAD";
  }
  return direction === "LONG" ? "LONG_CALL" : "LONG_PUT";
}

/** 到期日选择逻辑 */
export function selectExpiry(pattern: string, hasIntradayCatalyst: boolean, now = new Date()): {
  expiry: Date; isWeekly: boolean; is0DTE: boolean; dte: number;
} {
  const dow = now.getDay(); // 0 Sun - 6 Sat
  const nextFriday = new Date(now);
  const daysToFriday = (5 - dow + 7) % 7 || 7;
  nextFriday.setDate(now.getDate() + daysToFriday);

  if (hasIntradayCatalyst) {
    // 0-1 DTE：仅当日有明确催化剂
    const expiry = new Date(now);
    if (dow >= 1 && dow <= 5) {
      return { expiry, isWeekly: true, is0DTE: true, dte: 0 };
    }
  }
  if (pattern === "VOLUME_BREAKOUT") {
    // 放量横盘突破：3-6 个月，捕捉主升浪
    const expiry = new Date(now);
    expiry.setMonth(expiry.getMonth() + 4);
    // 对齐到当月第三个周五
    expiry.setDate(1);
    let fridays = 0;
    while (fridays < 3) {
      if (expiry.getDay() === 5) fridays++;
      if (fridays < 3) expiry.setDate(expiry.getDate() + 1);
    }
    return { expiry, isWeekly: false, is0DTE: false, dte: Math.round((expiry.getTime() - now.getTime()) / 86400e3) };
  }
  if (pattern === "GAP_HOLD") {
    // 缺口回踩：2-4 周
    const expiry = new Date(now);
    expiry.setDate(now.getDate() + 21);
    while (expiry.getDay() !== 5) expiry.setDate(expiry.getDate() + 1);
    return { expiry, isWeekly: false, is0DTE: false, dte: Math.round((expiry.getTime() - now.getTime()) / 86400e3) };
  }
  // 默认：本周到期（2-5 DTE，周一至周三重点，周四五降权由调用方处理）
  const dte = Math.round((nextFriday.getTime() - now.getTime()) / 86400e3);
  return { expiry: nextFriday, isWeekly: true, is0DTE: false, dte };
}

// ---------- 期权参数构建 ----------

function buildOptions(c: ScanCandidate, gexRegime: "POSITIVE" | "NEGATIVE", now = new Date()): SignalCard["options"] {
  if (c.market !== "US" || c.ivPercentile === undefined) return undefined;
  const ivPct = c.ivPercentile;
  const ivRegime = selectIvRegime(ivPct);
  const strategy = selectStrategy(c.direction, ivPct);
  const hasIntradayCatalyst = (c.catalystDates ?? []).some((d) => {
    const diff = (new Date(d.date).getTime() - now.getTime()) / 86400e3;
    return diff >= 0 && diff < 1.5;
  });
  const { expiry, isWeekly, is0DTE, dte } = selectExpiry(c.pattern, hasIntradayCatalyst, now);

  const price = c.price;
  const step = price > 200 ? 5 : price > 50 ? 2.5 : 1;
  const atm = Math.round(price / step) * step;
  const isSpread = strategy.includes("SPREAD");
  const otmOffset = Math.max(step, Math.round((price * 0.05) / step) * step);
  const strike = atm;
  const strike2 = isSpread
    ? c.direction === "LONG" ? atm + otmOffset : atm - otmOffset
    : undefined;

  // 简化 premium 估算：ATM 期权 ≈ 0.4 × price × IV × sqrt(DTE/365)
  const ivEst = 0.2 + (ivPct / 100) * 0.5;
  const t = Math.max(dte, 1) / 365;
  let premium = 0.4 * price * ivEst * Math.sqrt(t);
  if (isSpread) premium *= 0.45; // 价差净权利金约为单腿的 45%

  const maxLoss = round(premium * 100, 2); // 每张合约
  const targetReturn = isSpread
    ? round((otmOffset - premium) * 100, 2) // 价差最大收益
    : round(premium * 100 * 1.8, 2); // 买方目标 +180%
  const rr = round(targetReturn / maxLoss, 2);

  return {
    strategy,
    expiry: expiry.toISOString().slice(0, 10),
    strike,
    strike2,
    estimatedPremium: round(premium, 2),
    maxLoss,
    targetReturn,
    rewardRiskRatio: rr,
    ivPercentile: ivPct,
    ivRegime,
    isWeeklyExpiry: isWeekly,
    is0DTE,
    gexRegime,
  };
}

// ---------- 正股参数构建 ----------

function buildEquity(c: ScanCandidate): SignalCard["equity"] {
  const bars = getSeries(c.ticker);
  const closes = bars.map((b) => b.close);
  const price = c.price;
  // ATR 近似：14 日平均 (high-low)
  const atr = sma(bars.slice(-14).map((b) => b.high - b.low), 14);
  const risk = Math.max(atr * 1.5, price * 0.02);
  if (c.direction === "LONG") {
    const entryLow = round(price * 0.995, 2);
    const entryHigh = round(price * 1.01, 2);
    const stopLoss = round(price - risk, 2);
    const target = round(price + risk * 2.5, 2);
    return { entryZoneLow: entryLow, entryZoneHigh: entryHigh, target, stopLoss, rewardRiskRatio: round((target - price) / (price - stopLoss), 2) };
  }
  const entryLow = round(price * 0.99, 2);
  const entryHigh = round(price * 1.005, 2);
  const stopLoss = round(price + risk, 2);
  const target = round(price - risk * 2.5, 2);
  return { entryZoneLow: entryLow, entryZoneHigh: entryHigh, target, stopLoss, rewardRiskRatio: round((price - target) / (stopLoss - price), 2) };
}

// ---------- 信号衰减 ----------

/** 默认 3 个交易日后失效 */
export function computeExpiresAt(createdAt: Date): Date {
  const d = new Date(createdAt);
  let added = 0;
  while (added < 3) {
    d.setDate(d.getDate() + 1);
    if (d.getDay() !== 0 && d.getDay() !== 6) added++;
  }
  return d;
}

export function evaluateSignalStatus(
  s: { status: string; expiresAt: string; direction: "LONG" | "SHORT"; equity: SignalCard["equity"] },
  currentPrice: number,
  now = new Date(),
): SignalCard["status"] {
  if (s.direction === "LONG") {
    if (currentPrice >= s.equity.target) return "TARGET_HIT";
    if (currentPrice <= s.equity.stopLoss) return "STOPPED_OUT";
  } else {
    if (currentPrice <= s.equity.target) return "TARGET_HIT";
    if (currentPrice >= s.equity.stopLoss) return "STOPPED_OUT";
  }
  if (now > new Date(s.expiresAt)) return "EXPIRED";
  return "ACTIVE";
}

// ---------- 信号卡片生成主流程 ----------

let signalIdCounter = 0;
function makeId(ticker: string): string {
  signalIdCounter++;
  return `sig-${ticker.toLowerCase().replace(/\./g, "-")}-${Date.now().toString(36)}-${signalIdCounter}`;
}

export function generateSignals(macro?: MacroSnapshot): SignalCard[] {
  return generateSignalsWithPool(macro).signals;
}

/** 观察池最低展示分（调整后），低于此分的候选不进观察池 */
const WATCH_POOL_MIN_SCORE = 45;

/**
 * 完整生成结果：正式信号 + 观察池。
 * 观察池收录“通过扫描但被环境规则过滤”的候选（如 Bear 环境压制的 Long），
 * 便于宏观转向时提前跟踪。
 */
export function generateSignalsWithPool(macro?: MacroSnapshot): { signals: SignalCard[]; watchPool: WatchPoolEntry[] } {
  const m = macro ?? buildMacroSnapshot();
  const now = new Date();
  const candidates = [...scanUS(), ...scanCN()];
  const cards: SignalCard[] = [];
  const watchPool: WatchPoolEntry[] = [];

  const addToPool = (c: ScanCandidate, adjusted: number, required: number, reason: string) => {
    if (adjusted < WATCH_POOL_MIN_SCORE) return; // 分数过低不值得跟踪
    watchPool.push({
      ticker: c.ticker,
      name: c.name,
      market: c.market,
      direction: c.direction,
      rawScore: c.compositeScore,
      adjustedScore: adjusted,
      requiredScore: required,
      gap: round(required - adjusted, 0),
      filterReason: reason,
      pattern: c.pattern,
      patternDetail: c.patternDetail,
      macroBias: m.macroBias,
    });
  };

  for (const c of candidates) {
    // 应用 Macro Bias 权重
    const mult = c.direction === "LONG" ? m.longWeightMultiplier : m.shortWeightMultiplier;
    const adjusted = Math.min(100, Math.round(c.compositeScore * mult));

    // Bear 环境做多信号需更高分数
    const bearSuppressed = (m.macroBias === "BEAR" || m.macroBias === "STRONG_BEAR") && c.direction === "LONG";
    const minScore = bearSuppressed ? BEAR_LONG_MIN_SCORE : SIGNAL_MIN_SCORE;
    if (adjusted < minScore) {
      addToPool(
        c, adjusted, minScore,
        bearSuppressed
          ? `${m.macroBias} 环境做多门槛提高至 ${BEAR_LONG_MIN_SCORE}（权重 ×${m.longWeightMultiplier}）`
          : `低于展示阈值 ${minScore}`,
      );
      continue;
    }

    // 做空信号：无三重确认则要求更高分数
    if (c.direction === "SHORT" && c.market === "US" && !c.shortTripleConfirmed && adjusted < 70) {
      addToPool(c, adjusted, 70, "做空缺少三重确认，门槛提高至 70");
      continue;
    }

    const equity = buildEquity(c);
    const options = buildOptions(c, m.mechanical.gexRegime, now);

    cards.push({
      id: makeId(c.ticker),
      createdAt: now.toISOString(),
      expiresAt: computeExpiresAt(now).toISOString(),
      market: c.market,
      ticker: c.ticker,
      name: c.name,
      direction: c.direction,
      compositeScore: adjusted,
      macroBias: m.macroBias,
      status: "ACTIVE",
      equity,
      options,
      triggers: {
        technical: c.patternDetail,
        optionsFlow: c.market === "US" ? `期权异动强度 ${c.subScores.optionsFlow}/100` : undefined,
        capitalFlow: c.market === "US"
          ? `资金流强度 ${c.subScores.capitalFlow}/100（Dark Pool / SI 跟踪）`
          : `主力净流入 + 北向资金强度 ${c.subScores.capitalFlow}/100`,
        sentiment: `情绪评分 ${c.subScores.sentiment}/100`,
        catalyst: c.catalystDates?.[0] ? `${c.catalystDates[0].description}（${c.catalystDates[0].date}）` : undefined,
      },
      subScores: c.subScores,
    });
  }

  return {
    signals: cards.sort((a, b) => b.compositeScore - a.compositeScore),
    // 观察池排序：距门槛差距小的在前（最接近转正）
    watchPool: watchPool.sort((a, b) => a.gap - b.gap || b.adjustedScore - a.adjustedScore),
  };
}

/** 本周末日期权：本周到期（isWeekly）且 R/R 高的美股期权信号 */
export function weeklyOptionsSignals(): SignalCard[] {
  return generateSignals()
    .filter((s) => s.market === "US" && s.options?.isWeeklyExpiry)
    .sort((a, b) => (b.options?.rewardRiskRatio ?? 0) - (a.options?.rewardRiskRatio ?? 0));
}
