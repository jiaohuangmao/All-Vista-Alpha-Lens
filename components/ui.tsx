// 共享 UI 组件（深色终端主题）
import type { StateColor, SignalCard, WatchPoolEntry } from "@/src/types";
import Link from "next/link";

export const COLOR_MAP: Record<StateColor, { text: string; bg: string; border: string }> = {
  green: { text: "text-terminal-green", bg: "bg-green-500/10", border: "border-green-500/40" },
  yellow: { text: "text-terminal-yellow", bg: "bg-yellow-500/10", border: "border-yellow-500/40" },
  orange: { text: "text-terminal-orange", bg: "bg-orange-500/10", border: "border-orange-500/40" },
  red: { text: "text-terminal-red", bg: "bg-red-500/10", border: "border-red-500/40" },
  gray: { text: "text-gray-400", bg: "bg-gray-500/10", border: "border-gray-500/40" },
};

export function Card({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={`rounded-lg border border-terminal-border bg-terminal-card p-4 ${className}`}>
      {children}
    </div>
  );
}

export function SectionTitle({ children }: { children: React.ReactNode }) {
  return <h2 className="mb-3 text-base font-bold text-gray-200">{children}</h2>;
}

export function StateBadge({ label, color }: { label: string; color: StateColor }) {
  const c = COLOR_MAP[color];
  return (
    <span className={`inline-block rounded border px-2 py-0.5 text-xs font-bold ${c.text} ${c.bg} ${c.border}`}>
      {label}
    </span>
  );
}

export function ScoreBar({ score, max = 100 }: { score: number; max?: number }) {
  const pct = Math.min(100, (score / max) * 100);
  const color = pct >= 75 ? "bg-terminal-green" : pct >= 55 ? "bg-terminal-yellow" : pct >= 40 ? "bg-terminal-orange" : "bg-terminal-red";
  return (
    <div className="h-1.5 w-full rounded bg-gray-800">
      <div className={`h-1.5 rounded ${color}`} style={{ width: `${pct}%` }} />
    </div>
  );
}

const BIAS_STYLE: Record<string, { label: string; cls: string }> = {
  STRONG_BEAR: { label: "Strong Bear", cls: "text-terminal-red border-red-500/50 bg-red-500/10" },
  BEAR: { label: "Bear", cls: "text-terminal-orange border-orange-500/50 bg-orange-500/10" },
  NEUTRAL: { label: "Neutral", cls: "text-gray-300 border-gray-500/50 bg-gray-500/10" },
  BULL: { label: "Bull", cls: "text-terminal-green border-green-500/50 bg-green-500/10" },
  STRONG_BULL: { label: "Strong Bull", cls: "text-terminal-cyan border-cyan-500/50 bg-cyan-500/10" },
};

export function BiasBadge({ bias }: { bias: string }) {
  const b = BIAS_STYLE[bias] ?? BIAS_STYLE.NEUTRAL;
  return <span className={`rounded border px-2 py-0.5 text-xs font-bold ${b.cls}`}>Macro Bias: {b.label}</span>;
}

