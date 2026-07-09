// 信号流页（/signals）：瀑布流 + 过滤
import { generateSignalsWithPool } from "@/src/engines/signal";
import { warmupData } from "@/src/data/provider";
import { SignalCardView, BiasBadge, WatchPoolView } from "@/components/ui";
import Link from "next/link";

export const dynamic = "force-dynamic";

export default async function SignalsPage({ searchParams }: { searchParams: { market?: string; direction?: string; minScore?: string } }) {
  await warmupData();
  const { signals: allSignals, watchPool } = generateSignalsWithPool();
  let signals = allSignals;
  const { market, direction, minScore } = searchParams;
  if (market) signals = signals.filter((s) => s.market === market);
  if (direction) signals = signals.filter((s) => s.direction === direction);
  if (minScore) signals = signals.filter((s) => s.compositeScore >= Number(minScore));
  let pool = watchPool;
  if (market) pool = pool.filter((w) => w.market === market);
  if (direction) pool = pool.filter((w) => w.direction === direction);

  const filterLink = (params: Record<string, string | undefined>, label: string, active: boolean) => {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries({ market, direction, minScore, ...params })) {
      if (v) qs.set(k, v);
    }
    return (
      <Link
        href={`/signals?${qs.toString()}`}
        className={`rounded border px-2 py-1 text-xs ${active ? "border-terminal-cyan text-terminal-cyan" : "border-terminal-border text-gray-400 hover:text-gray-200"}`}
      >
        {label}
      </Link>
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs text-gray-500">市场:</span>
        {filterLink({ market: undefined }, "全部", !market)}
        {filterLink({ market: "US" }, "美股", market === "US")}
        {filterLink({ market: "CN" }, "A股", market === "CN")}
        <span className="ml-3 text-xs text-gray-500">方向:</span>
        {filterLink({ direction: undefined }, "全部", !direction)}
        {filterLink({ direction: "LONG" }, "做多", direction === "LONG")}
        {filterLink({ direction: "SHORT" }, "做空", direction === "SHORT")}
        <span className="ml-3 text-xs text-gray-500">评分:</span>
        {filterLink({ minScore: undefined }, "全部", !minScore)}
        {filterLink({ minScore: "70" }, "≥70", minScore === "70")}
        {filterLink({ minScore: "80" }, "≥80", minScore === "80")}
        <div className="ml-auto flex items-center gap-2">
          {signals[0] && <BiasBadge bias={signals[0].macroBias} />}
          <span className="text-xs text-gray-500">{signals.length} 个活跃信号</span>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {signals.map((s) => (
          <SignalCardView key={s.id} s={s} />
        ))}
      </div>
      {signals.length === 0 && (
        <div className="py-16 text-center text-gray-500">当前过滤条件下无活跃信号</div>
      )}

      <WatchPoolView pool={pool} />
    </div>
  );
}
