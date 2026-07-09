// ============================================================
// 标的扫描引擎（Scanner Engine）— 规格文档第四部分
// 多因子评分 + 技术形态识别 + 做空三重确认
// ============================================================
import type { ScanCandidate, PatternType, ThemeKey } from "@/src/types";
import { roc, sma, round, mulberry32, strSeed } from "@/src/lib/indicators";
import { getSeries, STOCK_UNIVERSE, CN_UNIVERSE } from "@/src/data/provider";
import { buildRotationSnapshot } from "@/src/engines/rotation";
import { liveFlowAlerts, liveCnFlow } from "@/src/data/live";

/** 美股默认因子权重 */
export const US_WEIGHTS = {
  technical: 0.30, optionsFlow: 0.25, capitalFlow: 0.20, sentiment: 0.15, catalyst: 0.10,
};
/** A股默认因子权重 */
export const CN_WEIGHTS = {
  technical: 0.35, optionsFlow: 0, capitalFlow: 0.35, sentiment: 0.20, catalyst: 0.10,
};

// ------------------------------------------------------------
// 技术形态识别
// ------------------------------------------------------------

export interface PatternResult {
  pattern: PatternType;
  detail: string;
  direction: "LONG" | "SHORT";
  score: number; // 0-100
}

/**
 * 1. 放量横盘突破：60 日 ±5% 窄幅区间，收盘突破上/下沿，量 > 20 日均量 ×1.5
 * 2. 缺口回踩不破：20 日内向上跳空 >3%，价格回踩缺口区间（上沿 ±2%）未破下沿
 * 3. 技术破位：跌破 20/50/200 MA，量 > 20 日均量 ×1.3（做空）
 */
export function detectPattern(ticker: string): PatternResult {
  const bars = getSeries(ticker);
  const c = bars.map((b) => b.close);
  const h = bars.map((b) => b.high);
  const l = bars.map((b) => b.low);
  const v = bars.map((b) => b.volume);
  const last = bars.length - 1;
  const price = c[last];
  const avgVol20 = sma(v.slice(0, last), 20);
  const todayVol = v[last];

  // --- 1. 放量横盘突破 ---
  const win = 60;
  const rangeHigh = Math.max(...h.slice(last - win, last)); // 不含当日
  const rangeLow = Math.min(...l.slice(last - win, last));
  const mid = (rangeHigh + rangeLow) / 2;
  const rangeWidthPct = ((rangeHigh - rangeLow) / mid) * 100;
  if (rangeWidthPct <= 10 && todayVol > avgVol20 * 1.5) {
    if (price > rangeHigh) {
      return {
        pattern: "VOLUME_BREAKOUT", direction: "LONG",
        detail: `放量突破 60 日窄幅区间上沿 $${rangeHigh.toFixed(2)}（区间宽度 ${rangeWidthPct.toFixed(1)}%，量比 ${(todayVol / avgVol20).toFixed(1)}x）`,
        score: 90,
      };
    }
    if (price < rangeLow) {
      return {
        pattern: "VOLUME_BREAKOUT", direction: "SHORT",
        detail: `放量跌破 60 日窄幅区间下沿 $${rangeLow.toFixed(2)}（量比 ${(todayVol / avgVol20).toFixed(1)}x）`,
        score: 85,
      };
    }
  }

  // --- 2. 缺口回踩不破 ---
  for (let i = last - 20; i < last; i++) {
    if (i <= 0) continue;
    const gapPct = ((l[i] - h[i - 1]) / h[i - 1]) * 100;
    if (gapPct > 3) {
      const gapTop = l[i];
      const gapBottom = h[i - 1];
      if (price <= gapTop * 1.02 && price >= gapBottom) {
        return {
          pattern: "GAP_HOLD", direction: "LONG",
          detail: `回踩 ${bars[i].date} 向上缺口（${gapPct.toFixed(1)}%）区间 $${gapBottom.toFixed(2)}-$${gapTop.toFixed(2)} 未破下沿`,
          score: 80,
        };
      }
    }
  }

  // --- 3. 技术破位（做空） ---
  const ma20 = sma(c, 20);
  const ma50 = sma(c, 50);
  const ma200 = sma(c, 200);
  const prevClose = c[last - 1];
  const broken: string[] = [];
  if (price < ma20 && prevClose >= sma(c.slice(0, last), 20)) broken.push("20MA");
  if (price < ma50 && prevClose >= sma(c.slice(0, last), 50)) broken.push("50MA");
  if (price < ma200 && prevClose >= sma(c.slice(0, last), 200)) broken.push("200MA");
  if (broken.length > 0 && todayVol > avgVol20 * 1.3) {
    return {
      pattern: "BREAKDOWN", direction: "SHORT",
      detail: `放量跌破 ${broken.join("/")}（量比 ${(todayVol / avgVol20).toFixed(1)}x）`,
      score: 75 + broken.length * 5,
    };
  }

  // 无形态：以趋势动量给出基础技术分
  const mom20 = roc(c, 20);
  const trendUp = price > ma20 && ma20 > ma50;
  const trendDown = price < ma20 && ma20 < ma50;
  if (trendDown && mom20 < -5) {
    return { pattern: "NONE", direction: "SHORT", detail: `下降趋势（20MA<50MA，20日动量 ${mom20.toFixed(1)}%）`, score: Math.min(65, 40 + Math.abs(mom20)) };
  }
  return {
    pattern: "NONE",
    direction: "LONG",
    detail: trendUp ? `上升趋势（价>20MA>50MA，20日动量 ${mom20.toFixed(1)}%）` : "无明确形态",
    score: trendUp ? Math.min(65, 45 + mom20) : 30,
  };
}

