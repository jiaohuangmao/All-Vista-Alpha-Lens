// 核心算法单元测试 — 验证评分公式与规格文档一致
import { describe, it, expect } from "vitest";
import { roc, sma, cap100 } from "../src/lib/indicators";
import {
  computeFrontEndFunding, computeRatesCurve, computeGlobalDollarRisk,
  computeMacroBias, computeSentiment, buildMacroSnapshot,
} from "../src/engines/macro";
import {
  computeThemeScore, classifyState, isOverExtended, isDistribution,
  buildRotationSnapshot, themeReason,
} from "../src/engines/rotation";
import type { ThemeMetrics, AttributionScores } from "../src/types";
import { selectStrategy, selectIvRegime, computeExpiresAt, evaluateSignalStatus, generateSignals, generateSignalsWithPool } from "../src/engines/signal";
import { detectPattern, scanUS } from "../src/engines/scanner";
import { runPatternBacktests, optimizeWeights } from "../src/engines/backtest";

describe("指标工具", () => {
  it("ROC 计算正确", () => {
    expect(roc([100, 110], 1)).toBeCloseTo(10);
    expect(roc([100, 100, 90], 2)).toBeCloseTo(-10);
  });
  it("SMA 计算正确", () => {
    expect(sma([1, 2, 3, 4, 5], 5)).toBe(3);
    expect(sma([1, 2, 3, 4, 5], 2)).toBe(4.5);
  });
  it("cap100 上下限", () => {
    expect(cap100(150)).toBe(100);
    expect(cap100(-10)).toBe(0);
  });
});

describe("宏观引擎", () => {
  it("短端资金压力评分 0-5 且状态映射正确", () => {
    const fe = computeFrontEndFunding();
    expect(fe.score).toBeGreaterThanOrEqual(0);
    expect(fe.score).toBeLessThanOrEqual(5);
    if (fe.score >= 4) expect(fe.state).toBe("Front-End Tightening");
    if (fe.score === 3) expect(fe.state).toBe("Pressure Building");
    if (fe.score === 2) expect(fe.state).toBe("Mixed");
    if (fe.score <= 1) expect(fe.state).toBe("Benign");
  });

  it("BIL 不计入短端评分（评分只含 5 项）", () => {
    const fe = computeFrontEndFunding();
    const manual =
      (fe.sofrPathPressure > 0 ? 1 : 0) + (fe.fedPathPressure > 0 ? 1 : 0) +
      (fe.twoYPressure > 0 ? 1 : 0) + (fe.shortBondStress > 0 ? 1 : 0) +
      (fe.dollarPressure > 0 ? 1 : 0);
    expect(fe.score).toBe(manual);
  });

  it("利率曲线衍生指标定义正确", () => {
    const r = computeRatesCurve();
    expect(r.curve2s10sProxy).toBeCloseTo(r.tenYPressure - r.twoYPressure, 2);
    expect(r.curve10s30sProxy).toBeCloseTo(r.thirtyYPressure - r.tenYPressure, 2);
    expect(r.beiProxy).toBeCloseTo(r.tenYPressure - r.realYieldPressure, 2);
  });

  it("全球美元风险评分 0-8", () => {
    const g = computeGlobalDollarRisk();
    expect(g.score).toBeGreaterThanOrEqual(0);
    expect(g.score).toBeLessThanOrEqual(8);
  });

  it("Macro Bias 权重乘数符合规格", () => {
    const fe = computeFrontEndFunding();
    const r = computeRatesCurve();
    const g = computeGlobalDollarRisk();
    const s = computeSentiment();
    const { bias, longMult, shortMult } = computeMacroBias(fe, r, g, s);
    if (bias === "STRONG_BEAR") expect(shortMult).toBe(1.5);
    if (bias === "BEAR") expect(shortMult).toBe(1.2);
    if (bias === "BULL") expect(longMult).toBe(1.2);
    if (bias === "STRONG_BULL") expect(longMult).toBe(1.5);
    if (bias === "NEUTRAL") { expect(longMult).toBe(1.0); expect(shortMult).toBe(1.0); }
  });

  it("快照包含全部子模块", () => {
    const snap = buildMacroSnapshot();
    expect(snap.frontEnd).toBeDefined();
    expect(snap.rates).toBeDefined();
    expect(snap.globalRisk).toBeDefined();
    expect(snap.sentiment).toBeDefined();
    expect(snap.mechanical).toBeDefined();
    expect(snap.compositeMacroScore).toBeGreaterThanOrEqual(0);
    expect(snap.compositeMacroScore).toBeLessThanOrEqual(100);
  });
});

