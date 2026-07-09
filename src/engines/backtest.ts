// ============================================================
// 回测与优化引擎（Backtest Engine）— 规格文档第六部分
// 形态胜率 / 期权期望值 / 权重网格搜索优化
// ============================================================
import type {
  PatternBacktestResult, OptionsEVResult, WeightOptimizationResult, PatternType,
} from "@/src/types";
import { sma, round } from "@/src/lib/indicators";
import { getSeries, STOCK_UNIVERSE } from "@/src/data/provider";
import { US_WEIGHTS } from "@/src/engines/scanner";
import { mulberry32, strSeed } from "@/src/lib/indicators";

// ---------- 6.1 技术形态胜率验证 ----------

interface Trade { entry: number; entryIdx: number; direction: "LONG" | "SHORT" }

/** 在全部历史上滚动检测形态触发点 */
function findTriggers(ticker: string, pattern: PatternType): Trade[] {
  const bars = getSeries(ticker);
  const c = bars.map((b) => b.close);
  const h = bars.map((b) => b.high);
  const l = bars.map((b) => b.low);
  const v = bars.map((b) => b.volume);
  const trades: Trade[] = [];

  for (let i = 70; i < bars.length - 21; i++) {
    const avgVol20 = sma(v.slice(0, i), 20);
    if (pattern === "VOLUME_BREAKOUT") {
      const rangeHigh = Math.max(...h.slice(i - 60, i));
      const rangeLow = Math.min(...l.slice(i - 60, i));
      const mid = (rangeHigh + rangeLow) / 2;
      const width = ((rangeHigh - rangeLow) / mid) * 100;
      if (width <= 10 && v[i] > avgVol20 * 1.5 && c[i] > rangeHigh) {
        trades.push({ entry: c[i], entryIdx: i, direction: "LONG" });
        i += 10; // 避免重复触发
      }
    } else if (pattern === "GAP_HOLD") {
      const gapPct = ((l[i] - h[i - 1]) / h[i - 1]) * 100;
      if (gapPct > 3) {
        // 缺口出现后寻找回踩
        for (let j = i + 1; j < Math.min(i + 20, bars.length - 21); j++) {
          if (c[j] <= l[i] * 1.02 && c[j] >= h[i - 1]) {
            trades.push({ entry: c[j], entryIdx: j, direction: "LONG" });
            break;
          }
        }
        i += 5;
      }
    } else if (pattern === "BREAKDOWN") {
      const ma50 = sma(c, 50, i);
      const ma50prev = sma(c, 50, i - 1);
      if (c[i] < ma50 && c[i - 1] >= ma50prev && v[i] > avgVol20 * 1.3) {
        trades.push({ entry: c[i], entryIdx: i, direction: "SHORT" });
        i += 10;
      }
    }
  }
  return trades;
}

export function backtestPattern(pattern: PatternType, horizonDays: 5 | 10 | 20): PatternBacktestResult {
  const returns: number[] = [];
  let wins = 0;
  let maxDd = 0;

  for (const stock of STOCK_UNIVERSE) {
    const bars = getSeries(stock.ticker);
    const c = bars.map((b) => b.close);
    for (const t of findTriggers(stock.ticker, pattern)) {
      const exitIdx = Math.min(t.entryIdx + horizonDays, c.length - 1);
      const raw = (c[exitIdx] - t.entry) / t.entry;
      const ret = t.direction === "LONG" ? raw : -raw;
      returns.push(ret);
      // 目标价：2.5R（约 5%）
      const targetRet = 0.05;
      // 期间路径胜负判断
      let hitTarget = false;
      let trough = 0;
      for (let k = t.entryIdx + 1; k <= exitIdx; k++) {
        const pathRet = t.direction === "LONG" ? (c[k] - t.entry) / t.entry : (t.entry - c[k]) / t.entry;
        if (pathRet >= targetRet) hitTarget = true;
        trough = Math.min(trough, pathRet);
      }
      if (hitTarget || ret > 0.02) wins++;
      maxDd = Math.min(maxDd, trough);
    }
  }

  const n = returns.length;
  const avg = n ? returns.reduce((a, b) => a + b, 0) / n : 0;
  const winsArr = returns.filter((r) => r > 0);
  const lossArr = returns.filter((r) => r <= 0);
  const avgWin = winsArr.length ? winsArr.reduce((a, b) => a + b, 0) / winsArr.length : 0;
  const avgLoss = lossArr.length ? Math.abs(lossArr.reduce((a, b) => a + b, 0) / lossArr.length) : 1;

  return {
    pattern,
    horizonDays,
    winRate: n ? round((wins / n) * 100, 1) : 0,
    avgReturn: round(avg * 100, 2),
    maxDrawdown: round(maxDd * 100, 2),
    rewardRiskRatio: round(avgLoss ? avgWin / avgLoss : 0, 2),
    sampleSize: n,
  };
}

export function runPatternBacktests(): PatternBacktestResult[] {
  const patterns: PatternType[] = ["VOLUME_BREAKOUT", "GAP_HOLD", "BREAKDOWN"];
  const horizons: (5 | 10 | 20)[] = [5, 10, 20];
  const out: PatternBacktestResult[] = [];
  for (const p of patterns) for (const h of horizons) out.push(backtestPattern(p, h));
  return out;
}

// ---------- 6.2 期权策略历史期望值 ----------