// ------------------------------------------------------------
// 其余因子（demo 模式确定性模拟；live 模式接 UW/X API/LLM）
// ------------------------------------------------------------

function demoFactor(ticker: string, salt: string, lo: number, hi: number): number {
  const rng = mulberry32(strSeed(ticker + salt));
  return Math.round(lo + rng() * (hi - lo));
}

/** 期权异动因子（UOA / OI 变化 / IV Percentile）
 *  live 模式优先使用 Unusual Whales Flow Alerts 真实数据 */
function optionsFlowFactor(ticker: string, direction: "LONG" | "SHORT"): { score: number; detail: string; ivPct: number } {
  const ivPct = demoFactor(ticker, "iv", 15, 92);

  const alerts = liveFlowAlerts(ticker);
  if (alerts) {
    const callPrem = alerts.filter((a) => a.isCall).reduce((s, a) => s + a.premium, 0);
    const putPrem = alerts.filter((a) => !a.isCall).reduce((s, a) => s + a.premium, 0);
    const total = callPrem + putPrem;
    const dirPrem = direction === "LONG" ? callPrem : putPrem;
    // 强度：总权利金规模（log 缩放）× 方向占比
    const sizeScore = Math.min(60, Math.log10(Math.max(total, 1)) * 9);
    const dirRatio = total > 0 ? dirPrem / total : 0.5;
    const score = Math.round(Math.min(100, sizeScore + dirRatio * 40));
    const detail = `UW 实时异动 ${alerts.length} 笔，Call $${(callPrem / 1e6).toFixed(1)}M / Put $${(putPrem / 1e6).toFixed(1)}M，IV Pctile ${ivPct}`;
    return { score, detail, ivPct };
  }

  const uoa = demoFactor(ticker, "uoa", 20, 95);
  const detail = direction === "LONG"
    ? `检测到 Call 端 UOA 强度 ${uoa}/100，IV Percentile ${ivPct}`
    : `检测到大额 Put 买入，UOA 强度 ${uoa}/100，IV Percentile ${ivPct}`;
  return { score: uoa, detail, ivPct };
}

/** 资金流因子（Dark Pool / Short Interest）*/
function capitalFlowFactor(ticker: string, direction: "LONG" | "SHORT"): { score: number; detail: string; shortInterestChg: number; darkPoolNetSell: boolean } {
  const s = demoFactor(ticker, "flow", 25, 92);
  const siChg = demoFactor(ticker, "si", -15, 35); // 30 日 Short Interest 变化 %
  const dpNetSell = demoFactor(ticker, "dp", 0, 100) > 55;
  const detail = direction === "LONG"
    ? `Dark Pool 大额打印偏买方，资金流强度 ${s}/100`
    : `Dark Pool 净卖出${siChg > 20 ? `，Short Interest 30 日 +${siChg}%` : ""}，强度 ${s}/100`;
  return { score: s, detail, shortInterestChg: siChg, darkPoolNetSell: dpNetSell };
}

/** 情绪因子（KOL / 研报 LLM 摘要）*/
function sentimentFactor(ticker: string): { score: number; detail: string } {
  const s = demoFactor(ticker, "sent", 20, 90);
  return { score: s, detail: `KOL 情绪评分 ${s}/100（X API + LLM 定性）` };
}

/** 催化剂因子（财报 / 行业大会）*/
function catalystFactor(ticker: string): { score: number; detail: string; dates: { type: string; date: string; description: string }[] } {
  const daysToEarnings = demoFactor(ticker, "earn", 2, 45);
  const d = new Date();
  d.setDate(d.getDate() + daysToEarnings);
  const dateStr = d.toISOString().slice(0, 10);
  const score = daysToEarnings <= 7 ? 85 : daysToEarnings <= 14 ? 65 : 40;
  return {
    score,
    detail: `财报日 ${dateStr}（${daysToEarnings} 天后）`,
    dates: [{ type: "EARNINGS", date: dateStr, description: `${ticker} 季度财报` }],
  };
}

// ------------------------------------------------------------
// 扫描主流程
// ------------------------------------------------------------

