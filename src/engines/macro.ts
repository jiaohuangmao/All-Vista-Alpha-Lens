// ============================================================
// 宏观环境引擎（Macro Engine）— 规格文档第二部分
// 三层流动性 PineScript 框架的 TypeScript 移植
// ============================================================
import type {
  FrontEndFundingState, RatesCurveState, GlobalDollarRiskState,
  SentimentState, MechanicalFlowState, MacroSnapshot, MacroBias, StateColor,
  BreakingNewsItem,
} from "@/src/types";
import { roc, sma, round } from "@/src/lib/indicators";
import { closes } from "@/src/data/provider";
import { liveGex } from "@/src/data/live";

const N = 5; // 默认 ROC 周期

// ---------- 2.1 短端资金压力 ----------
export function computeFrontEndFunding(n = N): FrontEndFundingState {
  const sofrPathPressure = -roc(closes("SR3"), n);
  const fedPathPressure = -roc(closes("ZQ1"), n);
  const twoYPressure = -roc(closes("ZT1"), n);
  const shortBondStress = -roc(closes("SHY"), n);
  const billStress = -roc(closes("BIL"), n); // 不计分
  const dollarPressure = +roc(closes("DXY"), n);

  const score =
    (sofrPathPressure > 0 ? 1 : 0) +
    (fedPathPressure > 0 ? 1 : 0) +
    (twoYPressure > 0 ? 1 : 0) +
    (shortBondStress > 0 ? 1 : 0) +
    (dollarPressure > 0 ? 1 : 0);

  let state: FrontEndFundingState["state"];
  let color: StateColor;
  if (score >= 4) { state = "Front-End Tightening"; color = "red"; }
  else if (score === 3) { state = "Pressure Building"; color = "orange"; }
  else if (score === 2) { state = "Mixed"; color = "yellow"; }
  else { state = "Benign"; color = "green"; }

  return {
    sofrPathPressure: round(sofrPathPressure, 3),
    fedPathPressure: round(fedPathPressure, 3),
    twoYPressure: round(twoYPressure, 3),
    shortBondStress: round(shortBondStress, 3),
    billStress: round(billStress, 3),
    dollarPressure: round(dollarPressure, 3),
    score, state, color,
  };
}

// ---------- 2.2 利率曲线与实际收益率 ----------
export function computeRatesCurve(n = N): RatesCurveState {
  const twoYPressure = -roc(closes("ZT1"), n);
  const tenYPressure = -roc(closes("ZN1"), n);
  const thirtyYPressure = -roc(closes("ZB1"), n);
  const realYieldPressure = -roc(closes("TIP"), n);
  const commodityPressure = +roc(closes("DBC"), n);
  const goldStrength = +roc(closes("GLD"), n);
  const dollarPressure = +roc(closes("DXY"), n);

  const curve2s10sProxy = tenYPressure - twoYPressure;
  const curve10s30sProxy = thirtyYPressure - tenYPressure;
  const beiProxy = tenYPressure - realYieldPressure;

  let state: RatesCurveState["state"];
  let color: StateColor;
  if (realYieldPressure > 0 && beiProxy < 0) { state = "Disinflationary Tightening"; color = "red"; }
  else if (realYieldPressure > 0 && curve10s30sProxy > 0) { state = "Real Yield + Fiscal Pressure"; color = "red"; }
  else if (curve10s30sProxy > 0 && thirtyYPressure > 0) { state = "Long-End / Term Premium Pressure"; color = "orange"; }
  else if (beiProxy > 0 && commodityPressure > 0) { state = "Reflation"; color = "green"; }
  else if (realYieldPressure > 0) { state = "Real Yield Tightening"; color = "orange"; }
  else { state = "Neutral"; color = "gray"; }

  return {
    twoYPressure: round(twoYPressure, 3),
    tenYPressure: round(tenYPressure, 3),
    thirtyYPressure: round(thirtyYPressure, 3),
    realYieldPressure: round(realYieldPressure, 3),
    commodityPressure: round(commodityPressure, 3),
    goldStrength: round(goldStrength, 3),
    dollarPressure: round(dollarPressure, 3),
    curve2s10sProxy: round(curve2s10sProxy, 3),
    curve10s30sProxy: round(curve10s30sProxy, 3),
    beiProxy: round(beiProxy, 3),
    state, color,
  };
}