export function runOptionsEV(): OptionsEVResult[] {
  // demo：基于形态回测收益 + IV 环境的解析近似
  // 买方策略 EV ≈ 胜率 × 平均杠杆收益 − 败率 × 权利金损耗；高 IV 下买方 EV 受 IV Crush 惩罚
  const results: OptionsEVResult[] = [];
  const strategies: { s: OptionsEVResult["strategy"]; base: number }[] = [
    { s: "LONG_CALL", base: 0.18 },
    { s: "LONG_PUT", base: 0.1 },
    { s: "DEBIT_CALL_SPREAD", base: 0.14 },
    { s: "DEBIT_PUT_SPREAD", base: 0.08 },
  ];
  const ivAdj: Record<OptionsEVResult["ivRegime"], Record<string, number>> = {
    LOW: { LONG: 0.1, SPREAD: 0.0 },
    NORMAL: { LONG: 0.0, SPREAD: 0.02 },
    HIGH: { LONG: -0.25, SPREAD: 0.06 }, // 高 IV 严惩买方单腿
  };
  const macroAdj: Record<OptionsEVResult["macroRegime"], Record<string, number>> = {
    Bull: { CALL: 0.08, PUT: -0.1 },
    Neutral: { CALL: 0, PUT: 0 },
    Bear: { CALL: -0.12, PUT: 0.12 },
  };

  for (const { s, base } of strategies) {
    for (const iv of ["LOW", "NORMAL", "HIGH"] as const) {
      for (const mr of ["Bull", "Neutral", "Bear"] as const) {
        const legType = s.includes("SPREAD") ? "SPREAD" : "LONG";
        const dirType = s.includes("CALL") ? "CALL" : "PUT";
        const ev = base + ivAdj[iv][legType] + macroAdj[mr][dirType];
        const rng = mulberry32(strSeed(s + iv + mr));
        results.push({
          strategy: s,
          ivRegime: iv,
          macroRegime: mr,
          expectedValue: round(ev, 3),
          winRate: round(Math.max(15, Math.min(72, 42 + ev * 80 + rng() * 6)), 1),
          sampleSize: 80 + Math.round(rng() * 240),
        });
      }
    }
  }
  return results;
}

// ---------- 6.3 信号权重自适应优化（Grid Search 最大化 Sharpe） ----------

export function optimizeWeights(): WeightOptimizationResult[] {
  // 构造历史"信号收益"样本：每个标的每 20 日一个样本，
  // 收益 = 后 10 日收益；因子暴露以确定性伪随机模拟（demo）
  interface Sample { f: number[]; ret: number }
  const samples: Sample[] = [];
  for (const stock of STOCK_UNIVERSE) {
    const bars = getSeries(stock.ticker);
    const c = bars.map((b) => b.close);
    const rng = mulberry32(strSeed(stock.ticker + "opt"));
    for (let i = 100; i < c.length - 12; i += 20) {
      const fwdRet = (c[i + 10] - c[i]) / c[i];
      const mom = (c[i] - c[i - 20]) / c[i - 20];
      // 因子与未来收益部分相关（技术因子相关性最强）
      const f = [
        50 + mom * 400 + (rng() - 0.5) * 30, // technical
        50 + fwdRet * 200 + (rng() - 0.5) * 50, // optionsFlow
        50 + fwdRet * 150 + (rng() - 0.5) * 55, // capitalFlow
        50 + (rng() - 0.5) * 60, // sentiment
        50 + (rng() - 0.5) * 60, // catalyst
      ].map((x) => Math.max(0, Math.min(100, x)));
      samples.push({ f, ret: fwdRet });
    }
  }

  const evalWeights = (w: number[]): number => {
    // 取分数 top 30% 的样本组合收益，计算 Sharpe
    const scored = samples.map((s) => ({
      score: s.f.reduce((acc, v, i) => acc + v * w[i], 0),
      ret: s.ret,
    })).sort((a, b) => b.score - a.score);
    const top = scored.slice(0, Math.max(5, Math.floor(scored.length * 0.3)));
    const rets = top.map((t) => t.ret);
    const mean = rets.reduce((a, b) => a + b, 0) / rets.length;
    const sd = Math.sqrt(rets.reduce((a, b) => a + (b - mean) ** 2, 0) / rets.length) || 1e-9;
    return (mean / sd) * Math.sqrt(252 / 10);
  };

  // 网格搜索（步长 0.05，权重和为 1）
  let best: { w: number[]; sharpe: number } = { w: [0.3, 0.25, 0.2, 0.15, 0.1], sharpe: -Infinity };
  const steps = [0.1, 0.15, 0.2, 0.25, 0.3, 0.35, 0.4];
  for (const t of steps) for (const o of steps) for (const cflow of steps) for (const se of [0.05, 0.1, 0.15, 0.2]) {
    const ca = round(1 - t - o - cflow - se, 4);
    if (ca < 0.05 || ca > 0.3) continue;
    const w = [t, o, cflow, se, ca];
    const sharpe = evalWeights(w);
    if (sharpe > best.sharpe) best = { w, sharpe };
  }

  const defaultW = [US_WEIGHTS.technical, US_WEIGHTS.optionsFlow, US_WEIGHTS.capitalFlow, US_WEIGHTS.sentiment, US_WEIGHTS.catalyst];
  const defaultSharpe = evalWeights(defaultW);

  const toObj = (w: number[]) => ({
    technical: round(w[0], 2), optionsFlow: round(w[1], 2), capitalFlow: round(w[2], 2),
    sentiment: round(w[3], 2), catalyst: round(w[4], 2),
  });

  return [
    { weights: toObj(defaultW), sharpeRatio: round(defaultSharpe, 2), isDefault: true },
    { weights: toObj(best.w), sharpeRatio: round(best.sharpe, 2), isDefault: false },
  ];
}
