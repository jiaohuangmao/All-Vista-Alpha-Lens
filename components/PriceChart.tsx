"use client";
// 标的价格图表（Recharts 客户端组件）
import {
  ComposedChart, Line, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, ReferenceLine,
} from "recharts";
import type { OHLCVBar } from "@/src/types";

export default function PriceChart({
  bars, target, stopLoss,
}: { bars: OHLCVBar[]; target?: number; stopLoss?: number }) {
  const data = bars.map((b) => ({ ...b, dateShort: b.date.slice(5) }));
  return (
    <div className="h-80 w-full">
      <ResponsiveContainer>
        <ComposedChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
          <XAxis dataKey="dateShort" tick={{ fill: "#6b7280", fontSize: 10 }} minTickGap={40} />
          <YAxis
            yAxisId="price"
            domain={["auto", "auto"]}
            tick={{ fill: "#6b7280", fontSize: 10 }}
            width={55}
            orientation="right"
          />
          <YAxis yAxisId="vol" hide domain={[0, (max: number) => max * 4]} />
          <Tooltip
            contentStyle={{ background: "#12121a", border: "1px solid #1e1e2a", fontSize: 11 }}
            labelStyle={{ color: "#9ca3af" }}
          />
          <Bar yAxisId="vol" dataKey="volume" fill="#1e293b" name="成交量" />
          <Line yAxisId="price" type="monotone" dataKey="close" stroke="#22d3ee" dot={false} strokeWidth={1.5} name="收盘价" />
          {target && <ReferenceLine yAxisId="price" y={target} stroke="#22c55e" strokeDasharray="4 4" label={{ value: `目标 ${target}`, fill: "#22c55e", fontSize: 10, position: "insideTopRight" }} />}
          {stopLoss && <ReferenceLine yAxisId="price" y={stopLoss} stroke="#ef4444" strokeDasharray="4 4" label={{ value: `止损 ${stopLoss}`, fill: "#ef4444", fontSize: 10, position: "insideBottomRight" }} />}
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