// ---------- 2.3 全球美元风险 ----------
export function computeGlobalDollarRisk(n = N): GlobalDollarRiskState {
  const dxyPressure = +roc(closes("DXY"), n);
  const cnhPressure = +roc(closes("USDCNH"), n);
  const jpyPressure = +roc(closes("USDJPY"), n);
  const creditStress = (-roc(closes("HYG"), n) + -roc(closes("JNK"), n)) / 2;
  const igStress = -roc(closes("LQD"), n);
  const vixStress = +roc(closes("VIX"), n);
  const vvixStress = +roc(closes("VVIX"), n);
  const moveStress = +roc(closes("MOVE"), n);
  const goldStress = -roc(closes("GLD"), n);
  const spyRoc = roc(closes("SPY"), n);
  const qqqRoc = roc(closes("QQQ"), n);

  const score =
    (dxyPressure > 0 ? 1 : 0) + (cnhPressure > 0 ? 1 : 0) +
    (creditStress > 0 ? 1 : 0) + (igStress > 0 ? 1 : 0) +
    (vixStress > 0 ? 1 : 0) + (vvixStress > 0 ? 1 : 0) +
    (moveStress > 0 ? 1 : 0) + (goldStress > 0 ? 1 : 0);

  const dollarShock = dxyPressure > 0 && creditStress > 0 && moveStress > 0 && goldStress > 0;
  const equityStillHolding = spyRoc <= 0 && qqqRoc <= 0 && creditStress > 0;

  let state: GlobalDollarRiskState["state"];
  let color: StateColor;
  if (dollarShock && score >= 5) { state = "Dollar Liquidity Shock"; color = "red"; }
  else if (score >= 5) { state = "Cross-Asset Risk-Off"; color = "red"; }
  else if (equityStillHolding) { state = "Credit Weak / Equity Holding"; color = "orange"; }
  else if (score >= 3) { state = "Risk Pressure Building"; color = "orange"; }
  else if (score >= 1) { state = "Watch"; color = "yellow"; }
  else { state = "Calm"; color = "green"; }

  return {
    dxyPressure: round(dxyPressure, 3),
    cnhPressure: round(cnhPressure, 3),
    jpyPressure: round(jpyPressure, 3),
    creditStress: round(creditStress, 3),
    igStress: round(igStress, 3),
    vixStress: round(vixStress, 3),
    vvixStress: round(vvixStress, 3),
    moveStress: round(moveStress, 3),
    goldStress: round(goldStress, 3),
    score, dollarShock, equityStillHolding, state, color,
  };
}

// ---------- 2.4 市场情绪与突发事件 ----------

/** CTA 仓位代理：SPY/QQQ 价格相对 20/50/100/200 日均线位置，每条均线 12.5% */
export function computeCtaPositioning(): number {
  let pct = 0;
  for (const sym of ["SPY", "QQQ"]) {
    const c = closes(sym);
    const price = c[c.length - 1];
    for (const len of [20, 50, 100, 200]) {
      if (price > sma(c, len)) pct += 12.5;
    }
  }
  return round(pct / 2, 1);
}

const DEMO_NEWS: BreakingNewsItem[] = [
  {
    headline: "美联储官员暗示对进一步降息保持耐心，短端利率预期重新定价",
    publishedAt: new Date().toISOString(),
    sentiment: "Bearish", scope: "GLOBAL_RISK",
  },
  {
    headline: "多家云巨头上调本财年 AI Capex 指引，光模块与数据中心电力链受益",
    publishedAt: new Date().toISOString(),
    sentiment: "Bullish", scope: "SECTOR", affected: "光模块/数据中心电力",
  },
  {
    headline: "半导体板块遭遇获利了结，费城半导体指数放量回落",
    publishedAt: new Date().toISOString(),
    sentiment: "Bearish", scope: "SECTOR", affected: "半导体",
  },
];

export function computeSentiment(): SentimentState {
  // demo 值由全球风险状态派生，live 模式接 CNN / CBOE API
  const risk = computeGlobalDollarRisk();
  const fearGreedIndex = Math.max(5, Math.min(95, Math.round(55 - risk.score * 5)));
  const fearGreedLabel =
    fearGreedIndex < 25 ? "Extreme Fear" :
    fearGreedIndex < 45 ? "Fear" :
    fearGreedIndex <= 55 ? "Neutral" :
    fearGreedIndex <= 75 ? "Greed" : "Extreme Greed";
  const putCallRatio = round(0.85 + risk.score * 0.06, 3);
  const pcrLabel =
    putCallRatio > 1.2 ? "Extreme Pessimism" :
    putCallRatio < 0.7 ? "Extreme Optimism" : "Neutral";
  return {
    fearGreedIndex, fearGreedLabel,
    putCallRatio, pcrLabel,
    ctaPositioningPct: computeCtaPositioning(),
    breakingNews: DEMO_NEWS,
  };
}