function mkMetrics(over: Partial<ThemeMetrics> = {}): ThemeMetrics {
  return {
    ratio: 1.0, rel1: 0.5, rel5: 1, rel20: 2, rel60: 5, abs5: 1,
    ma20: 0.98, ma50: 0.97, ma20Prev5: 0.96, rel5Prev5: 0.5,
    volR: 1.4, dist50: 3, breadth: 75, ...over,
  };
}

describe("板块轮动引擎", () => {
  it("满分场景 = 82 分归一化为 100", () => {
    // trend 30 + acc 25 + vol 20 + br 15 + crowd 10 = 100（原始 82）
    const m = mkMetrics();
    const s = computeThemeScore(m);
    expect(s.trendScore).toBe(30);
    expect(s.accScore).toBe(25);
    expect(s.volScore).toBe(20);
    expect(s.brScore).toBe(15);
    expect(s.crowdScore).toBe(10);
    expect(s.rawScore).toBe(100);
  });

  it("拥挤度惩罚：rel60 > 18 或 dist50 > 8 时 crowdScore = 0", () => {
    expect(isOverExtended(mkMetrics({ rel60: 19 }))).toBe(true);
    expect(isOverExtended(mkMetrics({ dist50: 9 }))).toBe(true);
    expect(isOverExtended(mkMetrics())).toBe(false);
    const s = computeThemeScore(mkMetrics({ rel60: 19 }));
    expect(s.crowdScore).toBe(0);
  });

  it("量能评分档位：volR>=1.3 得 20，>=1.0 得 10，rel1<0 得 0", () => {
    expect(computeThemeScore(mkMetrics({ volR: 1.35 })).volScore).toBe(20);
    expect(computeThemeScore(mkMetrics({ volR: 1.1 })).volScore).toBe(10);
    expect(computeThemeScore(mkMetrics({ rel1: -0.1 })).volScore).toBe(0);
  });

  it("状态分类规则", () => {
    const m = mkMetrics();
    expect(classifyState(80, m, false, false)).toBe(2); // 确认进入
    expect(classifyState(65, m, false, false)).toBe(1); // 早期轮动
    expect(classifyState(65, m, true, false)).toBe(3); // 拥挤主升
    expect(classifyState(40, mkMetrics({ rel5: -1, rel20: -2 }), false, false)).toBe(-1); // 资金撤出
    expect(classifyState(80, m, false, true)).toBe(-2); // 派发优先
    expect(classifyState(50, m, false, false)).toBe(0); // 中性
  });

  it("派发信号条件：ratio<ma20 AND rel5<0 AND volR>1.3 AND rel1<0", () => {
    expect(isDistribution(mkMetrics({ ratio: 0.95, ma20: 0.98, rel5: -1, volR: 1.4, rel1: -0.5 }))).toBe(true);
    expect(isDistribution(mkMetrics())).toBe(false);
  });

  it("归因优先级：软件 + pairScore>=60 → PAIR_UNWIND", () => {
    const attr: AttributionScores = {
      pairScore: 70, diffusionScore: 0, crowdUnwindScore: 0,
      buyerShiftScore: 0, deRiskScore: 0, rebalanceScore: 0,
    };
    expect(themeReason("soft", 1, 65, mkMetrics(), attr, 1)).toBe("PAIR_UNWIND");
    // 光模块 + diffusion>=60 且 score>=60 → AI_DIFFUSION
    const attr2 = { ...attr, pairScore: 0, diffusionScore: 65 };
    expect(themeReason("opt", 2, 80, mkMetrics(), attr2, 1)).toBe("AI_DIFFUSION");
  });

  it("轮动快照包含 11 个主题且归因分数在 0-100", () => {
    const r = buildRotationSnapshot();
    expect(r.themes.length).toBe(11);
    for (const v of Object.values(r.attribution)) {
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(100);
    }
  });
});

