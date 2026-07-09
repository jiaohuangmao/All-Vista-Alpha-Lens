// ============================================================
// All-Vista Alpha Lens — 核心 TypeScript 接口定义
// ============================================================

// ---------- 宏观引擎（Macro Engine） ----------

export type MacroBias = "STRONG_BEAR" | "BEAR" | "NEUTRAL" | "BULL" | "STRONG_BULL";

export type StateColor = "green" | "yellow" | "orange" | "red" | "gray";

/** 2.1 短端资金压力（Front-End Funding Proxy） */
export interface FrontEndFundingState {
  sofrPathPressure: number;
  fedPathPressure: number;
  twoYPressure: number;
  shortBondStress: number;
  billStress: number; // 不计入评分
  dollarPressure: number;
  score: number; // 0-5
  state: "Front-End Tightening" | "Pressure Building" | "Mixed" | "Benign";
  color: StateColor;
}

/** 2.2 利率曲线与实际收益率（Rates Real Yield Curve Proxy） */
export interface RatesCurveState {
  twoYPressure: number;
  tenYPressure: number;
  thirtyYPressure: number;
  realYieldPressure: number;
  commodityPressure: number;
  goldStrength: number;
  dollarPressure: number;
  curve2s10sProxy: number;
  curve10s30sProxy: number;
  beiProxy: number;
  state:
    | "Disinflationary Tightening"
    | "Real Yield + Fiscal Pressure"
    | "Long-End / Term Premium Pressure"
    | "Reflation"
    | "Real Yield Tightening"
    | "Neutral";
  color: StateColor;
}

/** 2.3 全球美元风险（Global Dollar Risk Proxy） */
export interface GlobalDollarRiskState {
  dxyPressure: number;
  cnhPressure: number;
  jpyPressure: number;
  creditStress: number;
  igStress: number;
  vixStress: number;
  vvixStress: number;
  moveStress: number;
  goldStress: number;
  score: number; // 0-8
  dollarShock: boolean;
  equityStillHolding: boolean;
  state:
    | "Dollar Liquidity Shock"
    | "Cross-Asset Risk-Off"
    | "Credit Weak / Equity Holding"
    | "Risk Pressure Building"
    | "Watch"
    | "Calm";
  color: StateColor;
}

/** 2.4 市场情绪与突发事件 */
export interface SentimentState {
  fearGreedIndex: number; // 0-100
  fearGreedLabel: "Extreme Fear" | "Fear" | "Neutral" | "Greed" | "Extreme Greed";
  putCallRatio: number;
  pcrLabel: "Extreme Pessimism" | "Neutral" | "Extreme Optimism";
  ctaPositioningPct: number; // 0-100（基于 SPY/QQQ 20/50/100/200 MA）
  breakingNews: BreakingNewsItem[];
}

export interface BreakingNewsItem {
  headline: string;
  publishedAt: string;
  sentiment: "Bullish" | "Bearish" | "Neutral";
  scope: "GLOBAL_RISK" | "SECTOR" | "TICKER";
  affected?: string; // 板块或个股
}

/** 2.5 机构机制性交易监控 */
export interface MechanicalFlowState {
  eomRebalanceActive: boolean; // 月末最后 5 个交易日
  eoqRebalanceActive: boolean; // 季末最后 10 个交易日
  rebalanceWinners: string[]; // 预测被动卖出压力的板块
  rebalanceLosers: string[]; // 预测潜在买入支撑的板块
  dealerNetGamma: number; // 美元 GEX（十亿）
  gexRegime: "POSITIVE" | "NEGATIVE"; // 正 Gamma 压波动 / 负 Gamma 放大波动
  zeroDteVolumePct: number; // 0DTE 占总期权成交量比例
  zeroDteAlert: boolean; // > 40% 触发日内波动率放大预警
}

/** 2.6 综合宏观输出 */
export interface MacroSnapshot {
  createdAt: string;
  frontEnd: FrontEndFundingState;
  rates: RatesCurveState;
  globalRisk: GlobalDollarRiskState;
  sentiment: SentimentState;
  mechanical: MechanicalFlowState;
  compositeMacroScore: number; // 0-100（越高越 Risk-Off）
  macroBias: MacroBias;
  /** 权重调整规则：Strong Bear 空 ×1.5；Bear 空 ×1.2；Bull 多 ×1.2；Strong Bull 多 ×1.5 */
  longWeightMultiplier: number;
  shortWeightMultiplier: number;
}

// ---------- 板块轮动引擎（Rotation Engine） ----------

export type ThemeKey =
  | "semi" | "soft" | "cloud" | "cyber" | "robot" | "ai"
  | "opt" | "mem" | "infra" | "hyp" | "hw";

export interface ThemeDefinition {
  key: ThemeKey;
  name: string; // 中文名
  proxy: string | null; // ETF 代理，null 为自建篮子
  basket: string[]; // 自建篮子成分股
}

/** 主题状态代码：-2 派发/撤出, -1 资金撤出, 0 中性观察, 1 早期轮动, 2 确认进入, 3 拥挤主升, 9 无数据 */
export type ThemeStateCode = -2 | -1 | 0 | 1 | 2 | 3 | 9;

export interface ThemeMetrics {
  ratio: number; // themeIndex / QQQ
  rel1: number;
  rel5: number;
  rel20: number;
  rel60: number;
  abs5: number;
  ma20: number;
  ma50: number;
  ma20Prev5: number; // ma20[5]
  rel5Prev5: number; // rel5[5]
  volR: number; // 成交额比率
  dist50: number; // 距50日均线距离 %
  breadth: number; // 广度 0-100
}