export function SignalCardView({ s }: { s: SignalCard }) {
  const isLong = s.direction === "LONG";
  const dirColor = isLong ? "text-terminal-green" : "text-terminal-red";
  const borderColor = isLong ? "border-l-terminal-green" : "border-l-terminal-red";
  return (
    <div className={`rounded-lg border border-terminal-border border-l-4 ${borderColor} bg-terminal-card p-4`}>
      <div className="mb-2 flex items-center gap-2">
        <Link href={`/stock/${s.ticker}`} className="text-base font-bold text-gray-100 hover:text-terminal-cyan">
          {s.ticker}
        </Link>
        <span className="text-xs text-gray-500">{s.name}</span>
        <span className={`text-xs font-bold ${dirColor}`}>{isLong ? "▲ LONG" : "▼ SHORT"}</span>
        <span className="rounded bg-gray-800 px-1.5 py-0.5 text-[10px] text-gray-400">{s.market}</span>
        <span className="ml-auto text-lg font-bold text-gray-100">{s.compositeScore}</span>
      </div>
      <ScoreBar score={s.compositeScore} />

      <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1 text-xs">
        <div className="text-gray-500">入场区间</div>
        <div className="text-right text-gray-200">{s.equity.entryZoneLow} – {s.equity.entryZoneHigh}</div>
        <div className="text-gray-500">目标 / 止损</div>
        <div className="text-right">
          <span className="text-terminal-green">{s.equity.target}</span>
          <span className="text-gray-600"> / </span>
          <span className="text-terminal-red">{s.equity.stopLoss}</span>
        </div>
        <div className="text-gray-500">盈亏比</div>
        <div className="text-right text-gray-200">{s.equity.rewardRiskRatio}x</div>
      </div>

      {s.options && (
        <div className="mt-3 rounded border border-terminal-border bg-black/30 p-2 text-xs">
          <div className="mb-1 flex items-center gap-2">
            <span className="font-bold text-terminal-cyan">{s.options.strategy.replace(/_/g, " ")}</span>
            <span className={`rounded px-1 text-[10px] ${s.options.ivRegime === "HIGH" ? "bg-red-500/20 text-terminal-red" : s.options.ivRegime === "LOW" ? "bg-green-500/20 text-terminal-green" : "bg-gray-500/20 text-gray-300"}`}>
              IV {s.options.ivPercentile}%ile · {s.options.ivRegime}
            </span>
            {s.options.is0DTE && <span className="rounded bg-purple-500/20 px-1 text-[10px] text-purple-300">0DTE</span>}
            {s.options.isWeeklyExpiry && !s.options.is0DTE && <span className="rounded bg-blue-500/20 px-1 text-[10px] text-blue-300">Weekly</span>}
            {s.options.gexRegime && (
              <span className={`rounded px-1 text-[10px] ${s.options.gexRegime === "NEGATIVE" ? "bg-red-500/20 text-terminal-red" : "bg-green-500/20 text-terminal-green"}`}>
                {s.options.gexRegime === "NEGATIVE" ? "−GEX" : "+GEX"}
              </span>
            )}
          </div>
          <div className="grid grid-cols-2 gap-x-4 gap-y-0.5 text-gray-400">
            <span>到期 {s.options.expiry}</span>
            <span className="text-right">Strike {s.options.strike}{s.options.strike2 ? ` / ${s.options.strike2}` : ""}</span>
            <span>权利金 ≈ ${s.options.estimatedPremium}</span>
            <span className="text-right">最大亏损 ${s.options.maxLoss}</span>
            <span>目标收益 ${s.options.targetReturn}</span>
            <span className="text-right">R/R {s.options.rewardRiskRatio}x</span>
          </div>
        </div>
      )}

      <div className="mt-3 space-y-1 text-[11px] text-gray-500">
        <div><span className="text-gray-400">技术:</span> {s.triggers.technical}</div>
        {s.triggers.optionsFlow && <div><span className="text-gray-400">期权:</span> {s.triggers.optionsFlow}</div>}
        <div><span className="text-gray-400">资金:</span> {s.triggers.capitalFlow}</div>
        {s.triggers.catalyst && <div><span className="text-gray-400">催化:</span> {s.triggers.catalyst}</div>}
      </div>

      <div className="mt-2 flex gap-2 text-[10px] text-gray-600">
        {Object.entries(s.subScores).map(([k, v]) => (
          <span key={k}>{k.slice(0, 4)}:{v}</span>
        ))}
        <span className="ml-auto">失效 {new Date(s.expiresAt).toLocaleDateString("zh-CN")}</span>
      </div>
    </div>
  );
}

/** 观察池表格：展示通过扫描但未达信号门槛的候选（观察级别，非交易信号） */
export function WatchPoolView({ pool, title = "观察池 · 未达标候选" }: { pool: WatchPoolEntry[]; title?: string }) {
  if (pool.length === 0) return null;
  return (
    <Card>
      <div className="mb-2 flex items-center gap-2">
        <span className="text-sm font-bold text-gray-200">{title}</span>
        <span className="rounded border border-yellow-500/40 bg-yellow-500/10 px-1.5 py-0.5 text-[10px] text-terminal-yellow">
          仅观察 · 非交易信号
        </span>
        <span className="ml-auto text-xs text-gray-500">{pool.length} 个候选 · 按距门槛差距排序</span>
      </div>
      <p className="mb-3 text-xs text-gray-500">
        以下标的通过扫描但被当前宏观环境规则过滤。宏观 Bias 转向（门槛/权重恢复）时，差距小的候选将率先转为正式信号。
      </p>
      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="border-b border-terminal-border text-left text-gray-500">
              <th className="py-1.5 pr-3">标的</th>
              <th className="py-1.5 pr-3">方向</th>
              <th className="py-1.5 pr-3">原始分</th>
              <th className="py-1.5 pr-3">调整后</th>
              <th className="py-1.5 pr-3">门槛</th>
              <th className="py-1.5 pr-3">差距</th>
              <th className="py-1.5 pr-3">被过滤原因</th>
              <th className="py-1.5">形态 / 技术面</th>
            </tr>
          </thead>
          <tbody>
            {pool.map((w) => (
              <tr key={`${w.ticker}-${w.direction}`} className="border-b border-terminal-border/50 text-gray-300">
                <td className="py-1.5 pr-3">
                  {w.market === "US" ? (
                    <Link href={`/stock/${w.ticker}`} className="font-bold text-terminal-cyan hover:underline">
                      {w.ticker}
                    </Link>
                  ) : (
                    <span className="font-bold">{w.ticker}</span>
                  )}
                  <span className="ml-1.5 text-gray-500">{w.name}</span>
                </td>
                <td className={`py-1.5 pr-3 font-bold ${w.direction === "LONG" ? "text-terminal-green" : "text-terminal-red"}`}>
                  {w.direction === "LONG" ? "做多" : "做空"}
                </td>
                <td className="py-1.5 pr-3">{w.rawScore}</td>
                <td className="py-1.5 pr-3 font-bold text-gray-100">{w.adjustedScore}</td>
                <td className="py-1.5 pr-3 text-gray-500">≥{w.requiredScore}</td>
                <td className={`py-1.5 pr-3 font-bold ${w.gap <= 5 ? "text-terminal-yellow" : "text-gray-500"}`}>
                  -{w.gap}
                  {w.gap <= 5 && <span className="ml-1 text-[10px]">接近转正</span>}
                </td>
                <td className="py-1.5 pr-3 text-gray-500">{w.filterReason}</td>
                <td className="py-1.5 text-gray-500">{w.patternDetail}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