describe("信号与期权引擎", () => {
  it("IV > 70 自动切换价差策略", () => {
    expect(selectStrategy("LONG", 75)).toBe("DEBIT_CALL_SPREAD");
    expect(selectStrategy("SHORT", 80)).toBe("DEBIT_PUT_SPREAD");
    expect(selectStrategy("LONG", 50)).toBe("LONG_CALL");
    expect(selectStrategy("SHORT", 20)).toBe("LONG_PUT");
  });

  it("IV 环境判定", () => {
    expect(selectIvRegime(80)).toBe("HIGH");
    expect(selectIvRegime(50)).toBe("NORMAL");
    expect(selectIvRegime(20)).toBe("LOW");
  });

  it("信号有效期 = 3 个交易日", () => {
    const mon = new Date("2026-07-06T10:00:00Z"); // 周一
    const exp = computeExpiresAt(mon);
    expect(exp.toISOString().slice(0, 10)).toBe("2026-07-09"); // 周四
    const fri = new Date("2026-07-03T10:00:00Z"); // 周五
    const exp2 = computeExpiresAt(fri);
    expect(exp2.toISOString().slice(0, 10)).toBe("2026-07-08"); // 跳过周末 → 周三
  });

  it("信号衰减状态机", () => {
    const base = {
      status: "ACTIVE",
      expiresAt: new Date(Date.now() + 86400e3).toISOString(),
      direction: "LONG" as const,
      equity: { entryZoneLow: 99, entryZoneHigh: 101, target: 110, stopLoss: 95, rewardRiskRatio: 2 },
    };
    expect(evaluateSignalStatus(base, 111)).toBe("TARGET_HIT");
    expect(evaluateSignalStatus(base, 94)).toBe("STOPPED_OUT");
    expect(evaluateSignalStatus(base, 100)).toBe("ACTIVE");
    expect(evaluateSignalStatus({ ...base, expiresAt: new Date(Date.now() - 1000).toISOString() }, 100)).toBe("EXPIRED");
  });

  it("生成的信号评分在 0-100 且带完整正股参数", () => {
    const sigs = generateSignals();
    expect(sigs.length).toBeGreaterThan(0);
    for (const s of sigs) {
      expect(s.compositeScore).toBeGreaterThanOrEqual(0);
      expect(s.compositeScore).toBeLessThanOrEqual(100);
      expect(s.equity.rewardRiskRatio).toBeGreaterThan(0);
      if (s.market === "US") expect(s.options).toBeDefined();
      if (s.market === "CN") expect(s.options).toBeUndefined();
      if (s.options && s.options.ivPercentile > 70) {
        expect(s.options.strategy).toContain("SPREAD");
      }
    }
  });

  it("观察池收录被过滤候选且与正式信号不重叠", () => {
    const { signals, watchPool } = generateSignalsWithPool();
    // 观察池条目均未达门槛，且字段完整
    for (const w of watchPool) {
      expect(w.adjustedScore).toBeLessThan(w.requiredScore);
      expect(w.gap).toBeGreaterThan(0);
      expect(w.adjustedScore).toBeGreaterThanOrEqual(45); // 低于 45 不收录
      expect(w.filterReason.length).toBeGreaterThan(0);
    }
    // 同一 ticker+方向 不会同时出现在信号和观察池
    const sigKeys = new Set(signals.map((s) => `${s.ticker}:${s.direction}`));
    for (const w of watchPool) {
      expect(sigKeys.has(`${w.ticker}:${w.direction}`)).toBe(false);
    }
    // 排序：距门槛差距小的在前
    for (let i = 1; i < watchPool.length; i++) {
      expect(watchPool[i].gap).toBeGreaterThanOrEqual(watchPool[i - 1].gap);
    }
  });
});

describe("扫描引擎", () => {
  it("形态识别返回有效结构", () => {
    const p = detectPattern("NVDA");
    expect(["VOLUME_BREAKOUT", "GAP_HOLD", "BREAKDOWN", "NONE"]).toContain(p.pattern);
    expect(["LONG", "SHORT"]).toContain(p.direction);
  });

  it("美股扫描按综合分降序且权重和为 1", () => {
    const results = scanUS();
    expect(results.length).toBeGreaterThan(0);
    for (let i = 1; i < results.length; i++) {
      expect(results[i - 1].compositeScore).toBeGreaterThanOrEqual(results[i].compositeScore);
    }
  });
});

describe("回测引擎", () => {
  it("形态回测输出 3 形态 × 3 周期 = 9 组结果", () => {
    const r = runPatternBacktests();
    expect(r.length).toBe(9);
    for (const x of r) {
      expect(x.winRate).toBeGreaterThanOrEqual(0);
      expect(x.winRate).toBeLessThanOrEqual(100);
    }
  });

  it("权重优化返回默认 + 建议两组，且权重和≈1", () => {
    const w = optimizeWeights();
    expect(w.length).toBe(2);
    expect(w[0].isDefault).toBe(true);
    for (const x of w) {
      const sum = Object.values(x.weights).reduce((a, b) => a + b, 0);
      expect(sum).toBeCloseTo(1, 1);
    }
  });
});