export interface ThemeScoreBreakdown {
  trendScore: number; // 0-30
  accScore: number; // 0-25
  volScore: number; // 0-20
  brScore: number; // 0-15
  crowdScore: number; // 0-10
  rawScore: number; // 0-100（满分 82 归一化后）
}

/** 6 种归因分数 */
export interface AttributionScores {
  pairScore: number; // A. 软件/半导体 Pair Unwind
  diffusionScore: number; // B. AI 链条扩散
  crowdUnwindScore: number; // C. 硬件拥挤出清
  buyerShiftScore: number; // D. 云巨头接棒
  deRiskScore: number; // E. 科技内部降风险
  rebalanceScore: number; // F. 月/季再平衡
}

export type ThemeReasonCode =
  | "NO_DATA" | "DISTRIBUTION" | "BETA_FAKE" | "DE_RISK" | "PAIR_UNWIND"
  | "AI_DIFFUSION" | "BUYER_SHIFT" | "REBALANCE" | "CROWD_UNWIND"
  | "CROWDED_RALLY" | "ACTIVE_INFLOW" | "EARLY_ROTATION" | "DEFENSIVE_WATCH"
  | "OUTFLOW" | "NEUTRAL";

export interface ThemeRotationResult {
  theme: ThemeDefinition;
  metrics: ThemeMetrics;
  scores: ThemeScoreBreakdown;
  overExtended: boolean;
  distribution: boolean;
  score: number; // 归一化 0-100
  state: ThemeStateCode;
  stateLabel: string;
  reasonCode: ThemeReasonCode;
  reasonLabel: string;
}

export interface RotationSnapshot {
  createdAt: string;
  themes: ThemeRotationResult[];
  attribution: AttributionScores;
  benchmarkTicker: "QQQ";
}

// ---------- 信号引擎（Signal & Options Engine） ----------

export type SignalStatus = "ACTIVE" | "EXPIRED" | "TARGET_HIT" | "STOPPED_OUT";
export type OptionsStrategy = "LONG_CALL" | "LONG_PUT" | "DEBIT_CALL_SPREAD" | "DEBIT_PUT_SPREAD";
export type IVRegime = "LOW" | "NORMAL" | "HIGH";

export interface SignalCard {
  id: string;
  createdAt: string;
  expiresAt: string; // 信号衰减：默认 3 个交易日后失效
  market: "US" | "CN";
  ticker: string;
  name?: string;
  direction: "LONG" | "SHORT";
  compositeScore: number; // 0-100
  macroBias: MacroBias;
  status: SignalStatus;

  // 正股建议
  equity: {
    entryZoneLow: number;
    entryZoneHigh: number;
    target: number;
    stopLoss: number;
    rewardRiskRatio: number;
  };

  // 期权建议（Level 3，仅美股）
  options?: {
    strategy: OptionsStrategy;
    expiry: string;
    strike: number;
    strike2?: number; // 价差策略第二个行权价
    estimatedPremium: number;
    maxLoss: number;
    targetReturn: number;
    rewardRiskRatio: number;
    ivPercentile: number;
    ivRegime: IVRegime; // HIGH 时自动切换为价差策略
    isWeeklyExpiry: boolean;
    is0DTE: boolean;
    gexRegime?: "POSITIVE" | "NEGATIVE";
  };

  // 触发逻辑说明
  triggers: {
    technical: string;
    optionsFlow?: string;
    capitalFlow: string;
    sentiment?: string;
    catalyst?: string;
  };

  // 子因子分数
  subScores: {
    technical: number;
    optionsFlow: number;
    capitalFlow: number;
    sentiment: number;
    catalyst: number;
  };
}

// ---------- 扫描引擎 ----------

export type PatternType = "VOLUME_BREAKOUT" | "GAP_HOLD" | "BREAKDOWN" | "NONE";

export interface ScanCandidate {
  ticker: string;
  name: string;
  market: "US" | "CN";
  theme?: ThemeKey;
  price: number;
  pattern: PatternType;
  patternDetail: string;
  subScores: SignalCard["subScores"];
  compositeScore: number;
  direction: "LONG" | "SHORT";
  shortTripleConfirmed?: boolean; // 做空三重确认
  ivPercentile?: number;
  catalystDates?: { type: string; date: string; description: string }[];
}

/** 观察池条目：通过扫描但未达信号门槛的候选（如 Bear 环境被压制的 Long） */
export interface WatchPoolEntry {
  ticker: string;
  name: string;
  market: "US" | "CN";
  direction: "LONG" | "SHORT";
  rawScore: number; // 扫描原始综合分
  adjustedScore: number; // 应用 Macro Bias 权重后
  requiredScore: number; // 当前环境下的入选门槛
  gap: number; // 距门槛差距（requiredScore - adjustedScore）
  filterReason: string; // 被过滤原因
  pattern: PatternType;
  patternDetail: string;
  macroBias: MacroBias;
}

// ---------- 回测引擎 ----------

export interface PatternBacktestResult {
  pattern: PatternType;
  horizonDays: 5 | 10 | 20;
  winRate: number;
  avgReturn: number;
  maxDrawdown: number;
  rewardRiskRatio: number;
  sampleSize: number;
}

export interface OptionsEVResult {
  strategy: OptionsStrategy;
  ivRegime: IVRegime;
  macroRegime: "Bull" | "Neutral" | "Bear";
  expectedValue: number; // 每 1 美元权利金的期望值
  winRate: number;
  sampleSize: number;
}

export interface WeightOptimizationResult {
  weights: {
    technical: number;
    optionsFlow: number;
    capitalFlow: number;
    sentiment: number;
    catalyst: number;
  };
  sharpeRatio: number;
  isDefault: boolean;
}

// ---------- 数据层 ----------

export interface OHLCVBar {
  date: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface SeriesMap {
  [symbol: string]: OHLCVBar[];
}
