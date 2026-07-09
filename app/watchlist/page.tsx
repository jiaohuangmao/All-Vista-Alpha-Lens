"use client";
// 自选股页（/watchlist）：localStorage 持久化（MVP，live 模式落库 watchlists 表）
import { useEffect, useState } from "react";
import Link from "next/link";

interface WatchItem { ticker: string; market: "US" | "CN"; addedAt: string }
interface Quote { ticker: string; price?: number; score?: number; direction?: string }

const DEFAULT_LIST: WatchItem[] = [
  { ticker: "NVDA", market: "US", addedAt: new Date().toISOString() },
  { ticker: "MU", market: "US", addedAt: new Date().toISOString() },
  { ticker: "VRT", market: "US", addedAt: new Date().toISOString() },
];

export default function WatchlistPage() {
  const [items, setItems] = useState<WatchItem[]>([]);
  const [input, setInput] = useState("");
  const [quotes, setQuotes] = useState<Record<string, Quote>>({});

  useEffect(() => {
    const saved = localStorage.getItem("aval-watchlist");
    setItems(saved ? JSON.parse(saved) : DEFAULT_LIST);
  }, []);

  useEffect(() => {
    if (items.length === 0) return;
    localStorage.setItem("aval-watchlist", JSON.stringify(items));
    (async () => {
      const res = await fetch("/api/signals");
      const signals = await res.json();
      const q: Record<string, Quote> = {};
      for (const it of items) {
        const sig = signals.find((s: any) => s.ticker === it.ticker);
        try {
          const sr = await fetch(`/api/stock/${it.ticker}`);
          const sd = await sr.json();
          q[it.ticker] = {
            ticker: it.ticker,
            price: sd.bars?.[sd.bars.length - 1]?.close,
            score: sig?.compositeScore,
            direction: sig?.direction,
          };
        } catch {
          q[it.ticker] = { ticker: it.ticker };
        }
      }
      setQuotes(q);
    })();
  }, [items]);

  const add = () => {
    const t = input.trim().toUpperCase();
    if (!t || items.some((i) => i.ticker === t)) return;
    setItems([...items, { ticker: t, market: t.includes(".") ? "CN" : "US", addedAt: new Date().toISOString() }]);
    setInput("");
  };

  return (
    <div className="space-y-4">
      <div className="flex gap-2">
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && add()}
          placeholder="输入代码，如 NVDA 或 600519.SH"
          className="w-64 rounded border border-terminal-border bg-terminal-card px-3 py-2 text-sm text-gray-100 placeholder-gray-600 outline-none focus:border-terminal-cyan"
        />
        <button onClick={add} className="rounded border border-terminal-cyan/50 bg-cyan-500/10 px-4 py-2 text-sm text-terminal-cyan hover:bg-cyan-500/20">
          + 添加
        </button>
      </div>

      <div className="overflow-x-auto rounded-lg border border-terminal-border bg-terminal-card">
        <table className="w-full text-xs">
          <thead>
            <tr className="border-b border-terminal-border text-gray-500">
              <th className="p-3 text-left">代码</th>
              <th className="p-3 text-left">市场</th>
              <th className="p-3 text-right">最新价</th>
              <th className="p-3 text-right">信号评分</th>
              <th className="p-3 text-center">方向</th>
              <th className="p-3 text-right">操作</th>
            </tr>
          </thead>
          <tbody>
            {items.map((it) => {
              const q = quotes[it.ticker];
              return (
                <tr key={it.ticker} className="border-b border-terminal-border/50 text-gray-300">
                  <td className="p-3">
                    <Link href={`/stock/${it.ticker}`} className="font-bold text-gray-100 hover:text-terminal-cyan">
                      {it.ticker}
                    </Link>
                  </td>
                  <td className="p-3">{it.market}</td>
                  <td className="p-3 text-right">{q?.price ? `$${q.price}` : "—"}</td>
                  <td className="p-3 text-right font-bold">{q?.score ?? "—"}</td>
                  <td className="p-3 text-center">
                    {q?.direction ? (
                      <span className={q.direction === "LONG" ? "text-terminal-green" : "text-terminal-red"}>
                        {q.direction === "LONG" ? "▲ LONG" : "▼ SHORT"}
                      </span>
                    ) : "—"}
                  </td>
                  <td className="p-3 text-right">
                    <button
                      onClick={() => setItems(items.filter((x) => x.ticker !== it.ticker))}
                      className="text-gray-600 hover:text-terminal-red"
                    >
                      移除
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {items.length === 0 && <div className="py-12 text-center text-gray-500">自选股列表为空</div>}
      </div>
    </div>
  );
}
