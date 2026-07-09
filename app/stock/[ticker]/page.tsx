// 标的详情页（/stock/:ticker）
import { getSeries, STOCK_UNIVERSE } from "@/src/data/provider";
import { warmupData } from "@/src/data/provider";
import { detectPattern } from "@/src/engines/scanner";
import { generateSignals } from "@/src/engines/signal";
import { THEMES } from "@/src/engines/rotation";
import { Card, SectionTitle, SignalCardView } from "@/components/ui";
import PriceChart from "@/components/PriceChart";

export const dynamic = "force-dynamic";

export default async function StockPage({ params }: { params: { ticker: string } }) {
  await warmupData();
  const ticker = decodeURIComponent(params.ticker).toUpperCase();
  const meta = STOCK_UNIVERSE.find((s) => s.ticker === ticker);
  const bars = getSeries(ticker).slice(-120);
  const last = bars[bars.length - 1];
  const pattern = detectPattern(ticker);
  const signal = generateSignals().find((s) => s.ticker === ticker) ?? null;
  const theme = THEMES.find((t) => t.key === meta?.theme);

  return (
    <div className="space-y-4">
      <Card className="flex flex-wrap items-center gap-4">
        <div>
          <div className="text-2xl font-bold text-gray-100">{ticker}</div>
          <div className="text-xs text-gray-500">{meta?.name ?? "—"}{theme && ` · ${theme.name}`}</div>
        </div>
        <div className="ml-auto text-right">
          <div className="text-2xl font-bold text-gray-100">${last.close}</div>
          <div className="text-xs text-gray-500">{last.date}</div>
        </div>
      </Card>

      <Card>
        <SectionTitle>价格与成交量（120 日）</SectionTitle>
        <PriceChart bars={bars} target={signal?.equity.target} stopLoss={signal?.equity.stopLoss} />
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <SectionTitle>技术形态识别</SectionTitle>
          <div className="space-y-2 text-xs">
            <div className="flex justify-between">
              <span className="text-gray-500">形态类型</span>
              <span className="font-bold text-terminal-cyan">{pattern.pattern}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-500">方向</span>
              <span className={pattern.direction === "LONG" ? "text-terminal-green" : "text-terminal-red"}>
                {pattern.direction}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-500">技术分</span>
              <span className="text-gray-100">{Math.round(pattern.score)}/100</span>
            </div>
            <div className="border-t border-terminal-border pt-2 text-gray-400">{pattern.detail}</div>
          </div>
        </Card>

        {signal ? (
          <SignalCardView s={signal} />
        ) : (
          <Card>
            <SectionTitle>信号状态</SectionTitle>
            <div className="py-8 text-center text-xs text-gray-500">
              当前无活跃信号（综合评分未达阈值或被 Macro Bias 降权过滤）
            </div>
          </Card>
        )}
      </div>
    </div>
  );
}