// ---------- 2.5 机构机制性交易监控 ----------
export function computeMechanicalFlow(now = new Date()): MechanicalFlowState {
  const day = now.getDate();
  const month = now.getMonth() + 1;
  const daysInMonth = new Date(now.getFullYear(), month, 0).getDate();
  // 近似：月末最后 5 个交易日 ≈ 最后 7 个日历日；季末最后 10 个交易日 ≈ 最后 14 个日历日
  const eomRebalanceActive = day > daysInMonth - 7;
  const eoqRebalanceActive = [3, 6, 9, 12].includes(month) && day > daysInMonth - 14;

  // Dealer Net Gamma：live 模式取 Unusual Whales SPY Spot GEX，否则用 demo 值
  const dealerNetGamma = liveGex() ?? -1.8; // 单位：十亿美元
  const zeroDteVolumePct = 43.5;

  return {
    eomRebalanceActive,
    eoqRebalanceActive,
    rebalanceWinners: ["半导体", "AI 硬件卖方"],
    rebalanceLosers: ["软件", "网络安全"],
    dealerNetGamma,
    gexRegime: dealerNetGamma >= 0 ? "POSITIVE" : "NEGATIVE",
    zeroDteVolumePct,
    zeroDteAlert: zeroDteVolumePct > 40,
  };
}

// ---------- 2.6 综合 Macro Bias ----------
export function computeMacroBias(
  fe: FrontEndFundingState,
  rates: RatesCurveState,
  risk: GlobalDollarRiskState,
  sent: SentimentState,
): { bias: MacroBias; composite: number; longMult: number; shortMult: number } {
  // 综合宏观风险评分 0-100（越高越 Risk-Off）
  const composite = Math.round(
    (fe.score / 5) * 30 +
    (risk.score / 8) * 40 +
    (rates.color === "red" ? 15 : rates.color === "orange" ? 8 : rates.state === "Reflation" ? 0 : 5) +
    ((100 - sent.fearGreedIndex) / 100) * 15,
  );

  const easing = fe.state === "Benign" && risk.state === "Calm";
  const reflation = rates.state === "Reflation";
  const extremeFear = sent.fearGreedIndex < 25 || sent.putCallRatio > 1.2;

  let bias: MacroBias;
  if (risk.state === "Dollar Liquidity Shock" || risk.state === "Cross-Asset Risk-Off") {
    bias = "STRONG_BEAR";
  } else if (fe.score >= 3 && risk.creditStress > 0) {
    bias = "BEAR";
  } else if (easing && extremeFear) {
    bias = "STRONG_BULL";
  } else if (reflation && fe.score <= 2) {
    bias = "BULL";
  } else {
    bias = "NEUTRAL";
  }

  const longMult = bias === "STRONG_BULL" ? 1.5 : bias === "BULL" ? 1.2 : bias === "BEAR" || bias === "STRONG_BEAR" ? 0.85 : 1.0;
  const shortMult = bias === "STRONG_BEAR" ? 1.5 : bias === "BEAR" ? 1.2 : bias === "BULL" || bias === "STRONG_BULL" ? 0.85 : 1.0;

  return { bias, composite, longMult, shortMult };
}

// ---------- 快照组装 ----------
export function buildMacroSnapshot(): MacroSnapshot {
  const frontEnd = computeFrontEndFunding();
  const rates = computeRatesCurve();
  const globalRisk = computeGlobalDollarRisk();
  const sentiment = computeSentiment();
  const mechanical = computeMechanicalFlow();
  const { bias, composite, longMult, shortMult } = computeMacroBias(frontEnd, rates, globalRisk, sentiment);
  return {
    createdAt: new Date().toISOString(),
    frontEnd, rates, globalRisk, sentiment, mechanical,
    compositeMacroScore: composite,
    macroBias: bias,
    longWeightMultiplier: longMult,
    shortWeightMultiplier: shortMult,
  };
}
