// 板块轮动页（/rotation）：11 主题热力图 + 归因矩阵
import { buildRotationSnapshot } from "@/src/engines/rotation";
import { warmupData } from "@/src/data/provider";
import { Card, SectionTitle } from "@/components/ui";

export const dynamic = "force-dynamic";

function heatColor(state: number, score: number): string {
  if (state === 3) return "bg-orange-500/30 border-orange-500/60"; // 拥挤主升特殊标注
  if (state === 2) return "bg-green-600/40 border-green-500/60";
  if (state === 1) return "bg-green-500/20 border-green-500/40";
  if (state === -1) return "bg-red-500/25 border-red-500/50";
  if (state === -2) return "bg-red-600/40 border-red-500/70";
  return "bg-gray-500/10 border-gray-500/30";
}

export default async function RotationPage() {
  await warmupData();
  const r = buildRotationSnapshot();
  const attr = r.attribution;

  const attrItems = [
    { key: "pairScore", label: "A. 软件/半导体 Pair Unwind", v: attr.pairScore },
    { key: "diffusionScore", label: "B. AI 链条扩散", v: attr.diffusionScore },
    { key: "crowdUnwindScore", label: "C. 硬件拥挤出清", v: attr.crowdUnwindScore },
    { key: "buyerShiftScore", label: "D. 云巨头接棒", v: attr.buyerShiftScore },
    { key: "deRiskScore", label: "E. 科技内部降风险", v: attr.deRiskScore },
    { key: "rebalanceScore", label: "F. 月/季再平衡", v: attr.rebalanceScore },
  ];

  return (
    <div className="space-y-6">
      <Card>
        <SectionTitle>11 大科技主题轮动热力图（基准: QQQ）</SectionTitle>
        <div className="grid grid-cols-2 gap-2 md:grid-cols-4 lg:grid-cols-4">
          {r.themes.map((t) => (
            <div key={t.theme.key} className={`rounded border p-3 ${heatColor(t.state, t.score)}`}>
              <div className="flex items-baseline justify-between">
                <span className="text-xs font-bold text-gray-100">{t.theme.name}</span>
                <span className="text-lg font-bold text-gray-100">{t.score}</span>
              </div>
              <div className="mt-1 text-[10px] text-gray-400">
                {t.theme.proxy ?? `篮子×${t.theme.basket.length}`}
              </div>
              <div className="mt-1 flex items-center justify-between text-[10px]">
                <span className={t.state >= 1 ? "text-terminal-green" : t.state <= -1 ? "text-terminal-red" : "text-gray-400"}>
                  {t.stateLabel}
                </span>
                <span className="text-terminal-cyan">{t.reasonLabel}</span>
              </div>
              <div className="mt-2 grid grid-cols-3 gap-1 text-[9px] text-gray-500">
                <span>r5 <span className={t.metrics.rel5 > 0 ? "text-terminal-green" : "text-terminal-red"}>{t.metrics.rel5.toFixed(1)}</span></span>
                <span>r20 <span className={t.metrics.rel20 > 0 ? "text-terminal-green" : "text-terminal-red"}>{t.metrics.rel20.toFixed(1)}</span></span>
                <span>r60 <span className={t.metrics.rel60 > 0 ? "text-terminal-green" : "text-terminal-red"}>{t.metrics.rel60.toFixed(1)}</span></span>
                <span>量比 {t.metrics.volR.toFixed(2)}</span>
                <span>广度 {t.metrics.breadth}%</span>
                {t.overExtended && <span className="text-terminal-orange">拥挤!</span>}
              </div>
            </div>
          ))}
        </div>
        <div className="mt-3 flex flex-wrap gap-3 text-[10px] text-gray-500">
          <span><span className="mr-1 inline-block h-2 w-2 rounded-sm bg-green-600/60" />确认进入</span>
          <span><span className="mr-1 inline-block h-2 w-2 rounded-sm bg-green-500/30" />早期轮动</span>
          <span><span className="mr-1 inline-block h-2 w-2 rounded-sm bg-orange-500/50" />拥挤主升</span>
          <span><span className="mr-1 inline-block h-2 w-2 rounded-sm bg-gray-500/30" />中性</span>
          <span><span className="mr-1 inline-block h-2 w-2 rounded-sm bg-red-500/40" />资金撤出</span>
          <span><span className="mr-1 inline-block h-2 w-2 rounded-sm bg-red-600/60" />派发/撤出</span>
        </div>
      </Card>

      <Card>
        <SectionTitle>6 种归因机制（Attribution Engine）</SectionTitle>
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
          {attrItems.map((a) => (
            <div key={a.key} className="rounded border border-terminal-border bg-black/30 p-3">
              <div className="flex items-baseline justify-between">
                <span className="text-xs text-gray-300">{a.label}</span>
                <span className={`text-xl font-bold ${a.v >= 60 ? "text-terminal-orange" : a.v >= 40 ? "text-terminal-yellow" : "text-gray-400"}`}>
                  {a.v}
                </span>
              </div>
              <div className="mt-2 h-1.5 rounded bg-gray-800">
                <div
                  className={`h-1.5 rounded ${a.v >= 60 ? "bg-terminal-orange" : a.v >= 40 ? "bg-terminal-yellow" : "bg-gray-600"}`}
                  style={{ width: `${a.v}%` }}
                />
              </div>
              {a.v >= 60 && <div className="mt-1 text-[10px] font-bold text-terminal-orange">归因触发</div>}
            </div>
          ))}
        </div>
      </Card>

      <Card>
        <SectionTitle>评分明细矩阵</SectionTitle>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-terminal-border text-gray-500">
                <th className="p-2 text-left">主题</th>
                <th className="p-2 text-right">趋势(30)</th>
                <th className="p-2 text-right">加速(25)</th>
                <th className="p-2 text-right">量能(20)</th>
                <th className="p-2 text-right">广度(15)</th>
                <th className="p-2 text-right">拥挤(10)</th>
                <th className="p-2 text-right">总分</th>
                <th className="p-2 text-right">dist50</th>
                <th className="p-2 text-left">归因</th>
              </tr>
            </thead>
            <tbody>
              {r.themes.map((t) => (
                <tr key={t.theme.key} className="border-b border-terminal-border/50 text-gray-300">
                  <td className="p-2 font-bold text-gray-100">{t.theme.name}</td>
                  <td className="p-2 text-right">{t.scores.trendScore}</td>
                  <td className="p-2 text-right">{t.scores.accScore}</td>
                  <td className="p-2 text-right">{t.scores.volScore}</td>
                  <td className="p-2 text-right">{t.scores.brScore}</td>
                  <td className="p-2 text-right">{t.scores.crowdScore}</td>
                  <td className="p-2 text-right font-bold text-gray-100">{t.score}</td>
                  <td className={`p-2 text-right ${t.metrics.dist50 > 8 ? "text-terminal-orange" : ""}`}>{t.metrics.dist50.toFixed(1)}%</td>
                  <td className="p-2 text-terminal-cyan">{t.reasonLabel}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