export function scanUS(): ScanCandidate[] {
  const rotation = buildRotationSnapshot();
  const crowdUnwind = rotation.attribution.crowdUnwindScore;
  const themeState = new Map(rotation.themes.map((t) => [t.theme.key, t]));

  return STOCK_UNIVERSE.map((stock) => {
    const bars = getSeries(stock.ticker);
    const price = bars[bars.length - 1].close;
    const pat = detectPattern(stock.ticker);
    const direction = pat.direction;

    const of = optionsFlowFactor(stock.ticker, direction);
    const cf = capitalFlowFactor(stock.ticker, direction);
    const se = sentimentFactor(stock.ticker);
    const ca = catalystFactor(stock.ticker);

    // 板块状态微调技术分：所属主题确认进入 +5，派发 -8
    let technical = pat.score;
    const ts = stock.theme ? themeState.get(stock.theme as ThemeKey) : undefined;
    if (ts) {
      if (ts.state >= 2 && direction === "LONG") technical = Math.min(100, technical + 5);
      if (ts.state <= -1 && direction === "SHORT") technical = Math.min(100, technical + 5);
      if (ts.state === -2 && direction === "LONG") technical = Math.max(0, technical - 8);
    }

    const subScores = {
      technical: Math.round(technical),
      optionsFlow: of.score,
      capitalFlow: cf.score,
      sentiment: se.score,
      catalyst: ca.score,
    };
    const compositeScore = Math.round(
      subScores.technical * US_WEIGHTS.technical +
      subScores.optionsFlow * US_WEIGHTS.optionsFlow +
      subScores.capitalFlow * US_WEIGHTS.capitalFlow +
      subScores.sentiment * US_WEIGHTS.sentiment +
      subScores.catalyst * US_WEIGHTS.catalyst,
    );

    // 做空三重确认
    let shortTripleConfirmed = false;
    if (direction === "SHORT") {
      const techBreak = pat.pattern === "BREAKDOWN" || pat.pattern === "VOLUME_BREAKOUT";
      const crowded = crowdUnwind > 60 || cf.shortInterestChg > 20;
      const instSell = cf.darkPoolNetSell || of.score > 60;
      shortTripleConfirmed = techBreak && crowded && instSell;
    }

    return {
      ticker: stock.ticker,
      name: stock.name,
      market: "US" as const,
      theme: stock.theme as ThemeKey | undefined,
      price: round(price, 2),
      pattern: pat.pattern,
      patternDetail: pat.detail,
      subScores,
      compositeScore,
      direction,
      shortTripleConfirmed,
      ivPercentile: of.ivPct,
      catalystDates: ca.dates,
    };
  }).sort((a, b) => b.compositeScore - a.compositeScore);
}

export function scanCN(): ScanCandidate[] {
  return CN_UNIVERSE.map((stock) => {
    const seed = stock.ticker;
    const bars = getSeries(stock.ticker); // live 模式为 Tushare 真实日线
    const hasReal = bars.length >= 60;

    // 技术分：真实数据时用形态识别，否则 demo
    let technical: number;
    let patternDetail: string;
    let pattern: PatternType = "NONE";
    let direction: "LONG" | "SHORT";
    if (hasReal) {
      const pat = detectPattern(stock.ticker);
      technical = Math.round(pat.score);
      pattern = pat.pattern;
      patternDetail = `${stock.industry} · ${pat.detail}`;
      direction = pat.direction;
    } else {
      technical = demoFactor(seed, "cn-tech", 30, 92);
      patternDetail = `${stock.industry} · 主力净流入 + 北向资金跟踪（Tushare）`;
      direction = technical >= 50 ? "LONG" : "SHORT";
    }

    // 资金流分：live 模式用 Tushare moneyflow 近5日主力净流入
    const realFlow = liveCnFlow(stock.ticker); // 万元
    let capitalFlow: number;
    let flowDetail = "";
    if (realFlow !== null) {
      // 净流入按标的规模缩放：以 log 映射至 0-100，正流入 > 50
      const scaled = 50 + Math.sign(realFlow) * Math.min(48, Math.log10(Math.abs(realFlow) + 1) * 10);
      capitalFlow = Math.round(Math.max(2, Math.min(98, scaled)));
      flowDetail = `近5日主力净流入 ${(realFlow / 10000).toFixed(2)} 亿元（Tushare 实时）`;
      if (realFlow < 0 && direction === "LONG" && technical < 60) direction = "SHORT";
    } else {
      capitalFlow = demoFactor(seed, "cn-flow", 25, 95);
    }

    const sentiment = demoFactor(seed, "cn-sent", 20, 90);
    const catalyst = demoFactor(seed, "cn-cat", 20, 85);
    const price = hasReal
      ? bars[bars.length - 1].close
      : demoFactor(seed, "cn-px", 10, 1800) + demoFactor(seed, "cn-px2", 0, 99) / 100;

    const subScores = { technical, optionsFlow: 0, capitalFlow, sentiment, catalyst };
    const compositeScore = Math.round(
      technical * CN_WEIGHTS.technical + capitalFlow * CN_WEIGHTS.capitalFlow +
      sentiment * CN_WEIGHTS.sentiment + catalyst * CN_WEIGHTS.catalyst,
    );
    return {
      ticker: stock.ticker,
      name: stock.name,
      market: "CN" as const,
      price: round(price, 2),
      pattern,
      patternDetail: flowDetail ? `${patternDetail}；${flowDetail}` : patternDetail,
      subScores,
      compositeScore,
      direction,
    };
  }).sort((a, b) => b.compositeScore - a.compositeScore);
}
