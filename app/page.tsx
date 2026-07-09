// 宏观大盘 Dashboard（/）
import { buildMacroSnapshot } from "@/src/engines/macro";
import { warmupData } from "@/src/data/provider";
import { Card, SectionTitle, StateBadge, BiasBadge, COLOR_MAP } from "@/components/ui";

export const dynamic = "force-dynamic";

function MetricRow({ label, value }: { label: string; value: number }) {
  const color = value > 0 ? "text-terminal-red" : "text-terminal-green";
  return (
    <div className="flex justify-between text-xs">
      <span className="text-gray-500">{label}</span>
      <span className={color}>{value > 0 ? "+" : ""}{value.toFixed(3)}%</span>
    </div>
  );
}

export default async function MacroPage() {
  await warmupData();
  const m = buildMacroSnapshot();

  return (
    <div className="space-y-6">
      {/* 突发事件横幅 */}
      {m.sentiment.breakingNews.map((n, i) => (
        <div
          key={i}
          className={`rounded border px-3 py-2 text-xs ${
            n.sentiment === "Bearish"
              ? "border-red-500/40 bg-red-500/10 text-red-200"
              : n.sentiment === "Bullish"
              ? "border-green-500/40 bg-green-500/10 text-green-200"
              : "border-gray-500/40 bg-gray-500/10 text-gray-300"
          }`}
        >
          <span className="mr-2 font-bold">
            {n.scope === "GLOBAL_RISK" ? "⚠ 全局" : n.scope === "SECTOR" ? "◆ 行业" : "● 个股"}
          </span>
          {n.headline}
          {n.affected && <span className="ml-2 text-gray-400">[{n.affected}]</span>}
        </div>
      ))}

      {/* 综合 Macro Bias */}
      <Card className="flex flex-wrap items-center gap-4">
        <div>
          <div className="text-xs text-gray-500">综合宏观风险评分</div>
          <div className="text-3xl font-bold text-gray-100">{m.compositeMacroScore}<span className="text-sm text-gray-500">/100</span></div>
        </div>
        <BiasBadge bias={m.macroBias} />
        <div className="text-xs text-gray-500">
          做多权重 ×{m.longWeightMultiplier} · 做空权重 ×{m.shortWeightMultiplier}
        </div>
        <div className="ml-auto text-[10px] text-gray-600">更新于 {new Date(m.createdAt).toLocaleString("zh-CN")}</div>
      </Card>

      {/* 三层流动性 */}
      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <SectionTitle>① 短端资金压力</SectionTitle>
          <div className="mb-3 flex items-center gap-3">
            <StateBadge label={m.frontEnd.state} color={m.frontEnd.color} />
            <span className={`text-2xl font-bold ${COLOR_MAP[m.frontEnd.color].text}`}>{m.frontEnd.score}/5</span>
          </div>
          <div className="space-y-1">
            <MetricRow label="SOFR 路径压力" value={m.frontEnd.sofrPathPressure} />
            <MetricRow label="Fed 路径压力" value={m.frontEnd.fedPathPressure} />
            <MetricRow label="2Y 压力" value={m.frontEnd.twoYPressure} />
            <MetricRow label="短债压力 (SHY)" value={m.frontEnd.shortBondStress} />
            <MetricRow label="T-Bill 压力 (不计分)" value={m.frontEnd.billStress} />
            <MetricRow label="美元压力 (DXY)" value={m.frontEnd.dollarPressure} />
          </div>
        </Card>

        <Card>
          <SectionTitle>② 利率曲线 / 实际收益率</SectionTitle>
          <div className="mb-3">
            <StateBadge label={m.rates.state} color={m.rates.color} />
          </div>
          <div className="space-y-1">
            <MetricRow label="实际收益率压力 (TIP)" value={m.rates.realYieldPressure} />
            <MetricRow label="2s10s 曲线代理" value={m.rates.curve2s10sProxy} />
            <MetricRow label="10s30s 曲线代理" value={m.rates.curve10s30sProxy} />
            <MetricRow label="BEI 通胀预期代理" value={m.rates.beiProxy} />
            <MetricRow label="大宗商品 (DBC)" value={m.rates.commodityPressure} />
            <MetricRow label="黄金强度 (GLD)" value={m.rates.goldStrength} />
          </div>
        </Card>

        <Card>
          <SectionTitle>③ 全球美元风险</SectionTitle>
          <div className="mb-3 flex items-center gap-3">
            <StateBadge label={m.globalRisk.state} color={m.globalRisk.color} />
            <span className={`text-2xl font-bold ${COLOR_MAP[m.globalRisk.color].text}`}>{m.globalRisk.score}/8</span>
          </div>
          <div className="space-y-1">
            <MetricRow label="DXY 压力" value={m.globalRisk.dxyPressure} />
            <MetricRow label="CNH 压力" value={m.globalRisk.cnhPressure} />
            <MetricRow label="信用压力 (HYG/JNK)" value={m.globalRisk.creditStress} />
            <MetricRow label="VIX 压力" value={m.globalRisk.vixStress} />
            <MetricRow label="MOVE 压力" value={m.globalRisk.moveStress} />
            <MetricRow label="黄金抛售压力" value={m.globalRisk.goldStress} />
          </div>
          {m.globalRisk.dollarShock && (
            <div className="mt-2 rounded bg-red-500/20 px-2 py-1 text-xs font-bold text-terminal-red">⚠ Dollar Shock 条件成立</div>
          )}
        </Card>
      </div>

      {/* 情绪 + 机制性交易 */}
      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <SectionTitle>市场情绪指标</SectionTitle>
          <div className="grid grid-cols-3 gap-4 text-center">
            <div>
              <div className="text-2xl font-bold text-gray-100">{m.sentiment.fearGreedIndex}</div>
              <div className="text-xs text-gray-500">Fear &amp; Greed</div>
              <div className={`text-xs ${m.sentiment.fearGreedIndex < 45 ? "text-terminal-red" : m.sentiment.fearGreedIndex > 55 ? "text-terminal-green" : "text-gray-400"}`}>
                {m.sentiment.fearGreedLabel}
              </div>
            </div>
            <div>
              <div className="text-2xl font-bold text-gray-100">{m.sentiment.putCallRatio}</div>
              <div className="text-xs text-gray-500">Put/Call Ratio</div>
              <div className="text-xs text-gray-400">{m.sentiment.pcrLabel}</div>
            </div>
            <div>
              <div className="text-2xl font-bold text-gray-100">{m.sentiment.ctaPositioningPct}%</div>
              <div className="text-xs text-gray-500">CTA 仓位估算</div>
              <div className="text-xs text-gray-400">SPY/QQQ MA 代理</div>
            </div>
          </div>
        </Card>

        <Card>
          <SectionTitle>机构机制性交易监控</SectionTitle>
          <div className="space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-gray-500">月末/季末再平衡</span>
              {m.mechanical.eomRebalanceActive || m.mechanical.eoqRebalanceActive ? (
                <span className="font-bold text-terminal-orange">
                  预警激活 · 卖压: {m.mechanical.rebalanceWinners.join("/")} · 支撑: {m.mechanical.rebalanceLosers.join("/")}
                </span>
              ) : (
                <span className="text-gray-400">未激活</span>
              )}
            </div>
            <div className="flex items-center justify-between">
              <span className="text-gray-500">Dealer Net Gamma (GEX)</span>
              <span className={`font-bold ${m.mechanical.gexRegime === "NEGATIVE" ? "text-terminal-red" : "text-terminal-green"}`}>
                {m.mechanical.dealerNetGamma}B · {m.mechanical.gexRegime === "NEGATIVE" ? "负 Gamma（波动放大，利买方）" : "正 Gamma（波动压制，利卖方）"}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-gray-500">0DTE 成交占比</span>
              <span className={`font-bold ${m.mechanical.zeroDteAlert ? "text-terminal-orange" : "text-gray-300"}`}>
                {m.mechanical.zeroDteVolumePct}%{m.mechanical.zeroDteAlert && " ⚠ 日内波动率放大预警"}
              </span>
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}
