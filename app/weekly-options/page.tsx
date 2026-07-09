// 本周末日期权页（/weekly-options）
import { weeklyOptionsSignals, generateSignalsWithPool } from "@/src/engines/signal";
import { warmupData } from "@/src/data/provider";
import { buildMacroSnapshot } from "@/src/engines/macro";
import { SignalCardView, Card, WatchPoolView } from "@/components/ui";

export const dynamic = "force-dynamic";

export default async function WeeklyOptionsPage() {
  await warmupData();
  const m = buildMacroSnapshot();
  const { watchPool } = generateSignalsWithPool(m);
  const signals = weeklyOptionsSignals();
  // 本页只展示美股观察池（周期权仅适用美股）
  const usPool = watchPool.filter((w) => w.market === "US");
  const dow = new Date().getDay();
  const lateWeek = dow === 4 || dow === 5;

  return (
    <div className="space-y-4">
      <Card className="flex flex-wrap items-center gap-4 text-xs">
        <div>
          <div className="text-gray-500">本周到期高盈亏比期权机会</div>
          <div className="text-lg font-bold text-gray-100">{signals.length} 个机会 · ≤15 分钟延迟</div>
        </div>
        <div className={`rounded border px-2 py-1 ${m.mechanical.gexRegime === "NEGATIVE" ? "border-red-500/40 text-terminal-red" : "border-green-500/40 text-terminal-green"}`}>
          GEX: {m.mechanical.gexRegime === "NEGATIVE" ? "负 Gamma — 波动放大，利于买方策略" : "正 Gamma — 波动压制，谨慎买方"}
        </div>
        {m.mechanical.zeroDteAlert && (
          <div className="rounded border border-orange-500/40 px-2 py-1 text-terminal-orange">
            ⚠ 0DTE 成交占比 {m.mechanical.zeroDteVolumePct}% — 日内波动率放大
          </div>
        )}
        {lateWeek && (
          <div className="rounded border border-yellow-500/40 px-2 py-1 text-terminal-yellow">
            周四/周五：本周到期信号已降权，注意 Theta 加速衰减
          </div>
        )}
      </Card>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {signals.map((s) => (
          <SignalCardView key={s.id} s={s} />
        ))}
      </div>
      {signals.length === 0 && (
        <div className="py-16 text-center text-gray-500">本周暂无符合条件的末日期权机会</div>
      )}

      <WatchPoolView pool={usPool} title="观察池 · 未达标候选（含被 Bear 环境压制的做多机会）" />
    </div>
  );
}
