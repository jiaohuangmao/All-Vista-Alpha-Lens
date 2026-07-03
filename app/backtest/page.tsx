// 回测中心（/backtest）：形态胜率 / 期权期望值 / 权重优化
import { runPatternBacktests, runOptionsEV, optimizeWeights } from "@/src/engines/backtest";
import { warmupData } from "@/src/data/provider";
import { Card, SectionTitle } from "@/components/ui";

export const dynamic = "force-dynamic";

const PATTERN_NAMES: Record<string, string> = {
  VOLUME_BREAKOUT: "放量横盘突破",
  GAP_HOLD: "缺口回踩不破",
  BREAKDOWN: "技术破位（做空）",
};

export default async function BacktestPage() {
  await warmupData();
  const patterns = runPatternBacktests();
  const optionsEV = runOptionsEV();
  const weights = optimizeWeights();

  return (
    <div className="space-y-6">
      <Card>
        <SectionTitle>① 技术形态胜率验证（历史全样本）</SectionTitle>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-terminal-border text-gray-500">
                <th className="p-2 text-left">形态</th>
                <th className="p-2 text-right">周期</th>
                <th className="p-2 text-right">胜率</th>
                <th className="p-2 text-right">平均收益</th>
                <th className="p-2 text-right">最大回撤</th>
                <th className="p-2 text-right">盈亏比</th>
                <th className="p-2 text-right">样本数</th>
              </tr>
            </thead>
            <tbody>
              {patterns.map((p, i) => (
                <tr key={i} className="border-b border-terminal-border/50 text-gray-300">
                  <td className="p-2 font-bold text-gray-100">{PATTERN_NAMES[p.pattern]}</td>
                  <td className="p-2 text-right">{p.horizonDays}日</td>
                  <td className={`p-2 text-right font-bold ${p.winRate >= 55 ? "text-terminal-green" : p.winRate >= 45 ? "text-terminal-yellow" : "text-terminal-red"}`}>
                    {p.winRate}%
                  </td>
                  <td className={`p-2 text-right ${p.avgReturn > 0 ? "text-terminal-green" : "text-terminal-red"}`}>
                    {p.avgReturn > 0 ? "+" : ""}{p.avgReturn}%
                  </td>
                  <td className="p-2 text-right text-terminal-red">{p.maxDrawdown}%</td>
                  <td className="p-2 text-right">{p.rewardRiskRatio}x</td>
                  <td className="p-2 text-right text-gray-500">{p.sampleSize}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card>
        <SectionTitle>② 期权策略历史期望值（按 IV 环境 × 宏观背景）</SectionTitle>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-terminal-border text-gray-500">
                <th className="p-2 text-left">策略</th>
                <th className="p-2 text-center">IV 环境</th>
                <th className="p-2 text-center">宏观背景</th>
                <th className="p-2 text-right">期望值（每$1权利金）</th>
                <th className="p-2 text-right">胜率</th>
                <th className="p-2 text-right">样本数</th>
              </tr>
            </thead>
            <tbody>
              {optionsEV.map((o, i) => (
                <tr key={i} className="border-b border-terminal-border/50 text-gray-300">
                  <td className="p-2 font-bold text-gray-100">{o.strategy.replace(/_/g, " ")}</td>
                  <td className={`p-2 text-center ${o.ivRegime === "HIGH" ? "text-terminal-red" : o.ivRegime === "LOW" ? "text-terminal-green" : "text-gray-400"}`}>
                    {o.ivRegime}
                  </td>
                  <td className="p-2 text-center">{o.macroRegime}</td>
                  <td className={`p-2 text-right font-bold ${o.expectedValue > 0 ? "text-terminal-green" : "text-terminal-red"}`}>
                    {o.expectedValue > 0 ? "+" : ""}{o.expectedValue}
                  </td>
                  <td className="p-2 text-right">{o.winRate}%</td>
                  <td className="p-2 text-right text-gray-500">{o.sampleSize}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-[10px] text-gray-600">
          验证核心机制：高 IV 环境下单腿买方策略期望值显著为负（IV Crush），价差策略期望值转正 → 系统自动切换价差。
        </p>
      </Card>

      <Card>
        <SectionTitle>③ 信号权重自适应优化（Grid Search 最大化 Sharpe）</SectionTitle>
        <div className="grid gap-4 md:grid-cols-2">
          {weights.map((w, i) => (
            <div key={i} className={`rounded border p-4 ${w.isDefault ? "border-terminal-border" : "border-terminal-cyan/50 bg-cyan-500/5"}`}>
              <div className="mb-3 flex items-center justify-between">
                <span className="text-xs font-bold text-gray-100">{w.isDefault ? "默认权重" : "优化建议权重"}</span>
                <span className="text-lg font-bold text-terminal-cyan">Sharpe {w.sharpeRatio}</span>
              </div>
              <div className="space-y-2">
                {Object.entries(w.weights).map(([k, v]) => (
                  <div key={k} className="flex items-center gap-2 text-xs">
                    <span className="w-24 text-gray-500">{k}</span>
                    <div className="h-1.5 flex-1 rounded bg-gray-800">
                      <div className="h-1.5 rounded bg-terminal-cyan" style={{ width: `${v * 100}%` }} />
                    </div>
                    <span className="w-10 text-right text-gray-300">{(v * 100).toFixed(0)}%</span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
        <p className="mt-2 text-[10px] text-gray-600">优化结果为建议权重，用户可选择采用或保持默认。</p>
      </Card>
    </div>
  );
}
